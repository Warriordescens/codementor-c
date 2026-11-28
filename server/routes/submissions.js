import express from 'express';
import { getDb, formatChallengeRow } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateSubmission } from '../services/evaluator.js';
import {
  recordSubmissionAnalytics,
  recordCodeToggle,
} from '../services/analytics.js';
import { emitSubmission, emitAnalytics } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = express.Router();

async function resolveChallenge(db, challengeId) {
  const numeric = Number(challengeId);
  const row =
    Number.isInteger(numeric) && String(numeric) === String(challengeId)
      ? await db.get('SELECT * FROM challenges WHERE id = $1', [numeric])
      : await db.get('SELECT * FROM challenges WHERE slug = $1', [String(challengeId)]);
  return formatChallengeRow(row);
}

// POST /api/submissions
router.post(
  '/submissions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { challengeId, blocks, viewedCCode = false, changedBlocksCount = 0 } = req.body || {};
    if (!challengeId) {
      return res.status(400).json({ error: 'Falta challengeId en la petición.' });
    }

    const db = getDb();
    const challenge = await resolveChallenge(db, challengeId);
    if (!challenge) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const submittedBlocks =
      Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks;

    const evaluation = evaluateSubmission(challenge, submittedBlocks);
    const nowIso = new Date().toISOString();

    const insertResult = await db.run(
      `INSERT INTO submissions (
         user_id, challenge_id, blocks_json, generated_c_code, passed, score,
         error_tag, error_summary, test_results_json, viewed_c_code, changed_blocks_count, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        req.user.id,
        challenge.id,
        JSON.stringify(submittedBlocks),
        evaluation.generatedCCode,
        evaluation.passed ? 1 : 0,
        evaluation.score,
        evaluation.errorTag ?? null,
        evaluation.errorSummary ?? null,
        JSON.stringify(evaluation.testResults),
        viewedCCode ? 1 : 0,
        Number(changedBlocksCount) || 0,
        nowIso,
      ]
    );

    const submissionId = Number(insertResult.lastInsertRowid);
    const analytics = await recordSubmissionAnalytics(db, {
      userId: req.user.id,
      challengeId: challenge.id,
      evaluation,
      viewedCCode: Boolean(viewedCCode),
    });

    const submission = {
      id: submissionId,
      userId: req.user.id,
      challengeId: challenge.id,
      passed: evaluation.passed,
      score: evaluation.score,
      errorTag: evaluation.errorTag,
      errorSummary: evaluation.errorSummary,
      viewedCCode: Boolean(viewedCCode),
      changedBlocksCount: Number(changedBlocksCount) || 0,
      createdAt: nowIso,
    };

    emitSubmission({
      id: submissionId,
      userId: req.user.id,
      userName: req.user.name,
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      passed: evaluation.passed,
      score: evaluation.score,
      errorTag: evaluation.errorTag,
      errorLabel: evaluation.errorLabel,
      behaviorStatus: analytics.behaviorStatus,
      createdAt: nowIso,
    });

    emitAnalytics(analytics);

    res.status(201).json({
      submission,
      evaluation,
      analytics,
    });
  })
);

// POST /api/analytics/code-toggle
router.post(
  '/analytics/code-toggle',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { challengeId, open = true } = req.body || {};
    if (!challengeId) {
      return res.status(400).json({ error: 'Falta challengeId.' });
    }

    const db = getDb();
    const challenge = await resolveChallenge(db, challengeId);
    if (!challenge) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const analytics = await recordCodeToggle(db, {
      userId: req.user.id,
      challengeId: challenge.id,
      open: Boolean(open),
    });

    emitAnalytics(analytics);

    res.json({
      ok: true,
      analytics,
    });
  })
);

export default router;
