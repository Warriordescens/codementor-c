import express from 'express';
import { z } from 'zod';
import { getDb, formatChallengeRow, parseJsonCol } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireClassroom } from '../middleware/classroom.js';
import {
  validateBody,
  customChallengeSchema,
  freeBlockSchema,
  aiBlocksSpecSchema,
  validateAiBlocksConsistency,
} from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildCustomChallengeDefinition, normalizeFreeBlocks } from '../services/evaluator.js';
import { getAiMode } from '../services/ai-coach.js';
import { avatarUrlFor } from '../services/avatars.js';
import { extractDocumentText, MAX_FILE_BYTES } from '../services/documentText.js';
import { generateAiExercise, hasOpenAiKey } from '../services/aiExerciseGenerator.js';
import { generateTomorrowClassPlan } from '../services/classAdvisor.js';
import { ERROR_LABELS, ERROR_CONCEPTS } from '../services/evaluator.js';
import { createCustomChallenge } from '../repositories/challengesRepo.js';
import { computeAutoGrade, listAssignmentStudents } from '../repositories/classroomRepo.js';
import { listClassroomsFor } from '../repositories/classroomsRepo.js';
import { emitClassroomUpdate } from '../websocket.js';

const router = express.Router();
router.use(requireAuth, requireRole('teacher', 'admin'));

const idParam = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]);
const modeEnum = z.enum(['learning', 'correction']);
const langEnum = z.enum(['c', 'java', 'python']);

const manualSchema = customChallengeSchema;

const aiExerciseSchema = z.object({
  title: z.string().trim().min(2, 'Escribe un título.').max(120),
  description: z.string().trim().max(2000).optional().default(''),
  mode: modeEnum.optional().default('learning'),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Básico'),
  language: z.enum(['c', 'java', 'python']).optional().default('c'),
  count: z.number().int().min(1).max(5).optional().default(1),
  files: z
    .array(
      z.object({
        filename: z.string().trim().min(1).max(200),
        mimeType: z.string().trim().max(120).optional().default(''),
        contentBase64: z.string().min(1).max(Math.ceil((MAX_FILE_BYTES * 4) / 3) + 16),
      })
    )
    .max(10)
    .optional()
    .default([]),
});

const editSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  subtitle: z.string().trim().max(180).optional(),
  concept: z.string().trim().max(100).optional(),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional(),
  description: z.string().trim().min(5).max(1500).optional(),
  goalSummary: z.string().trim().max(500).optional(),
  mode: modeEnum.optional(),
  language: langEnum.optional(),
  cWrapperTop: z.string().max(1000).optional(),
  cWrapperBottom: z.string().max(500).optional(),
  initialBlocks: z.array(freeBlockSchema).min(1).max(40).optional(),
  evalSpec: aiBlocksSpecSchema.optional(),
});

