import express from 'express';
import { z } from 'zod';
import {
  getDb,
  getDbEngine,
  getGlobalPedagogyMode,
  formatUserRow,
  resetDemoData,
} from '../db/database.js';
import { requireAuth, requireRole, getAuthMode } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getAiMode } from '../services/ai-coach.js';
import { hashPassword } from '../services/accounts.js';
import { emitPedagogy, emitClassroomUpdate } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listAll as listAllUsers, findById as findUserById } from '../repositories/usersRepo.js';
import { usernameSchema, passwordSchema } from './auth.js';

const router = express.Router();
const AVATAR_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6'];
const STARTED_AT = Date.now();

router.use(requireAuth, requireRole('admin'));

const createUserSchema = z.object({
  role: z.enum(['admin', 'teacher', 'student']),
  username: usernameSchema,
  name: z.string().trim().min(2).max(120),
  password: passwordSchema,
  classGroup: z.string().trim().max(80).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['admin', 'teacher', 'student']).optional(),
  classGroup: z.string().trim().min(1).max(80).optional(),
  password: z.union([passwordSchema, z.literal('')]).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
});

const classSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(80),
  teacherId: z.union([z.number().int().positive(), z.null()]).optional(),
});

async function resolveClassGroup(db, role, classGroup) {
  if (role === 'admin') return 'Administración';
  const code = classGroup || '1º DAW';
  const cls = await db.get('SELECT code FROM classrooms WHERE code = $1', [code]);
  return cls ? cls.code : null;
}

// GET /api/admin/users
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const globalPedagogyMode = await getGlobalPedagogyMode(db);
    const rows = await listAllUsers(db);
    const users = rows.map((r) => ({
      ...formatUserRow(r, globalPedagogyMode),
      hasPassword: Boolean(r.password_hash),
      editable: r.role !== 'admin' || Number(r.id) === req.user.id,
    }));
    res.json({
      users,
      stats: {
        total: users.length,
        admins: users.filter((u) => u.role === 'admin').length,
        teachers: users.filter((u) => u.role === 'teacher').length,
        students: users.filter((u) => u.role === 'student').length,
        simulated: users.filter((u) => u.isSimulated).length,
        real: users.filter((u) => !u.isSimulated).length,
      },
      system: {
        authMode: getAuthMode(),
        aiMode: getAiMode(),
        dbEngine: getDbEngine(),
        globalPedagogyMode,
        nodeVersion: process.version,
      },
    });
  })
);

// POST /api/admin/users — crear cuenta de admin, profesor o alumno
router.post(
  '/users',
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { role, username, name, password, classGroup, email } = req.body;

    const conflict = await db.get('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
    if (conflict) return res.status(409).json({ error: 'Ese nombre de usuario ya existe.', field: 'username' });
    if (email) {
      const emailConflict = await db.get('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
      if (emailConflict) return res.status(409).json({ error: 'Ese email ya está en uso.', field: 'email' });
    }

    const group = await resolveClassGroup(db, role, classGroup);
    if (!group) return res.status(400).json({ error: 'La clase elegida no existe.', field: 'classGroup' });

    const insert = await db.run(
      `INSERT INTO users (username, email, name, role, class_group, is_simulated, avatar_color, password_hash)
       VALUES ($1, $2, $3, $4, $5, 0, $6, $7) RETURNING *`,
      [
        username,
        email ? email.toLowerCase() : null,
        name,
        role,
        group,
        AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
        hashPassword(password),
      ]
    );
    res.status(201).json({ user: formatUserRow(insert.rows[0], await getGlobalPedagogyMode(db)) });
  })
);

// PATCH /api/admin/users/:id — modificar profesores y alumnos (y la propia cuenta)
router.patch(
  '/users/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = await findUserById(db, targetId);
    if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const isSelf = targetId === req.user.id;
    if (existing.role === 'admin' && !isSelf) {
      return res.status(403).json({ error: 'No puedes modificar la cuenta de otro administrador.' });
    }

    const { name, role, classGroup, password, email } = req.body;
    if (isSelf && role && role !== 'admin') {
      return res.status(400).json({ error: 'No puedes quitarte a ti mismo el rol de administrador.' });
    }

    const nextRole = role ?? existing.role;
    let nextGroup = existing.class_group;
    if (classGroup !== undefined || nextRole !== existing.role) {
      nextGroup = await resolveClassGroup(db, nextRole, classGroup ?? (existing.role === 'admin' ? undefined : existing.class_group));
      if (!nextGroup) return res.status(400).json({ error: 'La clase elegida no existe.', field: 'classGroup' });
    }

    let nextEmail = existing.email;
    if (email !== undefined) {
      nextEmail = email ? email.toLowerCase() : null;
      if (nextEmail) {
        const c = await db.get('SELECT id FROM users WHERE lower(email) = $1 AND id <> $2', [nextEmail, targetId]);
        if (c) return res.status(409).json({ error: 'Ese email ya está en uso.', field: 'email' });
      }
    }

    await db.run(
      `UPDATE users SET name = $1, role = $2, class_group = $3, email = $4,
              password_hash = COALESCE($5, password_hash)
       WHERE id = $6`,
      [name ?? existing.name, nextRole, nextGroup, nextEmail, password ? hashPassword(password) : null, targetId]
    );
    const updated = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
    res.json({ user: formatUserRow(updated, await getGlobalPedagogyMode(db)) });
  })
);

