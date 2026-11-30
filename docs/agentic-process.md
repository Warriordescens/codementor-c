# Agentic Development Process

> How CodeMentor C was built with AI agents, and how we kept humans in the loop.
> Our product keeps the **teacher** in the loop with the AI tutor. We tried to work the same way with our own agents: they did much of the implementation, while we set the constraints, reviewed every change, rejected what was wrong and verified each step with tests.

---

## 1. Setup

| Role | Tool | What it was used for |
|---|---|---|
| IDE and agent host | **JetBrains IntelliJ IDEA Ultimate** (with JetBrains AI agents) | Daily editing, code navigation, running and debugging, and in-IDE agent sessions on the client and server |
| Agent A | **Gemini** | Large feature passes: first versions of the student, teacher and admin areas, multi-class scoping, the AI exercise generator, the class copilot |
| Agent B | **Claude Code** (CLI) | Security audit and fixes, refactors, test suites, i18n integrity, flowchart canvas, game mechanics, end-to-end browser verification, demo recording |
| Humans | 4 team members (`Warrior20025`, `Biel`, `Guillem Lara Fernández`, plus shared `CodeMentor C Team` commits) | Product decisions, pedagogy, task breakdown, review, merging, final say on everything shipped |

Most of the code was written by agents (Gemini and Claude Code). No change reached `main` without a human asking for it, reading the result and deciding to keep it.

Agent sessions were reviewed **as a group**. Whoever launched an agent shared its plan and diff with the team before merging, and contested changes were discussed together.

---

## 2. Multi-agent workflow

We split the work **by domain** and ran agents **in parallel**, each with its own scope:

| Lane | Scope | Typical agent |
|---|---|---|
| Backend / AI | `server/routes`, `server/services` (evaluator, `ai-coach.js`, `classAdvisor.js`, `analytics.js`) | Gemini, Claude Code |
| Frontend | `client/src` (React 19, flowchart canvas, teacher dashboard) | Gemini, Claude Code |
| Game | `client/public/juegos/sproutflow.html` | Gemini (first version), Claude Code (mechanics and polish) |
| i18n | `client/src/i18n/{ca,en,sr}.js` | Claude Code, plus human translators (Serbian, Catalan) |
| QA / verification | `server/test`, `client/test`, headless-browser E2E scripts | Claude Code |

**Evidence in the git history.** The paired commits below were produced by two agents working in parallel, one per lane, and landed in the same minute:

| Time (28/11) | Backend agent | Frontend agent |
|---|---|---|
| 12:54 | `f5b9023` feat(server): Express API, evaluator, AI coach, Socket.IO, tests | `33c15be` feat(client): React 19 UI, blocks, C viewer, Socratic chat, teacher views |
| 14:12 | `2f77ec2` feat(server): Challenge 4 (pointers), anti-spoiler AI guardrail | `ac8defa` feat(client): split-screen navbar, Jury Tour, teacher reset |
| 19:36 | `2518ebc` feat(server): multi-class scoping, join codes, 100 tests | `ba79f14` feat(client): multi-class UI, signed avatars, free exercise editor |

**Agents reviewing other agents.** We also used one agent to audit another agent's work. A written review (a P0/P1/P2 report covering security, data isolation and UX) was turned into an implementation brief for a second agent. The brief came with explicit constraints, described in §3.

### Agent comparison

On several tasks we gave **the same brief to both Gemini and Claude Code** and compared the results **as a group**, side by side. We kept the stronger version, or merged the best parts of each, and never accepted either one without review. The criteria were always the same:

- **Does it teach?** For example, the tutor must guide with questions, not hand over the answer.
- **Is it correct?** It must pass the test suite and work in a real browser.
- **Is it maintainable?** Smaller diff, consistent with the existing code.
- **Is it safe?** Classroom isolation, and no destructive operations on the shared database.

---

## 3. How we steered the agents

We did not just accept output. Every agent session started with **non-negotiable rules**, written by us:

- **Never print or edit `.env`.** It holds the shared Supabase credentials and the OpenAI key.
- **Never run destructive tests against Supabase.** `npm test` truncates tables. Integration tests may only run against a disposable local PostgreSQL in `TEST_DATABASE_URL`. This is enforced in code by `assertSafeTestDatabaseUrl`, a guard we added after the database moved to Supabase (`ecc467c`).
- **Demo-mode parity.** Every AI feature must keep working, deterministically, without `OPENAI_API_KEY`.
- **Zero lint, build or test regressions** before anything is committed.
- **No `git push` without explicit human confirmation.**
- **Scope locks.** For example: *"don't touch the game; only fix the avatar and the `event.source` check in the wrapper"*.

Then, for every change: **read the diff → run lint, build and tests → check it in a real browser → accept, correct or revert.**

---

## 4. Decision log: what agents proposed and what we did

These are real cases from the project, kept because they show the review loop working.