const publishSchema = z
  .object({
    challengeId: idParam,
    audienceType: z.enum(['all', 'class', 'students']).default('class'),
    audienceClass: z.string().trim().max(80).optional(),
    studentIds: z.array(idParam).max(500).optional().default([]),
    dueAt: z.union([z.string().datetime({ offset: true }), z.string().length(0), z.null()]).optional(),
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
  if (row.audience_type === 'all') return row.audience_class ? `Clase ${row.audience_class}` : 'Toda la clase';
  if (row.audience_type === 'class') return row.audience_class ? `Clase ${row.audience_class}` : 'Toda la clase';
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
      avatarUrl: avatarUrlFor(s.id, s.avatar_version),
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

// GET /api/teacher/classes — compatibilidad: clases del profesor
router.get(
  '/classes',
  asyncHandler(async (req, res) => {
    const classrooms = await listClassroomsFor(getDb(), req.user);
    res.json({
      classes: classrooms.map((c) => ({
        id: c.id,
        code: c.name,
        name: c.name,
        description: c.description,
        joinCode: c.joinCode,
        students: c.studentCount,
        studentCount: c.studentCount,
      })),
    });
  })
);

// GET /api/teacher/students — alumnos de la clase activa con su progreso
router.get(
  '/students',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const classroomId = req.classroom.id;
    const rows = await db.all(
      `SELECT u.id, u.name, u.username, u.class_group, u.avatar_color, u.avatar_version, u.is_simulated, u.created_at,
              COALESCE(SUM(an.attempts), 0) AS attempts,
              COALESCE(SUM(an.passed), 0) AS solved,
              (SELECT a2.behavior_status
               FROM analytics a2
               WHERE a2.user_id = u.id
                 AND a2.challenge_id IN (SELECT DISTINCT challenge_id FROM assignments WHERE classroom_id = $1 AND is_practice = 0)
               ORDER BY a2.updated_at DESC LIMIT 1) AS behavior,
              (SELECT MAX(sb.created_at)
               FROM submissions sb
               WHERE sb.user_id = u.id
                 AND sb.challenge_id IN (SELECT DISTINCT challenge_id FROM assignments WHERE classroom_id = $1 AND is_practice = 0)) AS last_activity
       FROM classroom_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN analytics an
         ON an.user_id = u.id
        AND an.challenge_id IN (SELECT DISTINCT challenge_id FROM assignments WHERE classroom_id = $1 AND is_practice = 0)
       WHERE m.classroom_id = $1 AND u.role = 'student'
       GROUP BY u.id
       ORDER BY u.is_simulated ASC, u.name ASC`,
      [classroomId]
    );
    const assignmentCount = await db.get(
      'SELECT COUNT(*) AS cnt FROM assignments WHERE is_practice = 0 AND classroom_id = $1',
      [classroomId]
    );
    res.json({
      classroom: { id: Number(req.classroom.id), name: req.classroom.name },
      totalAssignments: Number(assignmentCount?.cnt || 0),
      students: rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        username: r.username,
        classGroup: r.class_group,
        avatarColor: r.avatar_color,
        avatarUrl: avatarUrlFor(r.id, r.avatar_version),
        isSimulated: Boolean(r.is_simulated),
        attempts: Number(r.attempts),
        solved: Number(r.solved),
        behaviorStatus: r.behavior || null,
        lastActivity: r.last_activity,
      })),
    });
  })
);

