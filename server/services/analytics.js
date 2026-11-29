/**
 * Motor de analítica pedagógica en tiempo real.
 * Clasifica el comportamiento del estudiante en:
 *  - 'reasoning' (🟢 Razonando)
 *  - 'stuck'     (🟡 Atascado)
 *  - 'guessing'  (🔴 A voleo)
 */

export const RAPID_SUBMISSION_THRESHOLD_MS = 10000;

export function classifyBehavior({
  timeSinceLastMs = null,
  rapidBurstCount = 0,
  repeatedErrorCount = 0,
  viewedCCode = false,
  chatCount = 0,
  passed = false,
  totalSubmissions = 1,
}) {
  if (passed && rapidBurstCount < 2) {
    return 'reasoning';
  }

  const isRapidNow =
    typeof timeSinceLastMs === 'number' &&
    timeSinceLastMs >= 0 &&
    timeSinceLastMs < RAPID_SUBMISSION_THRESHOLD_MS;

  if (rapidBurstCount >= 2 && (!viewedCCode || (isRapidNow && chatCount === 0))) {
    return 'guessing';
  }

  if (rapidBurstCount >= 2) {
    return 'guessing';
  }

  if (!passed && repeatedErrorCount >= 2) {
    return 'stuck';
  }

  if (!passed && totalSubmissions >= 5 && !isRapidNow) {
    return 'stuck';
  }

  return 'reasoning';
}

export function computeUpdatedAnalyticsState({
  previous = null,
  nowMs = Date.now(),
  errorTag = null,
  passed = false,
  viewedCCode = false,
  chatCount = 0,
}) {
  const prevAttempts = previous?.attempts || 0;
  const totalSubmissions = prevAttempts + 1;

  const prevTimeMs = previous?.last_submission_at
    ? Date.parse(previous.last_submission_at)
    : null;
  const timeSinceLastMs =
    prevTimeMs && !Number.isNaN(prevTimeMs) ? Math.max(0, nowMs - prevTimeMs) : null;

  const hasViewedCode = Boolean(viewedCCode || previous?.viewed_c_code);
  const totalChats = Math.max(chatCount, previous?.chat_count || 0);

  let rapidBurstCount = previous?.rapid_burst_count || 0;
  const consultedHelp = Boolean(viewedCCode) || totalChats > (previous?.chat_count || 0);

  if (
    timeSinceLastMs !== null &&
    timeSinceLastMs < RAPID_SUBMISSION_THRESHOLD_MS &&
    !consultedHelp &&
    !passed
  ) {
    rapidBurstCount += 1;
  } else if (passed || (timeSinceLastMs !== null && timeSinceLastMs >= RAPID_SUBMISSION_THRESHOLD_MS)) {
    rapidBurstCount = 0;
  }

  let repeatedErrorCount = 0;
  if (!passed && errorTag) {
    if (previous?.last_error_tag && previous.last_error_tag === errorTag) {
      repeatedErrorCount = (previous.repeated_error_count || 1) + 1;
    } else {
      repeatedErrorCount = 1;
    }
  }

  const behaviorStatus = classifyBehavior({
    timeSinceLastMs,
    rapidBurstCount,
    repeatedErrorCount,
    viewedCCode: hasViewedCode,
    chatCount: totalChats,
    passed,
    totalSubmissions,
  });

  return {
    attempts: totalSubmissions,
    passed: passed || Boolean(previous?.passed),
    behaviorStatus,
    lastErrorTag: passed ? null : errorTag,
    repeatedErrorCount,
    rapidBurstCount,
    viewedCCode: hasViewedCode,
    chatCount: totalChats,
    timeSinceLastMs,
  };
}

export async function recordSubmissionAnalytics(db, { userId, challengeId, evaluation, viewedCCode }) {
  const previous = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );

  const chatRow = await db.get(
    "SELECT COUNT(*) AS cnt FROM chat_logs WHERE user_id = $1 AND challenge_id = $2 AND sender = 'student'",
    [userId, challengeId]
  );
  const chatCount = Number(chatRow?.cnt || 0);

  const nowIso = new Date().toISOString();
  const next = computeUpdatedAnalyticsState({
    previous,
    nowMs: Date.parse(nowIso),
    errorTag: evaluation.errorTag,
    passed: evaluation.passed,
    viewedCCode: Boolean(viewedCCode),
    chatCount,
  });

  if (previous) {
    await db.run(
      `UPDATE analytics
       SET attempts = $1,
           passed = $2,
           behavior_status = $3,
           last_error_tag = $4,
           repeated_error_count = $5,
           rapid_burst_count = $6,
           viewed_c_code = $7,
           chat_count = $8,
           last_submission_at = $9,
           updated_at = $10
       WHERE user_id = $11 AND challenge_id = $12`,
      [
        next.attempts,
        next.passed ? 1 : 0,
        next.behaviorStatus,
        next.lastErrorTag,
        next.repeatedErrorCount,
        next.rapidBurstCount,
        next.viewedCCode ? 1 : 0,
        next.chatCount,
        nowIso,
        nowIso,
        userId,
        challengeId,
      ]
    );
  } else {
    await db.run(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         last_error_tag, repeated_error_count, rapid_burst_count,
         c_code_toggles, viewed_c_code, chat_count, last_submission_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        userId,
        challengeId,
        next.attempts,
        next.passed ? 1 : 0,
        next.behaviorStatus,
        next.lastErrorTag,
        next.repeatedErrorCount,
        next.rapidBurstCount,
        viewedCCode ? 1 : 0,
        next.viewedCCode ? 1 : 0,
        next.chatCount,
        nowIso,
        nowIso,
      ]
    );
  }

  const saved = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );

  return formatAnalyticsRow(saved);
}

