import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, submissionSchema, codeToggleSchema } from '../middleware/validate.js';
import { evaluateSubmission } from '../services/evaluator.js';
import {
  recordSubmissionAnalytics,
  recordCodeToggle,
} from '../services/analytics.js';
import { emitSubmission, emitAnalytics } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { findByIdOrSlug } from '../repositories/challengesRepo.js';
import { canStudentAccessChallenge } from '../repositories/classroomRepo.js';
import { createSubmission } from '../repositories/submissionsRepo.js';

const router = express.Router();

// POST /api/trace (pure dry-run memory trace without DB write)
router.post(
  '/trace',
  requireAuth,
  validateBody(submissionSchema),
  asyncHandler(async (req, res) => {
    const { challengeId, blocks } = req.body;
    const db = getDb();
    const challenge = await findByIdOrSlug(db, challengeId);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!challenge || !(await canStudentAccessChallenge(db, req.user, challenge.id))) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const submittedBlocks =
      Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks;
    const evaluation = evaluateSubmission(challenge, submittedBlocks);

    res.json({
      memoryTrace: evaluation.memoryTrace,
      cLines: evaluation.cLines,
      generatedCCode: evaluation.generatedCCode,
      previewPassed: evaluation.passed,
      errorTag: evaluation.errorTag,
    });
  })
);

// POST /api/submissions
router.post(
  '/submissions',
  requireAuth,
  validateBody(submissionSchema),
  asyncHandler(async (req, res) => {
    const { challengeId, blocks, viewedCCode = false, changedBlocksCount = 0 } = req.body;

    const db = getDb();
    const challenge = await findByIdOrSlug(db, challengeId);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!challenge || !(await canStudentAccessChallenge(db, req.user, challenge.id))) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const submittedBlocks =
      Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks;

    const evaluation = evaluateSubmission(challenge, submittedBlocks);
    const nowIso = new Date().toISOString();

    const submissionId = await createSubmission(db, {
      userId: req.user.id,
      challengeId: challenge.id,
      blocks: submittedBlocks,
      generatedCCode: evaluation.generatedCCode,
      passed: evaluation.passed,
      score: evaluation.score,
      errorTag: evaluation.errorTag,
      errorSummary: evaluation.errorSummary,
      testResults: evaluation.testResults,
      viewedCCode,
      changedBlocksCount,
      createdAt: nowIso,
    });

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
  validateBody(codeToggleSchema),
  asyncHandler(async (req, res) => {
    const { challengeId, open = true } = req.body;

    const db = getDb();
    const challenge = await findByIdOrSlug(db, challengeId);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!challenge || !(await canStudentAccessChallenge(db, req.user, challenge.id))) {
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
