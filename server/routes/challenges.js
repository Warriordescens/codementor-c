import express from 'express';
import { getDb, formatChallengeRow } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

function resolveChallengeRow(db, idOrSlug) {
  const numeric = Number(idOrSlug);
  if (Number.isInteger(numeric) && String(numeric) === String(idOrSlug)) {
    return db.prepare('SELECT * FROM challenges WHERE id = ?').get(numeric);
  }
  return db.prepare('SELECT * FROM challenges WHERE slug = ?').get(String(idOrSlug));
}

function formatChatMessage(row) {
  let diagnosis = null;
  let suggestedQuestion = null;
  if (row.diagnosis_json) {
    try {
      const parsed = JSON.parse(row.diagnosis_json);
      suggestedQuestion = parsed.suggestedQuestion || null;
      diagnosis = {
        concept: parsed.concept || null,
        misconception: parsed.misconception ?? null,
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
      };
    } catch {
      diagnosis = null;
    }
  }
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    userName: row.user_name || '',
    challengeId: Number(row.challenge_id),
    challengeTitle: row.challenge_title || '',
    sender: row.sender,
    senderName: row.sender_name || '',
    message: row.message,
    pedagogyMode: row.pedagogy_mode || null,
    diagnosis,
    suggestedQuestion,
    createdAt: row.created_at,
  };
}

// GET /api/challenges
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const rows = db.prepare('SELECT * FROM challenges ORDER BY order_index ASC').all();

  const analyticsRows = db
    .prepare('SELECT * FROM analytics WHERE user_id = ?')
    .all(userId);
  const analyticsByChallenge = new Map(
    analyticsRows.map((a) => [Number(a.challenge_id), a])
  );

  const latestSubStmt = db.prepare(
    `SELECT * FROM submissions
     WHERE user_id = ? AND challenge_id = ?
     ORDER BY id DESC LIMIT 1`
  );

  const challenges = rows.map((row) => {
    const formatted = formatChallengeRow(row);
    const analytics = analyticsByChallenge.get(formatted.id);
    const latestSub = latestSubStmt.get(userId, formatted.id);

    let latestBlocks = null;
    if (latestSub?.blocks_json) {
      try {
        latestBlocks = JSON.parse(latestSub.blocks_json);
      } catch {
        latestBlocks = null;
      }
    }

    return {
      ...formatted,
      completed: Boolean(analytics?.passed || latestSub?.passed),
      attempts: Number(analytics?.attempts || 0),
      behaviorStatus: analytics?.behavior_status || 'reasoning',
      latestBlocks,
    };
  });

  res.json({ challenges });
});

// GET /api/challenges/:id
router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const row = resolveChallengeRow(db, req.params.id);
  if (!row) {
    return res.status(404).json({ error: 'Reto no encontrado.' });
  }

  const formatted = formatChallengeRow(row);
  const userId = req.user.id;

  const analytics = db
    .prepare('SELECT * FROM analytics WHERE user_id = ? AND challenge_id = ?')
    .get(userId, formatted.id);

  const latestSubRow = db
    .prepare(
      `SELECT * FROM submissions
       WHERE user_id = ? AND challenge_id = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(userId, formatted.id);

  let latestSubmission = null;
  let latestBlocks = null;
  if (latestSubRow) {
    latestBlocks = JSON.parse(latestSubRow.blocks_json);
    latestSubmission = {
      id: Number(latestSubRow.id),
      userId: Number(latestSubRow.user_id),
      challengeId: Number(latestSubRow.challenge_id),
      blocks: latestBlocks,
      generatedCCode: latestSubRow.generated_c_code,
      passed: Boolean(latestSubRow.passed),
      score: Number(latestSubRow.score),
      errorTag: latestSubRow.error_tag || null,
      errorSummary: latestSubRow.error_summary || null,
      testResults: JSON.parse(latestSubRow.test_results_json),
      viewedCCode: Boolean(latestSubRow.viewed_c_code),
      changedBlocksCount: Number(latestSubRow.changed_blocks_count || 0),
      createdAt: latestSubRow.created_at,
    };
  }

  const chatRows = db
    .prepare(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = ? AND cl.challenge_id = ?
       ORDER BY cl.created_at ASC, cl.id ASC`
    )
    .all(userId, formatted.id);

  res.json({
    challenge: {
      ...formatted,
      completed: Boolean(analytics?.passed || latestSubRow?.passed),
      attempts: Number(analytics?.attempts || 0),
      behaviorStatus: analytics?.behavior_status || 'reasoning',
      latestBlocks,
    },
    latestSubmission,
    chatHistory: chatRows.map(formatChatMessage),
  });
});

export default router;