export async function recordCodeToggle(db, { userId, challengeId, open }) {
  const previous = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );

  const nowIso = new Date().toISOString();
  const increment = open ? 1 : 0;

  if (previous) {
    const newToggles = Number(previous.c_code_toggles || 0) + increment;
    const viewed = previous.viewed_c_code || open ? 1 : 0;
    const newRapid = open ? 0 : Number(previous.rapid_burst_count || 0);
    const newStatus =
      open && previous.behavior_status === 'guessing' ? 'reasoning' : previous.behavior_status;

    await db.run(
      `UPDATE analytics
       SET c_code_toggles = $1,
           viewed_c_code = $2,
           rapid_burst_count = $3,
           behavior_status = $4,
           updated_at = $5
       WHERE user_id = $6 AND challenge_id = $7`,
      [newToggles, viewed, newRapid, newStatus, nowIso, userId, challengeId]
    );
  } else {
    await db.run(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         c_code_toggles, viewed_c_code, chat_count, updated_at
       ) VALUES ($1, $2, 0, 0, 'reasoning', $3, $4, 0, $5)`,
      [userId, challengeId, increment, open ? 1 : 0, nowIso]
    );
  }

  const saved = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );

  return formatAnalyticsRow(saved);
}

export async function recordChatActivity(db, { userId, challengeId }) {
  const previous = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );
  const nowIso = new Date().toISOString();

  if (previous) {
    const newChatCount = Number(previous.chat_count || 0) + 1;
    const newStatus =
      previous.behavior_status === 'guessing' ? 'reasoning' : previous.behavior_status;
    await db.run(
      `UPDATE analytics
       SET chat_count = $1,
           rapid_burst_count = 0,
           behavior_status = $2,
           updated_at = $3
       WHERE user_id = $4 AND challenge_id = $5`,
      [newChatCount, newStatus, nowIso, userId, challengeId]
    );
  } else {
    await db.run(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         c_code_toggles, viewed_c_code, chat_count, updated_at
       ) VALUES ($1, $2, 0, 0, 'reasoning', 0, 0, 1, $3)`,
      [userId, challengeId, nowIso]
    );
  }

  const saved = await db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );
  return formatAnalyticsRow(saved);
}

export function formatAnalyticsRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    challengeId: Number(row.challenge_id),
    attempts: Number(row.attempts || 0),
    passed: Boolean(row.passed),
    behaviorStatus: row.behavior_status || 'reasoning',
    lastErrorTag: row.last_error_tag || null,
    repeatedErrorCount: Number(row.repeated_error_count || 0),
    rapidBurstCount: Number(row.rapid_burst_count || 0),
    cCodeToggles: Number(row.c_code_toggles || 0),
    viewedCCode: Boolean(row.viewed_c_code),
    chatCount: Number(row.chat_count || 0),
    lastSubmissionAt: row.last_submission_at || null,
    updatedAt: row.updated_at || null,
  };
}

/**
 * Memoria pedagógica persistente entre sesiones para un alumno.
 * Agrega conceptos dominados, conceptos en progreso y errores recurrentes en otros retos.
 */
export async function getStudentLearningMemory(db, userId, { excludeChallengeId = null } = {}) {
  const [analyticsRows, errorRows] = await Promise.all([
    db.all(
      `SELECT a.challenge_id, a.passed, a.attempts, a.last_error_tag, c.title, c.concept
       FROM analytics a
       JOIN challenges c ON c.id = a.challenge_id
       WHERE a.user_id = $1
       ORDER BY a.updated_at DESC, a.id DESC`,
      [userId]
    ),
    db.all(
      `SELECT s.error_tag, COUNT(*)::int AS cnt
       FROM submissions s
       WHERE s.user_id = $1
         AND s.error_tag IS NOT NULL
         AND ($2::int IS NULL OR s.challenge_id <> $2::int)
       GROUP BY s.error_tag
       ORDER BY cnt DESC`,
      [userId, excludeChallengeId ? Number(excludeChallengeId) : null]
    ),
  ]);

  const masteredMap = new Map();
  const inProgressMap = new Map();
  for (const row of analyticsRows) {
    const concept = String(row.concept || '').trim();
    if (!concept) continue;
    if (row.passed) {
      if (!masteredMap.has(concept)) masteredMap.set(concept, row.title);
      inProgressMap.delete(concept);
    } else if (!masteredMap.has(concept) && Number(row.attempts || 0) > 0) {
      inProgressMap.set(concept, {
        concept,
        title: row.title,
        lastErrorTag: row.last_error_tag || null,
      });
    }
  }

  return {
    masteredConcepts: Array.from(masteredMap.entries()).map(([concept, title]) => ({ concept, title })),
    inProgressConcepts: Array.from(inProgressMap.values()),
    recurringMisconceptions: errorRows.slice(0, 4).map((r) => ({
      errorTag: r.error_tag,
      count: Number(r.cnt || 0),
    })),
  };
}
