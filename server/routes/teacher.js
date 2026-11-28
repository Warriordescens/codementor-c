import express from 'express';
import { z } from 'zod';
import { getDb, formatChallengeRow } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody, customChallengeSchema } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildCustomChallengeDefinition } from '../services/evaluator.js';
import { generateExercise } from '../services/exerciseGenerator.js';
import { getAiMode } from '../services/ai-coach.js';
import { createCustomChallenge } from '../repositories/challengesRepo.js';
import { computeAutoGrade, listAssignmentStudents } from '../repositories/classroomRepo.js';
import { emitClassroomUpdate } from '../websocket.js';

const router = express.Router();
router.use(requireAuth, requireRole('teacher', 'admin'));

const idParam = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]);
const modeEnum = z.enum(['learning', 'correction']);

const generateSchema = z.object({
  mode: modeEnum,
  templateType: z.enum(['condition_guard', 'loop_accumulator']).optional(),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Básico'),
  topic: z.string().trim().max(120).optional(),
});

const manualSchema = customChallengeSchema.extend({ mode: modeEnum.optional().default('correction') });

const editSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  subtitle: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  goalSummary: z.string().trim().min(5).max(500).optional(),
});

const publishSchema = z
  .object({
    challengeId: idParam,
    audienceType: z.enum(['all', 'class', 'students']),
    audienceClass: z.string().trim().max(80).optional(),
    studentIds: z.array(idParam).max(500).optional().default([]),
    dueAt: z.union([z.string().datetime({ offset: true }), z.string().length(0), z.null()]).optional(),
  })
  .refine((v) => v.audienceType !== 'class' || Boolean(v.audienceClass), {
    message: 'Elige la clase.',
    path: ['audienceClass'],
  })
  .refine((v) => v.audienceType !== 'students' || v.studentIds.length > 0, {
    message: 'Elige al menos un alumno.',
    path: ['studentIds'],
  });

const gradeSchema = z.object({
  score: z.union([z.number().min(0).max(10), z.null()]),
  feedback: z.string().trim().max(1000).optional().default(''),
});

function audienceLabel(row) {
  if (row.audience_type === 'all') return 'Todos los alumnos';
  if (row.audience_type === 'class') return `Clase ${row.audience_class}`;
  const n = Number(row.target_count || 0);
  return `${n} alumno${n === 1 ? '' : 's'}`;
}

async function loadOwnedCustomChallenge(db, user, id) {
  const row = await db.get('SELECT * FROM challenges WHERE id = $1', [Number(id)]);
  if (!row) return { error: [404, 'Ejercicio no encontrado.'] };
  if (!row.eval_spec_json) return { error: [403, 'Los retos del catálogo no se pueden modificar.'] };
  if (user.role !== 'admin' && row.created_by && Number(row.created_by) !== user.id) {
    return { error: [403, 'Solo puedes modificar los ejercicios que has creado.'] };
  }
  return { row };
}

/** Notas por alumno para una tarea (automática + ajuste manual). */
async function gradeRowsForAssignment(db, assignment) {
  const students = await listAssignmentStudents(db, assignment);
  if (!students.length) return [];
  const ids = students.map((s) => Number(s.id));
  const [stats, manual] = await Promise.all([
    db.all(
      `SELECT u.id AS user_id, COALESCE(an.attempts, 0) AS attempts, COALESCE(an.passed, 0) AS passed,
              (SELECT MAX(score) FROM submissions sb WHERE sb.user_id = u.id AND sb.challenge_id = $1) AS best_score
       FROM users u LEFT JOIN analytics an ON an.user_id = u.id AND an.challenge_id = $1
       WHERE u.id = ANY($2::int[])`,
      [assignment.challenge_id, ids]
    ),
    db.all('SELECT * FROM grades WHERE assignment_id = $1', [assignment.id]),
  ]);
  const statsById = new Map(stats.map((s) => [Number(s.user_id), s]));
  const manualById = new Map(manual.map((g) => [Number(g.user_id), g]));

  return students.map((s) => {
    const st = statsById.get(Number(s.id)) || {};
    const passed = Boolean(st.passed);
    const attempts = Number(st.attempts || 0);
    const autoScore = computeAutoGrade({ passed, attempts, bestScore: st.best_score });
    const m = manualById.get(Number(s.id));
    const manualScore = m ? Number(m.score) : null;
    return {
      userId: Number(s.id),
      name: s.name,
      username: s.username,
      avatarColor: s.avatar_color,
      isSimulated: Boolean(s.is_simulated),
      status: passed ? 'done' : attempts > 0 ? 'in_progress' : 'pending',
      attempts,
      autoScore,
      manualScore,
      score: manualScore ?? autoScore,
      feedback: m?.feedback || '',
    };
  });
}

