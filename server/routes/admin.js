import express from 'express';
import { z } from 'zod';
import {
  getDb,
  getDbEngine,
  getGlobalPedagogyMode,
  formatUserRow,
  resetDemoData,
  USER_COLUMNS,
} from '../db/database.js';
import { requireAuth, requireRole, getAuthMode } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getAiMode } from '../services/ai-coach.js';
import { hashPassword } from '../services/accounts.js';
import { emitPedagogy, emitClassroomUpdate, joinClassroomRoom } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listAll as listAllUsers, findById as findUserById } from '../repositories/usersRepo.js';
import { uniqueJoinCode, findClassroom, formatClassroom } from '../repositories/classroomsRepo.js';
import { usernameSchema, passwordSchema } from './auth.js';

const router = express.Router();
const AVATAR_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6'];
const STARTED_AT = Date.now();

router.use(requireAuth, requireRole('admin'));

const classroomIdParam = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/).transform(Number),
]);

const createUserSchema = z.object({
  role: z.enum(['admin', 'teacher', 'student']),
  username: usernameSchema,
  name: z.string().trim().min(2).max(120),
  password: passwordSchema,
  classGroup: z.string().trim().max(80).optional(),
  classroomIds: z.array(classroomIdParam).max(50).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['admin', 'teacher', 'student']).optional(),
  classGroup: z.string().trim().max(80).optional(),
  classroomIds: z.array(classroomIdParam).max(50).optional(),
  password: z.union([passwordSchema, z.literal('')]).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
});

const classSchema = z.object({
  code: z.string().trim().min(2).max(80).optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional().default(''),
  teacherId: z
    .union([z.number().int().positive(), z.string().regex(/^\d+$/).transform(Number), z.null()])
    .optional(),
});

async function loadUserClassrooms(db, userId, role) {
  if (role === 'student') {
    const rows = await db.all(
      `SELECT c.id, c.name
       FROM classroom_members m
       JOIN classrooms c ON c.id = m.classroom_id
       WHERE m.user_id = $1
       ORDER BY c.name ASC`,
      [Number(userId)]
    );
    return rows.map((r) => ({ id: Number(r.id), name: r.name }));
  }
  if (role === 'teacher') {
    const rows = await db.all(
      'SELECT id, name FROM classrooms WHERE teacher_id = $1 ORDER BY name ASC',
      [Number(userId)]
    );
    return rows.map((r) => ({ id: Number(r.id), name: r.name }));
  }
  return [];
}

async function resolveTargetClassrooms(db, { role, classroomIds, classGroup }) {
  if (role === 'admin') {
    return { classGroup: 'Administración', memberIds: [] };
  }
  if (classroomIds !== undefined) {
    const uniqueIds = [...new Set(classroomIds.map(Number))];
    if (uniqueIds.length === 0) {
      return { classGroup: '', memberIds: [] };
    }
    const found = await db.all('SELECT id, code, name FROM classrooms WHERE id = ANY($1::int[]) ORDER BY id ASC', [
      uniqueIds,
    ]);
    if (found.length !== uniqueIds.length) {
      return { error: { status: 400, error: 'Alguna de las clases elegidas no existe.', field: 'classroomIds' } };
    }
    return { classGroup: found[0].code, memberIds: uniqueIds };
  }
  if (classGroup !== undefined) {
    if (!classGroup) return { classGroup: '', memberIds: [] };
    const cls = await db.get('SELECT id, code, name FROM classrooms WHERE code = $1 OR name = $1 LIMIT 1', [
      classGroup,
    ]);
    if (!cls) {
      return { error: { status: 400, error: 'La clase elegida no existe.', field: 'classGroup' } };
    }
    return { classGroup: cls.code, memberIds: [Number(cls.id)] };
  }
  return { classGroup: '', memberIds: null };
}

async function syncStudentMemberships(db, userId, classroomIds) {
  await db.run('DELETE FROM classroom_members WHERE user_id = $1', [Number(userId)]);
  for (const cid of classroomIds) {
    await db.run(
      'INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [Number(cid), Number(userId)]
    );
    joinClassroomRoom(Number(userId), Number(cid));
  }
}

