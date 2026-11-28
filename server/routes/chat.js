import express from 'express';
import {
  getDb,
  getGlobalPedagogyMode,
  formatChallengeRow,
} from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { askAiCoach } from '../services/ai-coach.js';
import { recordChatActivity } from '../services/analytics.js';
import { emitChat, emitAnalytics } from '../websocket.js';

const router = express.Router();

function resolveChallenge(db, challengeId) {
  const numeric = Number(challengeId);
  const row =
    Number.isInteger(numeric) && String(numeric) === String(challengeId)
      ? db.prepare('SELECT * FROM challenges WHERE id = ?').get(numeric)
      : db.prepare('SELECT * FROM challenges WHERE slug = ?').get(String(challengeId));
  return formatChallengeRow(row);
}

export function formatChatLogRow(row) {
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

// GET /api/chat/:challengeId
router.get('/:challengeId', requireAuth, (req, res) => {
  const db = getDb();
  const challenge = resolveChallenge(db, req.params.challengeId);
  if (!challenge) {
    return res.status(404).json({ error: 'Reto no encontrado.' });
  }

  const rows = db
    .prepare(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = ? AND cl.challenge_id = ?
       ORDER BY cl.created_at ASC, cl.id ASC`
    )
    .all(req.user.id, challenge.id);

  res.json({
    messages: rows.map(formatChatLogRow),
  });
});

// POST /api/chat
router.post('/', requireAuth, async (req, res) => {
  const { challengeId, message, blocks } = req.body || {};
  const trimmedMsg = String(message || '').trim();
  if (!challengeId || !trimmedMsg) {
    return res.status(400).json({ error: 'Se requiere challengeId y un mensaje no vacío.' });
  }

  const db = getDb();
  const challenge = resolveChallenge(db, challengeId);
  if (!challenge) {
    return res.status(404).json({ error: 'Reto no encontrado.' });
  }

  const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const globalMode = getGlobalPedagogyMode(db);
  const activePedagogyMode = freshUser?.pedagogy_mode || globalMode;

  const studentTime = new Date().toISOString();
  const studentInsert = db
    .prepare(
      `INSERT INTO chat_logs (user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at)
       VALUES (?, ?, 'student', ?, ?, ?, NULL, ?)`
    )
    .run(req.user.id, challenge.id, req.user.name, trimmedMsg, activePedagogyMode, studentTime);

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

  const analytics = recordChatActivity(db, {
    userId: req.user.id,
    challengeId: challenge.id,
  });

  emitChat(studentMessage);
  emitAnalytics(analytics);

  const historyRows = db
    .prepare(
      `SELECT cl.*, u.name AS user_name, c.title AS challenge_title
       FROM chat_logs cl
       JOIN users u ON u.id = cl.user_id
       JOIN challenges c ON c.id = cl.challenge_id
       WHERE cl.user_id = ? AND cl.challenge_id = ?
       ORDER BY cl.created_at ASC, cl.id ASC`
    )
    .all(req.user.id, challenge.id);

  const aiResult = await askAiCoach({
    challenge,
    blocks: Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks,
    message: trimmedMsg,
    pedagogyMode: activePedagogyMode,
    chatHistory: historyRows.map(formatChatLogRow),
    userName: req.user.name,
  });

  const aiTime = new Date().toISOString();
  const diagnosisPayload = {
    ...(aiResult.diagnosis || {}),
    suggestedQuestion: aiResult.suggestedQuestion || null,
  };

  const aiInsert = db
    .prepare(
      `INSERT INTO chat_logs (user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at)
       VALUES (?, ?, 'ai', 'CodeMentor IA', ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      challenge.id,
      aiResult.reply,
      aiResult.pedagogyModeUsed || activePedagogyMode,
      JSON.stringify(diagnosisPayload),
      aiTime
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
});

export default router;
