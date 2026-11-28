import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitDirectMessage } from '../websocket.js';

const router = express.Router();
router.use(requireAuth);

const sendSchema = z.object({
  to: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  body: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(2000),
});

/** Con quién puede hablar cada rol: alumno <-> profesor; admin con cualquiera. */
function canMessage(me, other) {
  if (!other || other.id === me.id) return false;
  if (me.role === 'admin' || other.role === 'admin') return true;
  if (me.role === 'student') return other.role === 'teacher';
  if (me.role === 'teacher') return other.role === 'student' || other.role === 'teacher';
  return false;
}

function formatMessage(row) {
  return {
    id: Number(row.id),
    senderId: Number(row.sender_id),
    recipientId: Number(row.recipient_id),
    body: row.body,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

// GET /api/messages/contacts — conversaciones posibles con no leídos y último mensaje
router.get(
  '/contacts',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const me = req.user;
    const roleFilter =
      me.role === 'student'
        ? "u.role = 'teacher'"
        : me.role === 'teacher'
          ? "u.role = 'student'"
          : "u.role IN ('teacher', 'student')";

    const rows = await db.all(
      `SELECT u.id, u.name, u.username, u.role, u.class_group, u.avatar_color, u.is_simulated,
              (SELECT COUNT(*) FROM direct_messages d
                 WHERE d.sender_id = u.id AND d.recipient_id = $1 AND d.read_at IS NULL) AS unread,
              lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender
       FROM users u
       LEFT JOIN LATERAL (
         SELECT body, created_at, sender_id FROM direct_messages d
         WHERE (d.sender_id = u.id AND d.recipient_id = $1) OR (d.sender_id = $1 AND d.recipient_id = u.id)
         ORDER BY created_at DESC, id DESC LIMIT 1
       ) lm ON TRUE
       WHERE ${roleFilter} AND u.id <> $1
       ORDER BY lm.created_at DESC NULLS LAST, u.is_simulated ASC, u.name ASC`,
      [me.id]
    );

    res.json({
      contacts: rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        username: r.username,
        role: r.role,
        classGroup: r.class_group,
        avatarColor: r.avatar_color,
        isSimulated: Boolean(r.is_simulated),
        unread: Number(r.unread || 0),
        lastMessage: r.last_body ? { body: r.last_body, createdAt: r.last_at, fromMe: Number(r.last_sender) === me.id } : null,
      })),
    });
  })
);

// GET /api/messages/unread — total de mensajes sin leer
router.get(
  '/unread',
  asyncHandler(async (req, res) => {
    const row = await getDb().get(
      'SELECT COUNT(*) AS cnt FROM direct_messages WHERE recipient_id = $1 AND read_at IS NULL',
      [req.user.id]
    );
    res.json({ unread: Number(row?.cnt || 0) });
  })
);

// GET /api/messages/thread/:userId — conversación (marca como leídos los recibidos)
router.get(
  '/thread/:userId',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const other = await db.get('SELECT id, name, role, avatar_color FROM users WHERE id = $1', [
      Number(req.params.userId),
    ]);
    if (!other || !canMessage(req.user, { id: Number(other.id), role: other.role })) {
      return res.status(404).json({ error: 'Conversación no disponible.' });
    }
    await db.run(
      'UPDATE direct_messages SET read_at = NOW() WHERE sender_id = $1 AND recipient_id = $2 AND read_at IS NULL',
      [other.id, req.user.id]
    );
    const rows = await db.all(
      `SELECT * FROM direct_messages
       WHERE (sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1)
       ORDER BY created_at ASC, id ASC LIMIT 500`,
      [req.user.id, other.id]
    );
    res.json({
      contact: { id: Number(other.id), name: other.name, role: other.role, avatarColor: other.avatar_color },
      messages: rows.map(formatMessage),
    });
  })
);

// POST /api/messages — enviar mensaje
router.post(
  '/',
  validateBody(sendSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const other = await db.get('SELECT id, role FROM users WHERE id = $1', [Number(req.body.to)]);
    if (!other || !canMessage(req.user, { id: Number(other.id), role: other.role })) {
      return res.status(403).json({ error: 'No puedes enviar mensajes a este usuario.' });
    }
    const insert = await db.run(
      `INSERT INTO direct_messages (sender_id, recipient_id, body) VALUES ($1, $2, $3) RETURNING *`,
      [req.user.id, other.id, req.body.body]
    );
    const message = formatMessage(insert.rows[0]);
    emitDirectMessage({ ...message, senderName: req.user.name });
    res.status(201).json({ message });
  })
);

export default router;