// GET /api/admin/users
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const [globalPedagogyMode, rows, memberRows, ownedRows] = await Promise.all([
      getGlobalPedagogyMode(db),
      listAllUsers(db),
      db.all(
        `SELECT m.user_id, c.id, c.name
         FROM classroom_members m
         JOIN classrooms c ON c.id = m.classroom_id
         ORDER BY c.name ASC`
      ),
      db.all(
        `SELECT c.teacher_id, c.id, c.name
         FROM classrooms c
         WHERE c.teacher_id IS NOT NULL
         ORDER BY c.name ASC`
      ),
    ]);

    const studentMap = new Map();
    for (const r of memberRows) {
      const uid = Number(r.user_id);
      if (!studentMap.has(uid)) studentMap.set(uid, []);
      studentMap.get(uid).push({ id: Number(r.id), name: r.name });
    }

    const teacherMap = new Map();
    for (const r of ownedRows) {
      const tid = Number(r.teacher_id);
      if (!teacherMap.has(tid)) teacherMap.set(tid, []);
      teacherMap.get(tid).push({ id: Number(r.id), name: r.name });
    }

    const users = rows.map((r) => {
      const uid = Number(r.id);
      const classrooms =
        r.role === 'student'
          ? studentMap.get(uid) || []
          : r.role === 'teacher'
            ? teacherMap.get(uid) || []
            : [];
      return {
        ...formatUserRow(r, globalPedagogyMode),
        classrooms,
        hasPassword: Boolean(r.password_hash),
        editable: r.role !== 'admin' || uid === req.user.id,
      };
    });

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
    const { role, username, name, password, classGroup, classroomIds, email } = req.body;

    const conflict = await db.get('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
    if (conflict) return res.status(409).json({ error: 'Ese nombre de usuario ya existe.', field: 'username' });
    if (email) {
      const emailConflict = await db.get('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
      if (emailConflict) return res.status(409).json({ error: 'Ese email ya está en uso.', field: 'email' });
    }

    const resolved = await resolveTargetClassrooms(db, { role, classroomIds, classGroup });
    if (resolved.error) {
      return res.status(resolved.error.status).json({ error: resolved.error.error, field: resolved.error.field });
    }

    const insert = await db.run(
      `INSERT INTO users (username, email, name, role, class_group, is_simulated, avatar_color, password_hash)
       VALUES ($1, $2, $3, $4, $5, 0, $6, $7) RETURNING ${USER_COLUMNS}`,
      [
        username,
        email ? email.toLowerCase() : null,
        name,
        role,
        resolved.classGroup,
        AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
        hashPassword(password),
      ]
    );
    const createdRow = insert.rows[0];

    if (role === 'student' && Array.isArray(resolved.memberIds) && resolved.memberIds.length > 0) {
      await syncStudentMemberships(db, createdRow.id, resolved.memberIds);
    }

    const [globalPedagogyMode, classrooms] = await Promise.all([
      getGlobalPedagogyMode(db),
      loadUserClassrooms(db, createdRow.id, createdRow.role),
    ]);

    res.status(201).json({
      user: {
        ...formatUserRow(createdRow, globalPedagogyMode),
        classrooms,
      },
    });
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

    const { name, role, classGroup, classroomIds, password, email } = req.body;
    if (isSelf && role && role !== 'admin') {
      return res.status(400).json({ error: 'No puedes quitarte a ti mismo el rol de administrador.' });
    }

    const nextRole = role ?? existing.role;
    let nextGroup = existing.class_group;
    let memberIdsToSync = null;

    if (nextRole === 'admin') {
      nextGroup = 'Administración';
      if (existing.role === 'student') memberIdsToSync = [];
    } else if (classroomIds !== undefined || classGroup !== undefined) {
      const resolved = await resolveTargetClassrooms(db, { role: nextRole, classroomIds, classGroup });
      if (resolved.error) {
        return res.status(resolved.error.status).json({ error: resolved.error.error, field: resolved.error.field });
      }
      nextGroup = resolved.classGroup;
      if (nextRole === 'student') {
        memberIdsToSync = resolved.memberIds || [];
      } else if (existing.role === 'student') {
        memberIdsToSync = [];
      }
    } else if (nextRole !== existing.role) {
      if (existing.role === 'admin') nextGroup = '';
      if (nextRole === 'teacher') memberIdsToSync = [];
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

    if (memberIdsToSync !== null) {
      await syncStudentMemberships(db, targetId, memberIdsToSync);
    }

    const [updated, globalPedagogyMode, classrooms] = await Promise.all([
      db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [targetId]),
      getGlobalPedagogyMode(db),
      loadUserClassrooms(db, targetId, nextRole),
    ]);

    res.json({
      user: {
        ...formatUserRow(updated, globalPedagogyMode),
        classrooms,
      },
    });
  })
);

