import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  emitDirectMessage,
  emitDirectMessageDeleted,
  emitDirectMessageUpdated,
} from '../websocket.js';
import { shareClassroom } from '../repositories/classroomsRepo.js';
import { avatarUrlFor } from '../services/avatars.js';

const router = express.Router();
router.use(requireAuth);

const sendSchema = z.object({
  to: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  body: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(2000),
});
const editSchema = z.object({
  body: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(2000),
}).strict();

/** Con quién puede hablar cada rol: alumno <-> profesor que compartan clase; profesor <-> profesor; admin con cualquiera. */
async function canMessage(db, me, other) {
  if (!other || Number(other.id) === Number(me.id)) return false;
  if (me.role === 'admin' || other.role === 'admin') return true;
  if (me.role === 'teacher' && other.role === 'teacher') return true;
  if (me.role === 'student' && other.role === 'teacher') {
    return shareClassroom(db, me.id, other.id);
  }
  if (me.role === 'teacher' && other.role === 'student') {
    return shareClassroom(db, other.id, me.id);
  }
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

// GET /api/messages/contacts — conversaciones posibles (filtradas por clases compartidas) con no leídos y último mensaje
router.get(
  '/contacts',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const me = req.user;
    const rawFilterClass = req.query.classroomId;
    const filterClassroomId = rawFilterClass && /^\d+$/.test(String(rawFilterClass)) ? Number(rawFilterClass) : null;

    let whereSql;
    let classroomsExpr;
    const params = [me.id];

    if (me.role === 'student') {
      whereSql = `u.role = 'teacher' AND u.id <> $1 AND EXISTS (
        SELECT 1 FROM classrooms c
        JOIN classroom_members m ON m.classroom_id = c.id
        WHERE c.teacher_id = u.id AND m.user_id = $1
      )`;
      classroomsExpr = `ARRAY(
        SELECT c.name FROM classrooms c
        JOIN classroom_members m ON m.classroom_id = c.id
        WHERE c.teacher_id = u.id AND m.user_id = $1
        ORDER BY c.name ASC
      )`;
    } else if (me.role === 'teacher') {
      if (filterClassroomId) {
        params.push(filterClassroomId);
        whereSql = `u.role = 'student' AND u.id <> $1 AND EXISTS (
          SELECT 1 FROM classrooms c
          JOIN classroom_members m ON m.classroom_id = c.id
          WHERE c.teacher_id = $1 AND c.id = $2 AND m.user_id = u.id
        )`;
      } else {
        whereSql = `u.role = 'student' AND u.id <> $1 AND EXISTS (
          SELECT 1 FROM classrooms c
          JOIN classroom_members m ON m.classroom_id = c.id
          WHERE c.teacher_id = $1 AND m.user_id = u.id
        )`;
      }
      classroomsExpr = `ARRAY(
        SELECT c.name FROM classrooms c
        JOIN classroom_members m ON m.classroom_id = c.id
        WHERE c.teacher_id = $1 AND m.user_id = u.id
        ORDER BY c.name ASC
      )`;
    } else {
      whereSql = `u.role IN ('teacher', 'student') AND u.id <> $1`;
      classroomsExpr = `CASE
        WHEN u.role = 'teacher' THEN ARRAY(SELECT c.name FROM classrooms c WHERE c.teacher_id = u.id ORDER BY c.name ASC)
        ELSE ARRAY(SELECT c.name FROM classrooms c JOIN classroom_members m ON m.classroom_id = c.id WHERE m.user_id = u.id ORDER BY c.name ASC)
      END`;
    }

    const rows = await db.all(
      `SELECT u.id, u.name, u.username, u.role, u.class_group, u.avatar_color, u.avatar_version, u.is_simulated,
              ${classroomsExpr} AS classroom_names,
              (SELECT COUNT(*) FROM direct_messages d
                 WHERE d.sender_id = u.id AND d.recipient_id = $1 AND d.read_at IS NULL) AS unread,
              lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender
       FROM users u
       LEFT JOIN LATERAL (
         SELECT body, created_at, sender_id FROM direct_messages d
         WHERE (d.sender_id = u.id AND d.recipient_id = $1) OR (d.sender_id = $1 AND d.recipient_id = u.id)
         ORDER BY created_at DESC, id DESC LIMIT 1
       ) lm ON TRUE
       WHERE ${whereSql}
       ORDER BY lm.created_at DESC NULLS LAST, u.is_simulated ASC, u.name ASC`,
      params
    );

    res.json({
      contacts: rows.map((r) => {
        const classrooms = Array.isArray(r.classroom_names) ? r.classroom_names : [];
        return {
          id: Number(r.id),
          name: r.name,
          username: r.username,
          role: r.role,
          classGroup: classrooms.length ? classrooms.join(', ') : r.class_group || '',
          classrooms,
          avatarColor: r.avatar_color,
          avatarUrl: avatarUrlFor(r.id, r.avatar_version),
          isSimulated: Boolean(r.is_simulated),
          unread: Number(r.unread || 0),
          lastMessage: r.last_body
            ? { body: r.last_body, createdAt: r.last_at, fromMe: Number(r.last_sender) === me.id }
            : null,
        };
      }),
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
    const other = await db.get(
      'SELECT id, name, username, role, avatar_color, avatar_version FROM users WHERE id = $1',
      [Number(req.params.userId)]
    );
    if (!other || !(await canMessage(db, req.user, { id: Number(other.id), role: other.role }))) {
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
      contact: {
        id: Number(other.id),
        name: other.name,
        username: other.username,
        role: other.role,
        avatarColor: other.avatar_color,
        avatarUrl: avatarUrlFor(other.id, other.avatar_version),
      },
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
    if (!other || !(await canMessage(db, req.user, { id: Number(other.id), role: other.role }))) {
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

// PATCH /api/messages/:messageId — editar solo un mensaje propio
router.patch(
  '/:messageId',
  validateBody(editSchema),
  asyncHandler(async (req, res) => {
    const messageId = Number(req.params.messageId);
    if (!Number.isSafeInteger(messageId) || messageId < 1) {
      return res.status(404).json({ error: 'Mensaje no disponible.' });
    }

    const result = await getDb().run(
      'UPDATE direct_messages SET body = $1 WHERE id = $2 AND sender_id = $3 RETURNING *',
      [req.body.body, messageId, req.user.id]
    );
    const row = result.rows?.[0];
    if (!row) return res.status(404).json({ error: 'Mensaje no disponible.' });

    const message = formatMessage(row);
    emitDirectMessageUpdated(message);
    res.json({ message });
  })
);

// DELETE /api/messages/:messageId — eliminar solo un mensaje propio
router.delete(
  '/:messageId',
  asyncHandler(async (req, res) => {
    const messageId = Number(req.params.messageId);
    if (!Number.isSafeInteger(messageId) || messageId < 1) {
      return res.status(404).json({ error: 'Mensaje no disponible.' });
    }

    const result = await getDb().run(
      'DELETE FROM direct_messages WHERE id = $1 AND sender_id = $2 RETURNING id, sender_id, recipient_id',
      [messageId, req.user.id]
    );
    const row = result.rows?.[0];
    if (!row) return res.status(404).json({ error: 'Mensaje no disponible.' });

    const message = {
      id: Number(row.id),
      senderId: Number(row.sender_id),
      recipientId: Number(row.recipient_id),
    };
    emitDirectMessageDeleted(message);
    res.json({ ok: true, id: message.id });
  })
);

export default router;