// GET /api/teacher/exercises — banco compartido de ejercicios (catálogo + creados)
router.get(
  '/exercises',
  asyncHandler(async (req, res) => {
    // Un profesor ve el catálogo, los suyos y los compartidos sin autor; nunca los de otro profesor.
    const isTeacher = req.user.role === 'teacher';
    const rows = await getDb().all(
      `SELECT c.*, u.name AS author_name,
              (SELECT COUNT(*) FROM assignments a WHERE a.challenge_id = c.id) AS assignment_count
       FROM challenges c LEFT JOIN users u ON u.id = c.created_by
       WHERE c.is_practice = 0
         ${isTeacher ? 'AND (c.eval_spec_json IS NULL OR c.created_by = $1 OR c.created_by IS NULL)' : ''}
       ORDER BY c.order_index DESC`,
      isTeacher ? [req.user.id] : []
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

// POST /api/teacher/exercises — ejercicio creado a mano (plantilla o bloques libres ai_blocks)
router.post(
  '/exercises',
  validateBody(manualSchema),
  asyncHandler(async (req, res) => {
    const def = buildCustomChallengeDefinition({ ...req.body, createdBy: req.user.id });
    const challenge = await createCustomChallenge(getDb(), def);
    res.status(201).json({ challenge });
  })
);

// POST /api/teacher/exercises/ai — ejercicios generados con IA desde título, descripción y documentos adjuntos
router.post(
  '/exercises/ai',
  validateBody(aiExerciseSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { title, description, mode, difficulty, language, count, files } = req.body;

    const extractedFiles = [];
    for (const f of files) {
      try {
        const buffer = Buffer.from(f.contentBase64, 'base64');
        const extracted = await extractDocumentText(f.filename, buffer);
        extractedFiles.push({ filename: f.filename, text_content: extracted.text });
      } catch (err) {
        return res.status(err.status || 400).json({ error: `${f.filename}: ${err.message}` });
      }
    }

    const avoidTitles = [];
    const created = [];
    const errors = [];
    for (let i = 0; i < count; i++) {
      try {
        const def = await generateAiExercise({
          topic: { title, description },
          files: extractedFiles,
          mode,
          difficulty,
          instructions: description,
          avoidTitles,
          language,
          uiLanguage: req.user.preferences?.language || 'es',
          preferTopicTitle: count === 1,
        });
        const challenge = await createCustomChallenge(db, { ...def, createdBy: req.user.id });
        created.push(challenge);
        avoidTitles.unshift(def.title);
      } catch (err) {
        errors.push(err.message);
        if (err.status === 503 || /API key|límite de uso|saldo/.test(err.message)) break;
      }
    }

    if (!created.length) {
      return res.status(502).json({ error: errors[0] || 'No se pudo generar el ejercicio.' });
    }
    res.status(201).json({
      exercises: created,
      errors,
      generatedBy: hasOpenAiKey() ? 'openai' : 'demo',
    });
  })
);

// PATCH /api/teacher/exercises/:id — editar textos, metadatos y (en ai_blocks) bloques/solución
router.patch(
  '/exercises/:id',
  validateBody(editSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { row, error } = await loadOwnedCustomChallenge(db, req.user, req.params.id);
    if (error) return res.status(error[0]).json({ error: error[1] });

    const existingBlocks = parseJsonCol(row.initial_blocks_json, []);
    const existingSpec = parseJsonCol(row.eval_spec_json, null);

    let nextBlocks = existingBlocks;
    let nextSpec = existingSpec;

    if (req.body.initialBlocks !== undefined || req.body.evalSpec !== undefined) {
      const candidateSpec = req.body.evalSpec ?? existingSpec;
      if (candidateSpec?.templateType !== 'ai_blocks') {
        return res.status(400).json({
          error: 'Solo los ejercicios de bloques libres permiten editar los bloques y la solución.',
        });
      }
      const candidateBlocks = req.body.initialBlocks ?? existingBlocks;
      const issues = validateAiBlocksConsistency(candidateBlocks, candidateSpec);
      if (issues.length > 0) {
        return res.status(400).json({
          error: 'Datos de entrada inválidos.',
          details: issues.map((issue) => ({
            path: issue.path.join('.') || 'body',
            message: issue.message,
          })),
          requestId: req.id || null,
        });
      }
      nextBlocks = normalizeFreeBlocks(candidateBlocks);
      nextSpec = {
        templateType: 'ai_blocks',
        solution: {
          order: candidateSpec.solution.order,
          fields: candidateSpec.solution.fields || {},
        },
        hints: candidateSpec.hints || {},
      };
    }

    const next = {
      title: req.body.title ?? row.title,
      subtitle: req.body.subtitle !== undefined ? req.body.subtitle || row.subtitle : row.subtitle,
      concept: req.body.concept ? req.body.concept : row.concept,
      difficulty: req.body.difficulty ?? row.difficulty,
      description: req.body.description ?? row.description,
      goal_summary: req.body.goalSummary !== undefined ? req.body.goalSummary || row.goal_summary : row.goal_summary,
      mode: req.body.mode ?? row.mode,
      language: req.body.language ?? row.language,
      c_wrapper_top: req.body.cWrapperTop !== undefined ? req.body.cWrapperTop : row.c_wrapper_top,
      c_wrapper_bottom: req.body.cWrapperBottom !== undefined ? req.body.cWrapperBottom : row.c_wrapper_bottom,
      initial_blocks_json: JSON.stringify(nextBlocks),
      eval_spec_json: JSON.stringify(nextSpec),
    };

    const updated = await db.run(
      `UPDATE challenges
       SET title = $1, subtitle = $2, concept = $3, difficulty = $4,
           description = $5, goal_summary = $6, mode = $7, language = $8,
           c_wrapper_top = $9, c_wrapper_bottom = $10,
           initial_blocks_json = $11, eval_spec_json = $12
       WHERE id = $13
       RETURNING *`,
      [
        next.title,
        next.subtitle,
        next.concept,
        next.difficulty,
        next.description,
        next.goal_summary,
        next.mode,
        next.language,
        next.c_wrapper_top,
        next.c_wrapper_bottom,
        next.initial_blocks_json,
        next.eval_spec_json,
        row.id,
      ]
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

// GET /api/teacher/assignments — tareas publicadas en la clase activa con progreso
router.get(
  '/assignments',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const rows = await db.all(
      `SELECT a.*, c.title, c.mode, c.concept, c.difficulty, c.language, t.name AS teacher_name,
              (SELECT COUNT(*) FROM assignment_students s WHERE s.assignment_id = a.id) AS target_count
       FROM assignments a
       JOIN challenges c ON c.id = a.challenge_id
       LEFT JOIN users t ON t.id = a.teacher_id
       WHERE a.is_practice = 0 AND a.classroom_id = $1
       ORDER BY a.published_at DESC, a.id DESC`,
      [req.classroom.id]
    );
    const assignments = [];
    for (const r of rows) {
      const grades = await gradeRowsForAssignment(db, r);
      const scored = grades.filter((g) => g.score !== null);
      assignments.push({
        id: Number(r.id),
        challengeId: Number(r.challenge_id),
        classroomId: Number(r.classroom_id),
        title: r.title,
        mode: r.mode,
        language: r.language || 'c',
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

// POST /api/teacher/assignments — publicar una tarea en la clase activa (para toda la clase o alumnos concretos)
router.post(
  '/assignments',
  requireClassroom,
  validateBody(publishSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { challengeId, audienceType, studentIds, dueAt } = req.body;
    const challenge = await db.get('SELECT id, title FROM challenges WHERE id = $1', [Number(challengeId)]);
    if (!challenge) return res.status(404).json({ error: 'Ejercicio no encontrado.' });

    const normalizedAudience = audienceType === 'students' ? 'students' : 'class';
    let cleanIds = [];
    if (normalizedAudience === 'students') {
      const valid = await db.all(
        `SELECT u.id
         FROM classroom_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.classroom_id = $1 AND u.role = 'student' AND u.id = ANY($2::int[])`,
        [req.classroom.id, studentIds.map(Number)]
      );
      cleanIds = valid.map((r) => Number(r.id));
      if (!cleanIds.length) {
        return res.status(400).json({ error: 'Ninguno de los alumnos elegidos pertenece a esta clase.' });
      }
    }

    const insert = await db.run(
      `INSERT INTO assignments (challenge_id, teacher_id, classroom_id, audience_type, audience_class, due_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [challenge.id, req.user.id, req.classroom.id, normalizedAudience, req.classroom.name, dueAt || null]
    );
    const assignment = insert.rows[0];
    for (const id of cleanIds) {
      await db.run('INSERT INTO assignment_students (assignment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        assignment.id,
        id,
      ]);
    }
    emitClassroomUpdate({
      type: 'assignment:new',
      classroomId: Number(req.classroom.id),
      assignmentId: Number(assignment.id),
      title: challenge.title,
    });
    res.status(201).json({
      assignment: {
        id: Number(assignment.id),
        challengeId: Number(challenge.id),
        classroomId: Number(req.classroom.id),
        audienceType: assignment.audience_type,
        audienceClass: assignment.audience_class,
        audienceLabel: audienceLabel({ ...assignment, target_count: cleanIds.length }),
      },
    });
  })
);

// DELETE /api/teacher/assignments/:id — retirar una tarea publicada de la clase activa
router.delete(
  '/assignments/:id',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await db.run(
      'DELETE FROM assignments WHERE id = $1 AND classroom_id = $2 RETURNING id',
      [Number(req.params.id), req.classroom.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Tarea no encontrada.' });
    emitClassroomUpdate({
      type: 'assignment:deleted',
      classroomId: Number(req.classroom.id),
      assignmentId: Number(req.params.id),
    });
    res.json({ ok: true });
  })
);

// GET /api/teacher/assignments/:id/grades — notas por alumno de una tarea de la clase activa
router.get(
  '/assignments/:id/grades',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const assignment = await db.get(
      `SELECT a.*, c.title, c.mode,
              (SELECT COUNT(*) FROM assignment_students s WHERE s.assignment_id = a.id) AS target_count
       FROM assignments a JOIN challenges c ON c.id = a.challenge_id
       WHERE a.id = $1 AND a.classroom_id = $2`,
      [Number(req.params.id), req.classroom.id]
    );
    if (!assignment) return res.status(404).json({ error: 'Tarea no encontrada.' });
    const grades = await gradeRowsForAssignment(db, assignment);
    res.json({
      assignment: {
        id: Number(assignment.id),
        classroomId: Number(assignment.classroom_id),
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
  requireClassroom,
  validateBody(gradeSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const assignmentId = Number(req.params.id);
    const userId = Number(req.params.userId);
    const assignment = await db.get(
      'SELECT * FROM assignments WHERE id = $1 AND classroom_id = $2',
      [assignmentId, req.classroom.id]
    );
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
    if (assignment.grades_published) {
      emitClassroomUpdate({ type: 'grades:updated', classroomId: Number(req.classroom.id), assignmentId });
    }
    res.json({ grade: rows.find((r) => r.userId === userId) });
  })
);

// POST /api/teacher/assignments/:id/publish-grades — publicar u ocultar notas a los alumnos
router.post(
  '/assignments/:id/publish-grades',
  requireClassroom,
  validateBody(z.object({ published: z.boolean() })),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await db.run(
      'UPDATE assignments SET grades_published = $1 WHERE id = $2 AND classroom_id = $3 RETURNING id',
      [req.body.published ? 1 : 0, Number(req.params.id), req.classroom.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Tarea no encontrada.' });
    emitClassroomUpdate({
      type: 'grades:published',
      classroomId: Number(req.classroom.id),
      assignmentId: Number(req.params.id),
      published: req.body.published,
    });
    res.json({ ok: true, published: req.body.published });
  })
);

const createDrillSchema = z.object({
  title: z.string().trim().min(2).max(120),
  concept: z.string().trim().max(100).optional().default('Refuerzo en C'),
  description: z.string().trim().max(1000).optional().default(''),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Básico'),
  language: langEnum.optional().default('c'),
  mode: modeEnum.optional().default('correction'),
  targetStudentIds: z.array(idParam).max(500).optional().default([]),
});

// POST /api/teacher/class-plan — Copiloto "La clase de mañana" para la clase activa
router.post(
  '/class-plan',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const classroomId = req.classroom.id;

    const [classroomChallenges, studentRows] = await Promise.all([
      db.all(
        `SELECT DISTINCT c.id, c.slug, c.title, c.order_index
         FROM assignments a
         JOIN challenges c ON c.id = a.challenge_id
         WHERE a.classroom_id = $1 AND a.is_practice = 0
         ORDER BY c.order_index ASC`,
        [classroomId]
      ),
      db.all(
        `SELECT u.id, u.name, u.username
         FROM classroom_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.classroom_id = $1 AND u.role = 'student'
         ORDER BY u.is_simulated ASC, u.id ASC`,
        [classroomId]
      ),
    ]);

    const studentIds = studentRows.map((u) => Number(u.id));
    const classroomChallengeIds = classroomChallenges.map((c) => Number(c.id));

    let analyticsRows = [];
    let failedSubs = [];
    if (studentIds.length > 0 && classroomChallengeIds.length > 0) {
      [analyticsRows, failedSubs] = await Promise.all([
        db.all(
          `SELECT * FROM analytics
           WHERE user_id = ANY($1::int[]) AND challenge_id = ANY($2::int[])
           ORDER BY updated_at DESC, id DESC`,
          [studentIds, classroomChallengeIds]
        ),
        db.all(
          `SELECT s.error_tag, s.user_id
           FROM submissions s
           WHERE s.error_tag IS NOT NULL
             AND s.user_id = ANY($1::int[])
             AND s.challenge_id = ANY($2::int[])`,
          [studentIds, classroomChallengeIds]
        ),
      ]);
    }

    const analyticsByUser = new Map();
    for (const row of analyticsRows) {
      const uid = Number(row.user_id);
      if (!analyticsByUser.has(uid)) analyticsByUser.set(uid, []);
      analyticsByUser.get(uid).push(row);
    }

    const students = studentRows.map((u) => {
      const uid = Number(u.id);
      const list = analyticsByUser.get(uid) || [];
      const activeUnpassed = list.filter((a) => !a.passed);
      const focusRow = activeUnpassed[0] || list[0] || null;
      return {
        id: uid,
        name: u.name,
        username: u.username,
        completedChallenges: list.filter((a) => Boolean(a.passed)).length,
        behaviorStatus: focusRow ? focusRow.behavior_status : 'reasoning',
        lastErrorTag: focusRow?.last_error_tag || null,
      };
    });

    const radarMap = new Map();
    for (const sub of failedSubs) {
      const tag = sub.error_tag;
      if (!radarMap.has(tag)) {
        radarMap.set(tag, {
          errorTag: tag,
          label: ERROR_LABELS[tag] || tag,
          concept: ERROR_CONCEPTS[tag] || 'Lógica en C',
          count: 0,
          studentsSet: new Set(),
        });
      }
      const entry = radarMap.get(tag);
      entry.count += 1;
      entry.studentsSet.add(Number(sub.user_id));
    }
    const errorRadar = Array.from(radarMap.values())
      .map((e) => ({
        errorTag: e.errorTag,
        label: e.label,
        concept: e.concept,
        count: e.count,
        affectedStudents: e.studentsSet.size,
      }))
      .sort((a, b) => b.count - a.count);

    const { plan, aiMode } = await generateTomorrowClassPlan({
      classroom: req.classroom,
      students,
      errorRadar,
      challenges: classroomChallenges,
      uiLanguage: req.body?.uiLanguage || req.user.preferences?.language || 'es',
    });

    res.json({
      classroom: { id: req.classroom.id, name: req.classroom.name },
      generatedAt: new Date().toISOString(),
      aiMode,
      plan,
    });
  })
);

// POST /api/teacher/class-plan/create-drill — crea borrador de micro-refuerzo desde el plan
router.post(
  '/class-plan/create-drill',
  requireClassroom,
  validateBody(createDrillSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { title, concept, description, difficulty, language, mode, targetStudentIds } = req.body;
    const def = await generateAiExercise({
      topic: { title, description: description || concept },
      files: [],
      mode,
      difficulty,
      instructions: description || `Micro-refuerzo sobre ${concept}`,
      avoidTitles: [],
      language,
      uiLanguage: req.user.preferences?.language || 'es',
      preferTopicTitle: true,
    });
    const challenge = await createCustomChallenge(db, {
      ...def,
      title: title || def.title,
      concept: concept || def.concept,
      createdBy: req.user.id,
    });
    res.status(201).json({
      challenge,
      suggestedStudentIds: targetStudentIds.map(Number),
    });
  })
);

export default router;