// DELETE /api/admin/users/:id — solo profesores y alumnos
router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [targetId]);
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
  ['game_scores', 'Puntuaciones del juego'],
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
        `SELECT c.id, c.code, c.name, c.description, c.join_code, c.teacher_id, t.name AS teacher_name,
                (SELECT COUNT(*) FROM classroom_members m JOIN users u ON u.id = m.user_id
                  WHERE m.classroom_id = c.id AND u.role = 'student') AS students
         FROM classrooms c LEFT JOIN users t ON t.id = c.teacher_id ORDER BY c.id ASC`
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
        id: Number(c.id),
        code: c.code,
        name: c.name,
        description: c.description || '',
        joinCode: c.join_code,
        teacherId: c.teacher_id ? Number(c.teacher_id) : null,
        teacherName: c.teacher_name || null,
        students: Number(c.students),
        studentCount: Number(c.students),
      })),
      teachers: teachers.map((t) => ({ id: Number(t.id), name: t.name })),
    });
  })
);

// POST /api/admin/classes — crear clase (genera join_code y code automático si se omite)
router.post(
  '/classes',
  validateBody(classSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { code, name, description = '', teacherId = null } = req.body;
    const joinCode = await uniqueJoinCode(db);
    const finalCode = code || `c-${joinCode.toLowerCase()}`;

    const exists = await db.get('SELECT id FROM classrooms WHERE lower(code) = lower($1)', [finalCode]);
    if (exists) return res.status(409).json({ error: 'Ya existe una clase con ese código.' });

    if (teacherId) {
      const t = await db.get("SELECT id FROM users WHERE id = $1 AND role = 'teacher'", [teacherId]);
      if (!t) return res.status(400).json({ error: 'El profesor elegido no existe.' });
    }

    const insert = await db.run(
      `INSERT INTO classrooms (code, name, description, teacher_id, join_code)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [finalCode, name, description, teacherId, joinCode]
    );
    const created = await findClassroom(db, insert.lastInsertRowid);
    if (teacherId) joinClassroomRoom(teacherId, created.id, { staff: true });
    emitClassroomUpdate({ type: 'classroom:created', classroomId: Number(created.id) });
    res.status(201).json({
      ok: true,
      classroom: {
        ...formatClassroom(created, { includeCode: true }),
        code: created.code,
        students: Number(created.student_count || 0),
      },
    });
  })
);

// DELETE /api/admin/classes/:idOrCode — borra por id numérico o por code (solo si no tiene alumnos)
router.delete(
  '/classes/:idOrCode',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const param = req.params.idOrCode;
    const cls = /^\d+$/.test(param)
      ? await db.get('SELECT id, code FROM classrooms WHERE id = $1 OR code = $2 LIMIT 1', [Number(param), param])
      : await db.get('SELECT id, code FROM classrooms WHERE code = $1 LIMIT 1', [param]);

    if (!cls) return res.status(404).json({ error: 'Clase no encontrada.' });

    const row = await db.get(
      `SELECT COUNT(*) AS cnt
       FROM classroom_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.classroom_id = $1 AND u.role = 'student'`,
      [cls.id]
    );
    if (Number(row?.cnt || 0) > 0) {
      return res.status(400).json({
        error: 'No se puede borrar una clase que tiene alumnos. Muévelos antes a otra clase.',
      });
    }
    await db.run('DELETE FROM classrooms WHERE id = $1', [cls.id]);
    emitClassroomUpdate({ type: 'classroom:deleted', classroomId: Number(cls.id) });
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
  'game-scores': { sql: ['DELETE FROM game_scores'], message: 'Clasificación del modo juego borrada.' },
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
