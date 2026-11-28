import express from 'express';
import { getDb, formatChallengeRow } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = express.Router();

async function resolveChallengeRow(db, idOrSlug) {
  const numeric = Number(idOrSlug);
  if (Number.isInteger(numeric) && String(numeric) === String(idOrSlug)) {
    return db.get('SELECT * FROM challenges WHERE id = $1', [numeric]);
  }
  return db.get('SELECT * FROM challenges WHERE slug = $1', [String(idOrSlug)]);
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
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const userId = req.user.id;
    const rows = await db.all('SELECT * FROM challenges ORDER BY order_index ASC');

    const analyticsRows = await db.all('SELECT * FROM analytics WHERE user_id = $1', [userId]);
    const analyticsByChallenge = new Map(
      analyticsRows.map((a) => [Number(a.challenge_id), a])
    );

    const challenges = await Promise.all(
      rows.map(async (row) => {
        const formatted = formatChallengeRow(row);
        const analytics = analyticsByChallenge.get(formatted.id);
        const latestSub = await db.get(
          `SELECT * FROM submissions
           WHERE user_id = $1 AND challenge_id = $2
           ORDER BY id DESC LIMIT 1`,
          [userId, formatted.id]
        );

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
      })
    );

    res.json({ challenges });
  })
);

// GET /api/challenges/:id
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = await resolveChallengeRow(db, req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const formatted = formatChallengeRow(row);
    const userId = req.user.id;

    const analytics = await db.get(
      'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
      [userId, formatted.id]
    );

    const latestSubRow = await db.get(
      `SELECT * FROM submissions
       WHERE user_id = $1 AND challenge_id = $2
       ORDER BY id DESC LIMIT 1`,
      [userId, formatted.id]
    );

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

    const chatRows = await db.all(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = $1 AND cl.challenge_id = $2
       ORDER BY cl.created_at ASC, cl.id ASC`,
      [userId, formatted.id]
    );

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
  })
);

export default router;