// GET /api/teacher/classes — clases para publicar tareas
router.get(
  '/classes',
  asyncHandler(async (req, res) => {
    const rows = await getDb().all(
      `SELECT c.code, c.name, COUNT(u.id) AS students
       FROM classrooms c LEFT JOIN users u ON u.class_group = c.code AND u.role = 'student'
       GROUP BY c.code, c.name ORDER BY c.name`
    );
    res.json({ classes: rows.map((r) => ({ code: r.code, name: r.name, students: Number(r.students) })) });
  })
);

// GET /api/teacher/students — alumnos con su progreso
router.get(
  '/students',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const rows = await db.all(
      `SELECT u.id, u.name, u.username, u.class_group, u.avatar_color, u.is_simulated, u.created_at,
              COALESCE(SUM(an.attempts), 0) AS attempts,
              COALESCE(SUM(an.passed), 0) AS solved,
              (SELECT behavior_status FROM analytics a2 WHERE a2.user_id = u.id ORDER BY a2.updated_at DESC LIMIT 1) AS behavior,
              (SELECT MAX(created_at) FROM submissions sb WHERE sb.user_id = u.id) AS last_activity
       FROM users u LEFT JOIN analytics an ON an.user_id = u.id
       WHERE u.role = 'student'
       GROUP BY u.id
       ORDER BY u.is_simulated ASC, u.name ASC`
    );
    const assignmentCount = await db.get('SELECT COUNT(*) AS cnt FROM assignments');
    res.json({
      totalAssignments: Number(assignmentCount?.cnt || 0),
      students: rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        username: r.username,
        classGroup: r.class_group,
        avatarColor: r.avatar_color,
        isSimulated: Boolean(r.is_simulated),
        attempts: Number(r.attempts),
        solved: Number(r.solved),
        behaviorStatus: r.behavior || null,
        lastActivity: r.last_activity,
      })),
    });
  })
);

// GET /api/teacher/exercises — banco de ejercicios (catálogo + creados)
router.get(
  '/exercises',
  asyncHandler(async (req, res) => {
    const rows = await getDb().all(
      `SELECT c.*, u.name AS author_name,
              (SELECT COUNT(*) FROM assignments a WHERE a.challenge_id = c.id) AS assignment_count
       FROM challenges c LEFT JOIN users u ON u.id = c.created_by
       ORDER BY c.order_index DESC`
    );
    res.json({
      aiMode: getAiMode(),
      exercises: rows.map((r) => ({
        ...formatChallengeRow(r),
        authorName: r.author_name || 'Catálogo',
        isCatalog: !r.eval_spec_json,
        canEdit: Boolean(r.eval_spec_json) && (req.user.role === 'admin' || !r.created_by || Number(r.created_by) === req.user.id),
        assignmentCount: Number(r.assignment_count),
      })),
    });
  })
);

// POST /api/teacher/exercises/generate — ejercicio generado con IA (borrador)
router.post(
  '/exercises/generate',
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const def = await generateExercise(req.body);
    const challenge = await createCustomChallenge(getDb(), { ...def, createdBy: req.user.id });
    res.status(201).json({ challenge, generatedBy: def.generatedBy });
  })
);

// POST /api/teacher/exercises — ejercicio creado a mano por el profesor
router.post(
  '/exercises',
  validateBody(manualSchema),
  asyncHandler(async (req, res) => {
    const { mode, ...rest } = req.body;
    const def = buildCustomChallengeDefinition({ ...rest, createdBy: req.user.id });
    const challenge = await createCustomChallenge(getDb(), { ...def, mode });
    res.status(201).json({ challenge });
  })
);

