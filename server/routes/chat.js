import express from 'express';
import {
  getDb,
  getGlobalPedagogyMode,
  parseJsonCol,
} from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, chatSchema } from '../middleware/validate.js';
import { askAiCoach } from '../services/ai-coach.js';
import { getStudentLearningMemory, recordChatActivity } from '../services/analytics.js';
import { emitChat, emitAnalytics } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { findByIdOrSlug } from '../repositories/challengesRepo.js';
import { canStudentAccessChallenge } from '../repositories/classroomRepo.js';

const router = express.Router();

export function formatChatLogRow(row) {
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

// GET /api/chat/:challengeId
router.get(
  '/:challengeId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const challenge = await findByIdOrSlug(db, req.params.challengeId);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!challenge || !(await canStudentAccessChallenge(db, req.user, challenge.id))) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const rows = await db.all(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = $1 AND cl.challenge_id = $2
       ORDER BY cl.created_at ASC, cl.id ASC`,
      [req.user.id, challenge.id]
    );

    res.json({
      messages: rows.map(formatChatLogRow),
    });
  })
);

// POST /api/chat
router.post(
  '/',
  requireAuth,
  validateBody(chatSchema),
  asyncHandler(async (req, res) => {
    const { challengeId, message, blocks } = req.body;
    const trimmedMsg = message;

    const db = getDb();
    const challenge = await findByIdOrSlug(db, challengeId);
    // Un alumno solo puede usar retos que le han asignado (mismo 404 para no revelar que existe).
    if (!challenge || !(await canStudentAccessChallenge(db, req.user, challenge.id))) {
      return res.status(404).json({ error: 'Reto no encontrado.' });
    }

    const freshUser = await db.get('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const globalMode = await getGlobalPedagogyMode(db);
    const activePedagogyMode = freshUser?.pedagogy_mode || globalMode;

    const studentTime = new Date().toISOString();
    const studentInsert = await db.run(
      `INSERT INTO chat_logs (user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at)
       VALUES ($1, $2, 'student', $3, $4, $5, NULL, $6)
       RETURNING id`,
      [req.user.id, challenge.id, req.user.name, trimmedMsg, activePedagogyMode, studentTime]
    );

    const studentMessage = {
      id: Number(studentInsert.lastInsertRowid),
      userId: req.user.id,
      userName: req.user.name,
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      sender: 'student',
      senderName: req.user.name,
      message: trimmedMsg,
      pedagogyMode: activePedagogyMode,
      diagnosis: null,
      suggestedQuestion: null,
      createdAt: studentTime,
    };

    const analytics = await recordChatActivity(db, {
      userId: req.user.id,
      challengeId: challenge.id,
    });

    emitChat(studentMessage);
    emitAnalytics(analytics);

    const [historyRows, studentMemory] = await Promise.all([
      db.all(
        `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
         FROM chat_logs cl
         JOIN users u ON u.id = cl.user_id
         JOIN challenges c ON c.id = cl.challenge_id
         WHERE cl.user_id = $1 AND cl.challenge_id = $2
         ORDER BY cl.created_at ASC, cl.id ASC`,
        [req.user.id, challenge.id]
      ),
      getStudentLearningMemory(db, req.user.id, { excludeChallengeId: challenge.id }),
    ]);

    const aiResult = await askAiCoach({
      challenge,
      blocks: Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks,
      message: trimmedMsg,
      pedagogyMode: activePedagogyMode,
      chatHistory: historyRows.map(formatChatLogRow),
      studentMemory,
      userName: req.user.name,
      uiLanguage: req.body.uiLanguage || req.user.preferences?.language || 'es',
    });

    const aiTime = new Date().toISOString();
    const diagnosisPayload = {
      ...(aiResult.diagnosis || {}),
      suggestedQuestion: aiResult.suggestedQuestion || null,
    };

    const aiInsert = await db.run(
      `INSERT INTO chat_logs (user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at)
       VALUES ($1, $2, 'ai', 'CodeMentor IA', $3, $4, $5, $6)
       RETURNING id`,
      [
        req.user.id,
        challenge.id,
        aiResult.reply,
        aiResult.pedagogyModeUsed || activePedagogyMode,
        JSON.stringify(diagnosisPayload),
        aiTime,
      ]
    );

    const aiMessage = {
      id: Number(aiInsert.lastInsertRowid),
      userId: req.user.id,
      userName: req.user.name,
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      sender: 'ai',
      senderName: 'CodeMentor IA',
      message: aiResult.reply,
      pedagogyMode: aiResult.pedagogyModeUsed || activePedagogyMode,
      diagnosis: aiResult.diagnosis || null,
      suggestedQuestion: aiResult.suggestedQuestion || null,
      createdAt: aiTime,
    };

    emitChat(aiMessage);

    res.status(201).json({
      studentMessage,
      aiMessage,
    });
  })
);

export default router;