// DELETE /api/admin/users/:id — solo profesores y alumnos
router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
    if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (targetId === req.user.id) return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta.' });
    if (existing.role === 'admin') {
      return res.status(403).json({ error: 'No puedes eliminar la cuenta de otro administrador.' });
    }
    await db.run('DELETE FROM users WHERE id = $1', [targetId]);
    res.json({ ok: true, deletedId: targetId });
  })
);

// ---------------------------------------------------------------------------
// Mantenimiento
// ---------------------------------------------------------------------------

const COUNTED_TABLES = [
  ['users', 'Usuarios'],
  ['classrooms', 'Clases'],
  ['challenges', 'Ejercicios'],
  ['assignments', 'Tareas publicadas'],
  ['submissions', 'Entregas'],
  ['grades', 'Notas ajustadas'],
  ['chat_logs', 'Mensajes con la IA'],
  ['direct_messages', 'Mensajes directos'],
];

// GET /api/admin/maintenance — estado del sistema y volumen de datos
router.get(
  '/maintenance',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const counts = [];
    for (const [table, label] of COUNTED_TABLES) {
      const row = await db.get(`SELECT COUNT(*) AS cnt FROM ${table}`);
      counts.push({ table, label, count: Number(row?.cnt || 0) });
    }
    const [size, migrations, classes] = await Promise.all([
      db.get('SELECT pg_database_size(current_database()) AS bytes').catch(() => null),
      db.all('SELECT version, applied_at FROM schema_migrations ORDER BY version'),
      db.all(
        `SELECT c.code, c.name, c.teacher_id, t.name AS teacher_name,
                (SELECT COUNT(*) FROM users u WHERE u.class_group = c.code AND u.role = 'student') AS students
         FROM classrooms c LEFT JOIN users t ON t.id = c.teacher_id ORDER BY c.name`
      ),
    ]);
    const teachers = await db.all("SELECT id, name FROM users WHERE role = 'teacher' ORDER BY name");
    res.json({
      system: {
        status: 'ok',
        dbEngine: getDbEngine(),
        dbSizeBytes: size ? Number(size.bytes) : null,
        aiMode: getAiMode(),
        authMode: getAuthMode(),
        nodeVersion: process.version,
        uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
        migrations: migrations.map((m) => m.version),
      },
      counts,
      classes: classes.map((c) => ({
        code: c.code,
        name: c.name,
        teacherId: c.teacher_id ? Number(c.teacher_id) : null,
        teacherName: c.teacher_name || null,
        students: Number(c.students),
      })),
      teachers: teachers.map((t) => ({ id: Number(t.id), name: t.name })),
    });
  })
);

// POST /api/admin/classes — crear clase
router.post(
  '/classes',
  validateBody(classSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { code, name, teacherId = null } = req.body;
    const exists = await db.get('SELECT code FROM classrooms WHERE lower(code) = lower($1)', [code]);
    if (exists) return res.status(409).json({ error: 'Ya existe una clase con ese código.' });
    if (teacherId) {
      const t = await db.get("SELECT id FROM users WHERE id = $1 AND role = 'teacher'", [teacherId]);
      if (!t) return res.status(400).json({ error: 'El profesor elegido no existe.' });
    }
    await db.run('INSERT INTO classrooms (code, name, teacher_id) VALUES ($1, $2, $3)', [code, name, teacherId]);
    res.status(201).json({ ok: true });
  })
);

// DELETE /api/admin/classes/:code — solo si no tiene alumnos
router.delete(
  '/classes/:code',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const code = req.params.code;
    const row = await db.get(
      `SELECT COUNT(*) AS cnt FROM users WHERE class_group = $1 AND role = 'student'`,
      [code]
    );
    if (Number(row?.cnt || 0) > 0) {
      return res.status(400).json({ error: 'No se puede borrar una clase que tiene alumnos. Muévelos antes a otra clase.' });
    }
    const del = await db.run('DELETE FROM classrooms WHERE code = $1', [code]);
    if (!del.rowCount) return res.status(404).json({ error: 'Clase no encontrada.' });
    res.json({ ok: true });
  })
);

const PURGE_ACTIONS = {
  'ai-chats': { sql: ['DELETE FROM chat_logs'], message: 'Conversaciones con la IA borradas.' },
  'direct-messages': { sql: ['DELETE FROM direct_messages'], message: 'Mensajes directos borrados.' },
  submissions: {
    sql: ['DELETE FROM submissions', 'DELETE FROM analytics', 'DELETE FROM grades'],
    message: 'Entregas, progreso y notas ajustadas borrados.',
  },
};

// POST /api/admin/maintenance/purge/:action — limpieza de datos
router.post(
  '/maintenance/purge/:action',
  asyncHandler(async (req, res) => {
    const action = PURGE_ACTIONS[req.params.action];
    if (!action) return res.status(404).json({ error: 'Acción de mantenimiento desconocida.' });
    const db = getDb();
    for (const sql of action.sql) await db.run(sql);
    emitClassroomUpdate({ type: 'maintenance', action: req.params.action });
    res.json({ ok: true, message: action.message });
  })
);

// POST /api/admin/reset-demo — vuelve al estado inicial de la demo
router.post(
  '/reset-demo',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await resetDemoData(db);
    emitPedagogy({
      target: 'global',
      userId: null,
      pedagogyMode: 'socratic',
      globalPedagogyMode: 'socratic',
      updatedAt: result.timestamp,
    });
    emitClassroomUpdate({ type: 'reset' });
    res.json({ ok: true, message: 'Datos de demo reiniciados correctamente.', timestamp: result.timestamp });
  })
);

export default router;