// PATCH /api/teacher/exercises/:id — editar textos del ejercicio
router.patch(
  '/exercises/:id',
  validateBody(editSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { row, error } = await loadOwnedCustomChallenge(db, req.user, req.params.id);
    if (error) return res.status(error[0]).json({ error: error[1] });
    const next = {
      title: req.body.title ?? row.title,
      subtitle: req.body.subtitle ?? row.subtitle,
      description: req.body.description ?? row.description,
      goal_summary: req.body.goalSummary ?? row.goal_summary,
    };
    const updated = await db.run(
      `UPDATE challenges SET title = $1, subtitle = $2, description = $3, goal_summary = $4 WHERE id = $5 RETURNING *`,
      [next.title, next.subtitle, next.description, next.goal_summary, row.id]
    );
    res.json({ challenge: formatChallengeRow(updated.rows[0]) });
  })
);

// DELETE /api/teacher/exercises/:id — borra el ejercicio y sus tareas publicadas
router.delete(
  '/exercises/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { row, error } = await loadOwnedCustomChallenge(db, req.user, req.params.id);
    if (error) return res.status(error[0]).json({ error: error[1] });
    await db.run('DELETE FROM challenges WHERE id = $1', [row.id]);
    emitClassroomUpdate({ type: 'exercise:deleted', challengeId: Number(row.id) });
    res.json({ ok: true });
  })
);

// GET /api/teacher/assignments — tareas publicadas con progreso
router.get(
  '/assignments',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const rows = await db.all(
      `SELECT a.*, c.title, c.mode, c.concept, c.difficulty, t.name AS teacher_name,
              (SELECT COUNT(*) FROM assignment_students s WHERE s.assignment_id = a.id) AS target_count
       FROM assignments a
       JOIN challenges c ON c.id = a.challenge_id
       LEFT JOIN users t ON t.id = a.teacher_id
       ORDER BY a.published_at DESC, a.id DESC`
    );
    const assignments = [];
    for (const r of rows) {
      const grades = await gradeRowsForAssignment(db, r);
      const scored = grades.filter((g) => g.score !== null);
      assignments.push({
        id: Number(r.id),
        challengeId: Number(r.challenge_id),
        title: r.title,
        mode: r.mode,
        concept: r.concept,
        difficulty: r.difficulty,
        teacherName: r.teacher_name || '—',
        audienceType: r.audience_type,
        audienceClass: r.audience_class,
        audienceLabel: audienceLabel(r),
        dueAt: r.due_at,
        publishedAt: r.published_at,
        gradesPublished: Boolean(r.grades_published),
        targets: grades.length,
        done: grades.filter((g) => g.status === 'done').length,
        average: scored.length ? Math.round((scored.reduce((s, g) => s + g.score, 0) / scored.length) * 100) / 100 : null,
      });
    }
    res.json({ assignments });
  })
);

