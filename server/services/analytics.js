/**
 * Motor de analítica pedagógica en tiempo real.
 * Clasifica el comportamiento del estudiante en:
 *  - 'reasoning' (🟢 Razonando)
 *  - 'stuck'     (🟡 Atascado)
 *  - 'guessing'  (🔴 A voleo)
 */

export const RAPID_SUBMISSION_THRESHOLD_MS = 10000;

/**
 * Función pura y testeable de clasificación conductual.
 * @param {object} params
 * @param {number|null} params.timeSinceLastMs - Milisegundos desde el último envío (null si es el primero)
 * @param {number} params.rapidBurstCount - Envíos consecutivos rápidos (< 10s sin consultar código C ni chat)
 * @param {number} params.repeatedErrorCount - Envíos consecutivos con el mismo errorTag
 * @param {boolean} params.viewedCCode - Si el alumno ha consultado el código C
 * @param {number} params.chatCount - Número de preguntas realizadas al tutor IA
 * @param {boolean} params.passed - Si el último envío superó todos los tests
 * @param {number} params.totalSubmissions - Total de intentos en este reto
 * @returns {'reasoning' | 'stuck' | 'guessing'}
 */
export function classifyBehavior({
  timeSinceLastMs = null,
  rapidBurstCount = 0,
  repeatedErrorCount = 0,
  viewedCCode = false,
  chatCount = 0,
  passed = false,
  totalSubmissions = 1,
}) {
  // 1. Si acaba de aprobar sin venir de una ráfaga de prueba a voleo -> Razonando
  if (passed && rapidBurstCount < 2) {
    return 'reasoning';
  }

  // 2. Ráfaga rápida de intentos (<10s) sin reflexionar (sin código C ni chat) -> A voleo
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

  // 3. No ha aprobado y repite el mismo error conceptual >= 2 veces -> Atascado
  if (!passed && repeatedErrorCount >= 2) {
    return 'stuck';
  }

  // 4. Muchos intentos fallidos acumulados sin aprobar (ej. >= 5) sin ráfaga -> Atascado
  if (!passed && totalSubmissions >= 5 && !isRapidNow) {
    return 'stuck';
  }

  return 'reasoning';
}

/**
 * Calcula los nuevos contadores de ráfaga y error repetido a partir del estado anterior.
 */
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

  // Ráfaga rápida: envíos separados por < 10s sin haber consultado código C ni chat nuevo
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

  // Error repetido consecutivo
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

/**
 * Persiste/actualiza la fila de analytics tras una entrega.
 */
export function recordSubmissionAnalytics(db, { userId, challengeId, evaluation, viewedCCode }) {
  const previous = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);

  const chatRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM chat_logs WHERE user_id = ? AND challenge_id = ? AND sender = 'student'"
    )
    .get(userId, challengeId);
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
    db.prepare(
      `UPDATE analytics
       SET attempts = ?,
           passed = ?,
           behavior_status = ?,
           last_error_tag = ?,
           repeated_error_count = ?,
           rapid_burst_count = ?,
           viewed_c_code = ?,
           chat_count = ?,
           last_submission_at = ?,
           updated_at = ?
       WHERE user_id = ? AND challenge_id = ?`
    ).run(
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
      challengeId
    );
  } else {
    db.prepare(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         last_error_tag, repeated_error_count, rapid_burst_count,
         c_code_toggles, viewed_c_code, chat_count, last_submission_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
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
      nowIso
    );
  }

  const saved = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);

  return formatAnalyticsRow(saved);
}

/**
 * Registra apertura/cierre del visor de código C en analytics.
 */
export function recordCodeToggle(db, { userId, challengeId, open }) {
  const previous = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);

  const nowIso = new Date().toISOString();
  const increment = open ? 1 : 0;

  if (previous) {
    const newToggles = (previous.c_code_toggles || 0) + increment;
    const viewed = previous.viewed_c_code || open ? 1 : 0;
    // Al consultar el código C, reducimos la ráfaga "a voleo" porque está reflexionando
    const newRapid = open ? 0 : previous.rapid_burst_count || 0;
    const newStatus =
      open && previous.behavior_status === 'guessing' ? 'reasoning' : previous.behavior_status;

    db.prepare(
      `UPDATE analytics
       SET c_code_toggles = ?,
           viewed_c_code = ?,
           rapid_burst_count = ?,
           behavior_status = ?,
           updated_at = ?
       WHERE user_id = ? AND challenge_id = ?`
    ).run(newToggles, viewed, newRapid, newStatus, nowIso, userId, challengeId);
  } else {
    db.prepare(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         c_code_toggles, viewed_c_code, chat_count, updated_at
       ) VALUES (?, ?, 0, 0, 'reasoning', ?, ?, 0, ?)`
    ).run(userId, challengeId, increment, open ? 1 : 0, nowIso);
  }

  const saved = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);

  return formatAnalyticsRow(saved);
}

/**
 * Incrementa chat_count en analytics cuando el estudiante envía una pregunta al tutor IA.
 */
export function recordChatActivity(db, { userId, challengeId }) {
  const previous = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);
  const nowIso = new Date().toISOString();

  if (previous) {
    const newChatCount = (previous.chat_count || 0) + 1;
    // Pedir ayuda al tutor IA rompe el patrón "a voleo"
    const newStatus =
      previous.behavior_status === 'guessing' ? 'reasoning' : previous.behavior_status;
    db.prepare(
      `UPDATE analytics
       SET chat_count = ?,
           rapid_burst_count = 0,
           behavior_status = ?,
           updated_at = ?
       WHERE user_id = ? AND challenge_id = ?`
    ).run(newChatCount, newStatus, nowIso, userId, challengeId);
  } else {
    db.prepare(
      `INSERT INTO analytics (
         user_id, challenge_id, attempts, passed, behavior_status,
         c_code_toggles, viewed_c_code, chat_count, updated_at
       ) VALUES (?, ?, 0, 0, 'reasoning', 0, 0, 1, ?)`
    ).run(userId, challengeId, nowIso);
  }

  const saved = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, challengeId);
  return formatAnalyticsRow(saved);
}

export function formatAnalyticsRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    challengeId: row.challenge_id,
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