| # | What the agent did | What the human caught | Outcome |
|---|---|---|---|
| 1 | During a "clean up the project" pass, the agent removed Docker **and also deleted the three SQL schema files** as unused. It had also started Docker Desktop on the machine. | *"We don't use Docker any more!!!"* and *"you've broken the schemas"*. | Docker fully removed. The schema files were restored even though no code imported them, because the team relies on them. |
| 2 | An agent-assisted merge committed **git conflict markers** into the i18n dictionaries (`<<<<<<<` inside `ca.js`, `en.js` and `sr.js`), which broke the build for everyone after a pull. | A teammate reported that the app no longer ran after pulling. | Both sides were kept and the markers removed. We added `client/test/i18n.test.js`, which **fails CI if any `tr()` key lacks a translation**, so this class of error can't silently ship again. |
| 3 | A review pass found that students could read, submit, trace and chat about **challenges not assigned to them** (IDOR), and that teachers could see each other's exercises. | Humans prioritised it as P0 and constrained the fix: no game changes, no tests against Supabase. | `canStudentAccessChallenge` was added, plus a 404 on every student route, classroom-scoped Socket.IO rooms and a new `security-isolation.test.js` (`f264fa3`). |
| 4 | The IDOR fix made an existing test fail, because the test submitted to an unpublished challenge. | We refused to weaken the security check to make the test pass. | The test was rewritten to expect a 404 first, then publish the challenge and retry. |
| 5 | An agent wrote a "DAM-only student" test that **never actually asserted anything**, because both demo students belong to both classes. | Spotted in review: a test that can't fail is worse than no test. | Made deterministic by creating a dedicated `solo_daw` student through the admin API. |
| 6 | While setting new plants to start at 0 % moisture, the agent put a `//` comment in the middle of an object literal. That **silently commented out `ripe`, `ripeGold` and `harvestsLeft`**, so plants never grew. | The agent's own headless-browser regression suite failed, and the human was told before anything was committed. | Fixed and re-verified; 11/11 game tests green. Lesson: never trust a "small" edit without running it. |
| 7 | Asked about the fertilizer "function", the agent restyled the **fertilize button** (disabled look and tooltip). | *"I mean the function, not the button. The button was fine."* The real problem was a robot program spamming "no fertilizer" toasts on every loop. | The button change was reverted. The actual fix: robots warn once until stock returns (`1b4bbd6`). |
| 8 | On request, the agent added debug cheats for one user ("always day", fertilizer speed). It flagged that this would skew the class leaderboard and could be enabled client-side. | The team decided the cheats were for testing only. | Removed completely before release. The agent confirmed that no trace was left in the code. |
| 9 | Asked to grade the project against the judging criteria, the agent seeded realistic data (8 students, 121 submissions) and found that the **"Stuck" detector marked every student "Reasoning"**, including one with 0/8 solved. | We accepted the finding as a real product bug rather than hiding it in the demo. | Root cause documented (`dashboard.js` classifies on one challenge per student; inactivity defaults to "Reasoning"). Fix in the backlog, see §7. |
| 10 | For the demo video, the agent proposed English subtitles and synthetic voice-over. | *"Without subtitles or anything; just give me the script."* We wanted to record our own narration. | A silent 4:20 video recorded by automated browsers, with a separate shot-by-shot script. |

Beyond these cases, the group routinely rejected or reworked agent suggestions in the Gemini and JetBrains sessions for **pedagogical reasons**. The most common example was tutor wording that came too close to giving away the solution. Those decisions shaped the anti-spoiler guardrail and the per-student teaching-style control.

---

## 5. Verification gates

Agents had to pass the same gates as humans:

- **120 server tests** (`node:test`), covering the evaluator, AI coach, analytics, auth, classrooms, teacher and admin routes, WebSockets and security isolation. They run against a **disposable embedded PostgreSQL**, never Supabase.
- **Client tests**, including the flowchart model and translation completeness.
- **ESLint** with 0 errors and 0 warnings, and a **Vite production build**.
- **GitHub Actions CI** (`.github/workflows/ci.yml`): Postgres 16 service → install → lint → tests → build on every push and PR.
- **End-to-end checks in headless Chrome** (DevTools protocol) for flows that unit tests can't see: submitting without the workspace unmounting, the learning-mode palette, live teacher hints, the game mechanics.

---

## 6. Transparency: agent usage

- **Claude Code, 28–29 Nov (from local session logs):** 538 agent responses; ~427 k output tokens; ~148 M cached context tokens re-read (long-running sessions with prompt caching).
- **Gemini and JetBrains agents:** used throughout the project by the whole group. Their usage was not tracked per session.

---

## 7. What we'd do better, and what's next

- **Commit hygiene.** Some commits have vague messages (`juego`, `no acabado pero ahora se acaba`, `cosas que no tenia pulleadaas`) or a pasted merge template. From now on, every agent-produced commit uses a conventional message and names the agent in a trailer.
- **Review the merge, not just the diff.** Case #2 happened because a merge was accepted without running the build. The i18n test now guards it.
- **Open backlog, prioritised with the agents:**
  1. Classify "stuck" students across all their challenges, with a separate "no activity" state (case #9).
  2. Evaluate AI-generated exercises by running test cases, not by matching a fixed solution.
  3. Hide demo-only controls ("Jury guide", "Reset demo") outside an explicit demo mode.