// POST /api/teacher/assignments — publicar una tarea para un alumno, un grupo o todos
router.post(
  '/assignments',
  validateBody(publishSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { challengeId, audienceType, audienceClass, studentIds, dueAt } = req.body;
    const challenge = await db.get('SELECT id, title FROM challenges WHERE id = $1', [Number(challengeId)]);
    if (!challenge) return res.status(404).json({ error: 'Ejercicio no encontrado.' });

    let cleanIds = [];
    if (audienceType === 'students') {
      const valid = await db.all("SELECT id FROM users WHERE role = 'student' AND id = ANY($1::int[])", [
        studentIds.map(Number),
      ]);
      cleanIds = valid.map((r) => Number(r.id));
      if (!cleanIds.length) return res.status(400).json({ error: 'Ninguno de los alumnos elegidos existe.' });
    }
    if (audienceType === 'class') {
      const cls = await db.get('SELECT code FROM classrooms WHERE code = $1', [audienceClass]);
      if (!cls) return res.status(400).json({ error: 'La clase elegida no existe.' });
    }

    const insert = await db.run(
      `INSERT INTO assignments (challenge_id, teacher_id, audience_type, audience_class, due_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [challenge.id, req.user.id, audienceType, audienceType === 'class' ? audienceClass : null, dueAt || null]
    );
    const assignment = insert.rows[0];
    for (const id of cleanIds) {
      await db.run('INSERT INTO assignment_students (assignment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        assignment.id,
        id,
      ]);
    }
    emitClassroomUpdate({ type: 'assignment:new', assignmentId: Number(assignment.id), title: challenge.title });
    res.status(201).json({
      assignment: { id: Number(assignment.id), challengeId: Number(challenge.id), audienceLabel: audienceLabel({ ...assignment, target_count: cleanIds.length }) },
    });
  })
);

// DELETE /api/teacher/assignments/:id — retirar una tarea publicada
router.delete(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await db.run('DELETE FROM assignments WHERE id = $1 RETURNING id', [Number(req.params.id)]);
    if (!result.rowCount) return res.status(404).json({ error: 'Tarea no encontrada.' });
    emitClassroomUpdate({ type: 'assignment:deleted', assignmentId: Number(req.params.id) });
    res.json({ ok: true });
  })
);

// GET /api/teacher/assignments/:id/grades — notas por alumno de una tarea
router.get(
  '/assignments/:id/grades',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const assignment = await db.get(
      `SELECT a.*, c.title, c.mode,
              (SELECT COUNT(*) FROM assignment_students s WHERE s.assignment_id = a.id) AS target_count
       FROM assignments a JOIN challenges c ON c.id = a.challenge_id WHERE a.id = $1`,
      [Number(req.params.id)]
    );
    if (!assignment) return res.status(404).json({ error: 'Tarea no encontrada.' });
    const grades = await gradeRowsForAssignment(db, assignment);
    res.json({
      assignment: {
        id: Number(assignment.id),
        title: assignment.title,
        mode: assignment.mode,
        audienceLabel: audienceLabel(assignment),
        gradesPublished: Boolean(assignment.grades_published),
        dueAt: assignment.due_at,
      },
      grades,
    });
  })
);

// PUT /api/teacher/assignments/:id/grades/:userId — ajustar nota (null = volver a la automática)
router.put(
  '/assignments/:id/grades/:userId',
  validateBody(gradeSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const assignmentId = Number(req.params.id);
    const userId = Number(req.params.userId);
    const assignment = await db.get('SELECT * FROM assignments WHERE id = $1', [assignmentId]);
    if (!assignment) return res.status(404).json({ error: 'Tarea no encontrada.' });
    const targets = await listAssignmentStudents(db, assignment);
    if (!targets.some((s) => Number(s.id) === userId)) {
      return res.status(400).json({ error: 'Ese alumno no tiene asignada esta tarea.' });
    }

    const { score, feedback } = req.body;
    if (score === null && !feedback) {
      await db.run('DELETE FROM grades WHERE assignment_id = $1 AND user_id = $2', [assignmentId, userId]);
    } else {
      const rows = await gradeRowsForAssignment(db, assignment);
      const auto = rows.find((r) => r.userId === userId)?.autoScore ?? 0;
      await db.run(
        `INSERT INTO grades (assignment_id, user_id, score, feedback, graded_by, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (assignment_id, user_id) DO UPDATE
           SET score = EXCLUDED.score, feedback = EXCLUDED.feedback, graded_by = EXCLUDED.graded_by, updated_at = NOW()`,
        [assignmentId, userId, score ?? auto, feedback || null, req.user.id]
      );
    }
    const rows = await gradeRowsForAssignment(db, assignment);
    if (assignment.grades_published) emitClassroomUpdate({ type: 'grades:updated', assignmentId });
    res.json({ grade: rows.find((r) => r.userId === userId) });
  })
);

// POST /api/teacher/assignments/:id/publish-grades — publicar u ocultar notas a los alumnos
router.post(
  '/assignments/:id/publish-grades',
  validateBody(z.object({ published: z.boolean() })),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await db.run('UPDATE assignments SET grades_published = $1 WHERE id = $2 RETURNING id', [
      req.body.published ? 1 : 0,
      Number(req.params.id),
    ]);
    if (!result.rowCount) return res.status(404).json({ error: 'Tarea no encontrada.' });
    emitClassroomUpdate({ type: 'grades:published', assignmentId: Number(req.params.id), published: req.body.published });
    res.json({ ok: true, published: req.body.published });
  })
);

export default router;
