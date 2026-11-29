import express from 'express';
import {
  getDb,
  getGlobalPedagogyMode,
  setGlobalPedagogyMode,
  formatUserRow,
  parseJsonCol,
  resetDemoData,
  USER_COLUMNS,
} from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireClassroom } from '../middleware/classroom.js';
import {
  validateBody,
  pedagogySchema,
  hintSchema,
  customChallengeSchema,
} from '../middleware/validate.js';
import {
  ERROR_LABELS,
  ERROR_CONCEPTS,
  buildCustomChallengeDefinition,
} from '../services/evaluator.js';
import { formatAnalyticsRow } from '../services/analytics.js';
import { avatarUrlFor } from '../services/avatars.js';
import { formatChatLogRow } from './chat.js';
import { emitPedagogy, emitChat, emitAnalytics } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createCustomChallenge } from '../repositories/challengesRepo.js';
import { shareClassroom } from '../repositories/classroomsRepo.js';

const router = express.Router();
const VALID_PEDAGOGY_MODES = new Set(['analogies', 'socratic', 'c_memory']);

router.use(requireAuth, requireRole('teacher', 'admin'));

// GET /api/dashboard/overview — vista en vivo filtrada a la clase activa
router.get(
  '/overview',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const classroomId = req.classroom.id;
    const globalPedagogyMode = await getGlobalPedagogyMode(db);

    const [classroomChallenges, allChallenges, studentRows] = await Promise.all([
      db.all(
        `SELECT DISTINCT c.id, c.slug, c.title, c.order_index
         FROM assignments a
         JOIN challenges c ON c.id = a.challenge_id
         WHERE a.classroom_id = $1 AND a.is_practice = 0
         ORDER BY c.order_index ASC`,
        [classroomId]
      ),
      db.all('SELECT id, slug, title, order_index FROM challenges ORDER BY order_index ASC'),
      db.all(
        `SELECT u.id, u.username, u.email, u.name, u.role, u.class_group, u.pedagogy_mode,
                u.is_simulated, u.avatar_color, u.avatar_version, u.created_at
         FROM classroom_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.classroom_id = $1 AND u.role = 'student'
         ORDER BY u.is_simulated ASC, u.id ASC`,
        [classroomId]
      ),
    ]);

    const challengesById = new Map(allChallenges.map((c) => [Number(c.id), c]));
    const classroomChallengeIds = classroomChallenges.map((c) => Number(c.id));
    const totalChallenges = classroomChallenges.length;
    const studentIds = studentRows.map((u) => Number(u.id));

    let analyticsRows = [];
    let failedSubs = [];
    let recentChatRows = [];

    if (studentIds.length > 0) {
      if (classroomChallengeIds.length > 0) {
        [analyticsRows, failedSubs, recentChatRows] = await Promise.all([
          db.all(
            `SELECT * FROM analytics
             WHERE user_id = ANY($1::int[]) AND challenge_id = ANY($2::int[])
             ORDER BY updated_at DESC, id DESC`,
            [studentIds, classroomChallengeIds]
          ),
          db.all(
            `SELECT s.error_tag, s.user_id, s.challenge_id, u.name AS user_name, u.avatar_version AS user_avatar_version
             FROM submissions s
             JOIN users u ON u.id = s.user_id
             WHERE s.error_tag IS NOT NULL
               AND s.user_id = ANY($1::int[])
               AND s.challenge_id = ANY($2::int[])`,
            [studentIds, classroomChallengeIds]
          ),
          db.all(
            `SELECT cl.*, u.name AS user_name, u.avatar_version AS user_avatar_version, c.title AS challenge_title
             FROM chat_logs cl
             JOIN users u ON u.id = cl.user_id
             JOIN challenges c ON c.id = cl.challenge_id
             WHERE cl.user_id = ANY($1::int[]) AND cl.challenge_id = ANY($2::int[])
             ORDER BY cl.created_at DESC, cl.id DESC
             LIMIT 25`,
            [studentIds, classroomChallengeIds]
          ),
        ]);
      } else {
        recentChatRows = await db.all(
          `SELECT cl.*, u.name AS user_name, u.avatar_version AS user_avatar_version, c.title AS challenge_title
           FROM chat_logs cl
           JOIN users u ON u.id = cl.user_id
           JOIN challenges c ON c.id = cl.challenge_id
           WHERE cl.user_id = ANY($1::int[])
           ORDER BY cl.created_at DESC, cl.id DESC
           LIMIT 25`,
          [studentIds]
        );
      }
    }

    const analyticsByUser = new Map();
    for (const row of analyticsRows) {
      const uid = Number(row.user_id);
      if (!analyticsByUser.has(uid)) analyticsByUser.set(uid, []);
      analyticsByUser.get(uid).push(row);
    }

    let reasoning = 0;
    let stuck = 0;
    let guessing = 0;
    let totalCompletedChallenges = 0;
    let totalAttemptsAll = 0;

    const students = studentRows.map((u) => {
      const uid = Number(u.id);
      const list = analyticsByUser.get(uid) || [];

      const completedChallenges = list.filter((a) => Boolean(a.passed)).length;
      const totalAttempts = list.reduce((acc, a) => acc + Number(a.attempts || 0), 0);
      const cCodeToggles = list.reduce((acc, a) => acc + Number(a.c_code_toggles || 0), 0);
      const chatCount = list.reduce((acc, a) => acc + Number(a.chat_count || 0), 0);

      const activeUnpassed = list.filter((a) => !a.passed);
      const focusRow = activeUnpassed[0] || list[0] || null;
      const behaviorStatus = focusRow ? focusRow.behavior_status : 'reasoning';

      if (behaviorStatus === 'guessing') guessing += 1;
      else if (behaviorStatus === 'stuck') stuck += 1;
      else reasoning += 1;

      totalCompletedChallenges += completedChallenges;
      totalAttemptsAll += totalAttempts;

      const currentChallenge = focusRow
        ? challengesById.get(Number(focusRow.challenge_id))
        : classroomChallenges[0] || null;

      const lastErrorTag = focusRow?.last_error_tag || null;

      return {
        id: uid,
        username: u.username,
        name: u.name,
        email: u.email,
        classGroup: req.classroom.name,
        isSimulated: Boolean(u.is_simulated),
        avatarColor: u.avatar_color || '#6366f1',
        avatarUrl: avatarUrlFor(uid, u.avatar_version),
        pedagogyMode: u.pedagogy_mode || null,
        effectivePedagogyMode: u.pedagogy_mode || globalPedagogyMode,
        behaviorStatus,
        completedChallenges,
        totalChallenges,
        currentChallengeId: currentChallenge ? Number(currentChallenge.id) : null,
        currentChallengeTitle: currentChallenge ? currentChallenge.title : null,
        totalAttempts,
        cCodeToggles,
        chatCount,
        lastErrorTag,
        lastErrorLabel: lastErrorTag ? ERROR_LABELS[lastErrorTag] || lastErrorTag : null,
        lastActivityAt: focusRow?.updated_at || u.created_at,
      };
    });

    const statusWeight = { guessing: 0, stuck: 1, reasoning: 2 };
    students.sort((a, b) => {
      const diff = statusWeight[a.behaviorStatus] - statusWeight[b.behaviorStatus];
      if (diff !== 0) return diff;
      return String(b.lastActivityAt || '').localeCompare(String(a.lastActivityAt || ''));
    });

    const radarMap = new Map();
    for (const row of failedSubs) {
      const tag = row.error_tag;
      if (!radarMap.has(tag)) {
        radarMap.set(tag, {
          errorTag: tag,
          label: ERROR_LABELS[tag] || tag,
          concept: ERROR_CONCEPTS[tag] || 'Concepto C',
          count: 0,
          studentsMap: new Map(),
          challengeIds: new Set(),
        });
      }
      const entry = radarMap.get(tag);
      entry.count += 1;
      entry.studentsMap.set(Number(row.user_id), {
        id: Number(row.user_id),
        name: row.user_name,
        avatarUrl: avatarUrlFor(row.user_id, row.user_avatar_version),
      });
      entry.challengeIds.add(Number(row.challenge_id));
    }

    const errorRadar = Array.from(radarMap.values())
      .map((e) => ({
        errorTag: e.errorTag,
        label: e.label,
        concept: e.concept,
        count: e.count,
        studentCount: e.studentsMap.size,
        students: Array.from(e.studentsMap.values()),
        challengeIds: Array.from(e.challengeIds),
      }))
      .sort((a, b) => b.count - a.count);

    const maxPossibleCompletions = students.length * totalChallenges;
    const avgProgressPercent =
      maxPossibleCompletions > 0
        ? Math.round((totalCompletedChallenges / maxPossibleCompletions) * 100)
        : 0;

    res.json({
      classroom: { id: Number(req.classroom.id), name: req.classroom.name },
      summary: {
        totalStudents: students.length,
        reasoning,
        stuck,
        guessing,
        completedChallenges: totalCompletedChallenges,
        totalAttempts: totalAttemptsAll,
        avgProgressPercent,
      },
      students,
      errorRadar,
      recentChats: recentChatRows.map((row) => ({
        ...formatChatLogRow(row),
        studentAvatarUrl: avatarUrlFor(row.user_id, row.user_avatar_version),
      })),
      globalPedagogyMode,
    });
  })
);

