import express from 'express';
import { getDb, parseJsonCol } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { findByIdOrSlug, listForUser } from '../repositories/challengesRepo.js';
import { canStudentAccessChallenge, listAccessibleChallengeIds } from '../repositories/classroomRepo.js';
import { findLatestForUserChallenge } from '../repositories/submissionsRepo.js';
import { findByUserAndChallenge } from '../repositories/analyticsRepo.js';

const router = express.Router();

/** Los alumnos nunca reciben la especificación de evaluación (contiene la solución). */
function forViewer(challenge, user) {
  if (!challenge || user?.role !== 'student') return challenge;
  const { evalSpec: _hidden, ...rest } = challenge;
  return rest;
}

function formatChatMessage(row) {
  let diagnosis = null;
  let suggestedQuestion = null;
  const parsed = parseJsonCol(row.diagnosis_json, null);
  if (parsed && typeof parsed === 'object') {
    suggestedQuestion = parsed.suggestedQuestion || null;
    diagnosis = {
      concept: parsed.concept || null,
      misconception: parsed.misconception ?? null,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
    };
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

// GET /api/challenges (Zero N+1 via challengesRepo.listForUser)
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    let challenges = await listForUser(db, req.user.id);
    // Los alumnos solo ven los retos que les han asignado (no borradores ni retos de otras clases)
    if (req.user.role === 'student') {
      const allowed = await listAccessibleChallengeIds(db, req.user);
      challenges = challenges.filter((c) => allowed.has(Number(c.id)));
    }
    res.json({ challenges: challenges.map((c) => forViewer(c, req.user)) });
  })
);

// GET /api/challenges/:id
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const formatted = await findByIdOrSlug(db, req.params.id);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!formatted || !(await canStudentAccessChallenge(db, req.user, formatted.id))) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const userId = req.user.id;
    const [analytics, latestSubmission, chatRows] = await Promise.all([
      findByUserAndChallenge(db, userId, formatted.id),
      findLatestForUserChallenge(db, userId, formatted.id),
      db.all(
        `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
         FROM chat_logs cl
         JOIN users u ON u.id = cl.user_id
         JOIN challenges c ON c.id = cl.challenge_id
         WHERE cl.user_id = $1 AND cl.challenge_id = $2
         ORDER BY cl.created_at ASC, cl.id ASC`,
        [userId, formatted.id]
      ),
    ]);

    res.json({
      challenge: {
        ...forViewer(formatted, req.user),
        completed: Boolean(analytics?.passed || latestSubmission?.passed),
        attempts: Number(analytics?.attempts || 0),
        behaviorStatus: analytics?.behavior_status || 'reasoning',
        latestBlocks: latestSubmission?.blocks || null,
      },
      latestSubmission,
      chatHistory: chatRows.map(formatChatMessage),
    });
  })
);

export default router;
