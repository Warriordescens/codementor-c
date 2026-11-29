import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  canAccessClassroom,
  findClassroom,
  formatClassroom,
  listClassroomsFor,
  listMembers,
  uniqueJoinCode,
} from '../repositories/classroomsRepo.js';
import { emitClassroomUpdate, joinClassroomRoom } from '../websocket.js';

const router = express.Router();
router.use(requireAuth);

const classSchema = z.object({
  name: z.string().trim().min(2, 'Escribe un nombre para la clase.').max(80),
  description: z.string().trim().max(400).optional().default(''),
});
const classPatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  regenerateCode: z.boolean().optional(),
});

/** Carga la clase y comprueba que el usuario la gestiona (dueño o admin). */
async function loadOwned(req, res) {
  const db = getDb();
  const cls = await findClassroom(db, req.params.id);
  if (!cls) {
    res.status(404).json({ error: 'Clase no encontrada.' });
    return null;
  }
  if (req.user.role !== 'admin' && Number(cls.teacher_id) !== req.user.id) {
    res.status(403).json({ error: 'Solo el profesor de la clase puede gestionarla.' });
    return null;
  }
  return cls;
}

// GET /api/classrooms/mine — clases del usuario
router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    res.json({ classrooms: await listClassroomsFor(getDb(), req.user) });
  })
);

// POST /api/classrooms — crear clase (profesor/admin)
router.post(
  '/',
  requireRole('teacher', 'admin'),
  validateBody(classSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const code = await uniqueJoinCode(db);
    const insert = await db.run(
      `INSERT INTO classrooms (code, name, description, teacher_id, join_code)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [`c-${code.toLowerCase()}`, req.body.name, req.body.description, req.user.id, code]
    );
    joinClassroomRoom(req.user.id, insert.lastInsertRowid, { staff: true });
    res.status(201).json({ classroom: formatClassroom(await findClassroom(db, insert.lastInsertRowid), { includeCode: true }) });
  })
);

// POST /api/classrooms/join — un alumno entra con el código de la clase
router.post(
  '/join',
  requireRole('student'),
  validateBody(z.object({ code: z.string().trim().min(4).max(12) })),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cls = await db.get('SELECT id FROM classrooms WHERE join_code = upper($1)', [req.body.code.replace(/\s+/g, '')]);
    if (!cls) return res.status(404).json({ error: 'No existe ninguna clase con ese código.', field: 'code' });
    const inserted = await db.run(
      'INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING classroom_id',
      [cls.id, req.user.id]
    );
    joinClassroomRoom(req.user.id, cls.id);
    emitClassroomUpdate({ type: 'member:joined', classroomId: Number(cls.id), userId: req.user.id });
    res.status(inserted.rowCount ? 201 : 200).json({
      classroom: formatClassroom(await findClassroom(db, cls.id)),
      alreadyMember: !inserted.rowCount,
    });
  })
);

// GET /api/classrooms/:id — detalle (con código si la gestionas)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cls = await findClassroom(db, req.params.id);
    if (!cls || !(await canAccessClassroom(db, req.user, cls))) return res.status(404).json({ error: 'Clase no encontrada.' });
    const manages = req.user.role === 'admin' || Number(cls.teacher_id) === req.user.id;
    res.json({ classroom: formatClassroom(cls, { includeCode: manages }) });
  })
);

// PATCH /api/classrooms/:id — renombrar, describir o regenerar código
router.patch(
  '/:id',
  requireRole('teacher', 'admin'),
  validateBody(classPatchSchema),
  asyncHandler(async (req, res) => {
    const cls = await loadOwned(req, res);
    if (!cls) return;
    const db = getDb();
    const code = req.body.regenerateCode ? await uniqueJoinCode(db) : cls.join_code;
    await db.run('UPDATE classrooms SET name = $1, description = $2, join_code = $3 WHERE id = $4', [
      req.body.name ?? cls.name,
      req.body.description ?? cls.description,
      code,
      cls.id,
    ]);
    res.json({ classroom: formatClassroom(await findClassroom(db, cls.id), { includeCode: true }) });
  })
);

// DELETE /api/classrooms/:id — borra la clase con sus tareas y temas
router.delete(
  '/:id',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const cls = await loadOwned(req, res);
    if (!cls) return;
    await getDb().run('DELETE FROM classrooms WHERE id = $1', [cls.id]);
    emitClassroomUpdate({ type: 'classroom:deleted', classroomId: Number(cls.id) });
    res.json({ ok: true });
  })
);

// POST /api/classrooms/:id/leave — un alumno sale de la clase
router.post(
  '/:id/leave',
  requireRole('student'),
  asyncHandler(async (req, res) => {
    const result = await getDb().run('DELETE FROM classroom_members WHERE classroom_id = $1 AND user_id = $2 RETURNING user_id', [
      Number(req.params.id),
      req.user.id,
    ]);
    if (!result.rowCount) return res.status(404).json({ error: 'No estás en esa clase.' });
    res.json({ ok: true });
  })
);

// GET /api/classrooms/:id/members — alumnos de la clase con su foto
router.get(
  '/:id/members',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const cls = await loadOwned(req, res);
    if (!cls) return;
    res.json({ classroom: formatClassroom(cls, { includeCode: true }), members: await listMembers(getDb(), cls.id) });
  })
);

// POST /api/classrooms/:id/members — el profesor añade un alumno por su usuario
router.post(
  '/:id/members',
  requireRole('teacher', 'admin'),
  validateBody(z.object({ username: z.string().trim().min(1).max(40) })),
  asyncHandler(async (req, res) => {
    const cls = await loadOwned(req, res);
    if (!cls) return;
    const db = getDb();
    const student = await db.get("SELECT id FROM users WHERE lower(username) = lower($1) AND role = 'student'", [req.body.username]);
    if (!student) return res.status(404).json({ error: 'No hay ningún alumno con ese usuario.', field: 'username' });
    await db.run('INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [cls.id, student.id]);
    joinClassroomRoom(student.id, cls.id);
    res.status(201).json({ members: await listMembers(db, cls.id) });
  })
);

// DELETE /api/classrooms/:id/members/:userId — quitar un alumno de la clase
router.delete(
  '/:id/members/:userId',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const cls = await loadOwned(req, res);
    if (!cls) return;
    const db = getDb();
    await db.run('DELETE FROM classroom_members WHERE classroom_id = $1 AND user_id = $2', [cls.id, Number(req.params.userId)]);
    res.json({ members: await listMembers(db, cls.id) });
  })
);

export default router;