// GET /api/dashboard/student/:userId
router.get(
  '/student/:userId',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const userId = Number(req.params.userId);
    const userRow = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [userId]);
    if (!userRow) {
      return res.status(404).json({ error: 'Estudiante no encontrado.' });
    }
    if (req.user.role === 'teacher' && !(await shareClassroom(db, userId, req.user.id))) {
      return res.status(403).json({ error: 'Este alumno no pertenece a ninguna de tus clases.' });
    }

    const globalPedagogyMode = await getGlobalPedagogyMode(db);
    const student = formatUserRow(userRow, globalPedagogyMode);

    const analyticsRows = await db.all(
      `SELECT a.*, c.title AS challenge_title, c.slug AS challenge_slug, c.order_index
       FROM analytics a
       JOIN challenges c ON c.id = a.challenge_id
       WHERE a.user_id = $1
       ORDER BY c.order_index ASC`,
      [userId]
    );

    const analytics = analyticsRows.map((row) => ({
      ...formatAnalyticsRow(row),
      challengeTitle: row.challenge_title,
      challengeSlug: row.challenge_slug,
      lastErrorLabel: row.last_error_tag ? ERROR_LABELS[row.last_error_tag] || row.last_error_tag : null,
    }));

    const submissionRows = await db.all(
      `SELECT s.*, c.title AS challenge_title, c.slug AS challenge_slug
       FROM submissions s
       JOIN challenges c ON c.id = s.challenge_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT 20`,
      [userId]
    );

    const submissions = submissionRows.map((s) => ({
      id: Number(s.id),
      userId: Number(s.user_id),
      challengeId: Number(s.challenge_id),
      challengeTitle: s.challenge_title,
      challengeSlug: s.challenge_slug,
      blocks: parseJsonCol(s.blocks_json, []),
      generatedCCode: s.generated_c_code,
      passed: Boolean(s.passed),
      score: Number(s.score),
      errorTag: s.error_tag || null,
      errorLabel: s.error_tag ? ERROR_LABELS[s.error_tag] || s.error_tag : null,
      errorSummary: s.error_summary || null,
      testResults: parseJsonCol(s.test_results_json, []),
      viewedCCode: Boolean(s.viewed_c_code),
      changedBlocksCount: Number(s.changed_blocks_count || 0),
      createdAt: s.created_at,
    }));

    const chatRows = await db.all(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = $1
       ORDER BY cl.created_at ASC, cl.id ASC`,
      [userId]
    );

    res.json({
      student,
      analytics,
      submissions,
      chats: chatRows.map((row) => ({
        ...formatChatLogRow(row),
        studentAvatarUrl: student.avatarUrl,
      })),
    });
  })
);

// POST /api/dashboard/pedagogy
router.post(
  '/pedagogy',
  validateBody(pedagogySchema),
  asyncHandler(async (req, res) => {
    const { target = 'global', pedagogyMode } = req.body || {};

    if (target === 'global') {
      if (!VALID_PEDAGOGY_MODES.has(pedagogyMode)) {
        return res.status(400).json({
          error: 'pedagogyMode inválido. Usa "analogies", "socratic" o "c_memory".',
        });
      }
      const db = getDb();
      await setGlobalPedagogyMode(pedagogyMode, db);
      const payload = {
        target: 'global',
        userId: null,
        pedagogyMode,
        globalPedagogyMode: pedagogyMode,
        updatedAt: new Date().toISOString(),
      };
      emitPedagogy(payload);
      return res.json({ ok: true, ...payload });
    }

    if (pedagogyMode !== null && !VALID_PEDAGOGY_MODES.has(pedagogyMode)) {
      return res.status(400).json({
        error: 'pedagogyMode inválido. Usa "analogies", "socratic", "c_memory" o null.',
      });
    }

    const db = getDb();
    const userId = Number(target);
    const existing = await db.get('SELECT id FROM users WHERE id = $1', [userId]);
    if (!existing) {
      return res.status(404).json({ error: 'Estudiante no encontrado.' });
    }
    if (req.user.role === 'teacher' && !(await shareClassroom(db, userId, req.user.id))) {
      return res.status(403).json({ error: 'Este alumno no pertenece a ninguna de tus clases.' });
    }

    await db.run('UPDATE users SET pedagogy_mode = $1 WHERE id = $2', [pedagogyMode ?? null, userId]);
    const globalPedagogyMode = await getGlobalPedagogyMode(db);
    const effectiveMode = pedagogyMode || globalPedagogyMode;

    const payload = {
      target: userId,
      userId,
      pedagogyMode: effectiveMode,
      overridePedagogyMode: pedagogyMode ?? null,
      globalPedagogyMode,
      updatedAt: new Date().toISOString(),
    };
    emitPedagogy(payload);

    return res.json({ ok: true, ...payload });
  })
);

// POST /api/dashboard/hint
router.post(
  '/hint',
  validateBody(hintSchema),
  asyncHandler(async (req, res) => {
    const { userId, challengeId, message } = req.body || {};
    const trimmedMsg = String(message || '').trim();
    if (!userId || !trimmedMsg) {
      return res.status(400).json({ error: 'Se requiere userId y message para enviar una pista.' });
    }

    const db = getDb();
    const student = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [Number(userId)]);
    if (!student) {
      return res.status(404).json({ error: 'Estudiante no encontrado.' });
    }
    if (req.user.role === 'teacher' && !(await shareClassroom(db, student.id, req.user.id))) {
      return res.status(403).json({ error: 'Este alumno no pertenece a ninguna de tus clases.' });
    }

    let challenge = null;
    if (challengeId) {
      const numeric = Number(challengeId);
      challenge =
        Number.isInteger(numeric) && String(numeric) === String(challengeId)
          ? await db.get('SELECT * FROM challenges WHERE id = $1', [numeric])
          : await db.get('SELECT * FROM challenges WHERE slug = $1', [String(challengeId)]);
    }
    if (!challenge) {
      const lastAnalytics = await db.get(
        'SELECT challenge_id FROM analytics WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1',
        [student.id]
      );
      const fallbackId = lastAnalytics?.challenge_id || 1;
      challenge = await db.get('SELECT * FROM challenges WHERE id = $1', [fallbackId]);
    }

    if (!challenge) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const globalMode = await getGlobalPedagogyMode(db);
    const activeMode = student.pedagogy_mode || globalMode;
    const nowIso = new Date().toISOString();

    const insert = await db.run(
      `INSERT INTO chat_logs (user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at)
       VALUES ($1, $2, 'teacher', $3, $4, $5, NULL, $6)
       RETURNING id`,
      [student.id, challenge.id, req.user.name, trimmedMsg, activeMode, nowIso]
    );

    const hintMessage = {
      id: Number(insert.lastInsertRowid),
      userId: Number(student.id),
      userName: student.name,
      studentAvatarUrl: avatarUrlFor(student.id, student.avatar_version),
      challengeId: Number(challenge.id),
      challengeTitle: challenge.title,
      sender: 'teacher',
      senderName: req.user.name,
      message: trimmedMsg,
      pedagogyMode: activeMode,
      diagnosis: null,
      suggestedQuestion: null,
      createdAt: nowIso,
    };

    emitChat(hintMessage);

    res.status(201).json({
      ok: true,
      hintMessage,
    });
  })
);

// POST /api/dashboard/challenges (Declarative Custom Challenge Builder)
router.post(
  '/challenges',
  validateBody(customChallengeSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const def = buildCustomChallengeDefinition({
      ...req.body,
      createdBy: req.user.id,
    });
    const challenge = await createCustomChallenge(db, def);
    res.status(201).json({ challenge });
  })
);

// POST /api/dashboard/reset-demo
router.post(
  '/reset-demo',
  asyncHandler(async (req, res) => {
    // El reinicio borra los datos de TODAS las clases: solo el admin o la cuenta demo `profe`.
    if (req.user.role !== 'admin' && req.user.username !== 'profe') {
      return res.status(403).json({ error: 'Solo un administrador puede reiniciar los datos de demostración.' });
    }
    const db = getDb();
    const result = await resetDemoData(db);

    emitAnalytics({
      reset: true,
      updatedAt: result.timestamp,
    });

    emitPedagogy({
      target: 'global',
      userId: null,
      pedagogyMode: 'socratic',
      globalPedagogyMode: 'socratic',
      updatedAt: result.timestamp,
    });

    res.json({
      ok: true,
      message: 'Datos de aula reiniciados para demostración.',
      timestamp: result.timestamp,
    });
  })
);

export default router;
