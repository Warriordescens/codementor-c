import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import { findVisibleAssignment, listActivitiesForStudent } from '../repositories/classroomRepo.js';
import { createCustomChallenge } from '../repositories/challengesRepo.js';
import { generateAiExercise, isAiConfigured } from '../services/aiExerciseGenerator.js';

const PRACTICE_PER_HOUR = Number(process.env.PRACTICE_PER_HOUR) || 10;
const practiceSchema = z.object({
  topicId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Básico'),
  language: z.enum(['c', 'java', 'python']).optional().default('c'),
  uiLanguage: z.enum(['es', 'ca', 'en']).optional(),
});

const router = express.Router();

router.use(requireAuth, requireRole('student'));

// GET /api/classroom/activities — tareas hechas y por hacer
router.get(
  '/activities',
  asyncHandler(async (req, res) => {
    const activities = await listActivitiesForStudent(getDb(), req.user);
    res.json({ activities });
  })
);

// GET /api/classroom/activities/:assignmentId — comprueba que la tarea es visible
router.get(
  '/activities/:assignmentId',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const assignment = await findVisibleAssignment(db, req.user, req.params.assignmentId);
    if (!assignment) return res.status(404).json({ error: 'Actividad no encontrada.' });
    const activity = (await listActivitiesForStudent(db, req.user)).find(
      (a) => a.assignmentId === Number(assignment.id)
    );
    res.json({ activity });
  })
);

// GET /api/classroom/grades — notas publicadas
router.get(
  '/grades',
  asyncHandler(async (req, res) => {
    const activities = await listActivitiesForStudent(getDb(), req.user);
    const grades = activities
      .filter((a) => a.gradesPublished && a.grade !== null)
      .map((a) => ({
        assignmentId: a.assignmentId,
        title: a.title,
        mode: a.mode,
        concept: a.concept,
        grade: a.grade,
        feedback: a.feedback,
        publishedAt: a.publishedAt,
      }));
    const average = grades.length
      ? Math.round((grades.reduce((sum, g) => sum + g.grade, 0) / grades.length) * 100) / 100
      : null;
    res.json({ grades, average, pendingCount: activities.filter((a) => !a.gradesPublished).length });
  })
);

// GET /api/classroom/classmates — compañeros de clase y profesorado
router.get(
  '/classmates',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const [students, teachers] = await Promise.all([
      db.all(
        `SELECT id, name, username, avatar_color FROM users
         WHERE role = 'student' AND class_group = $1
         ORDER BY name ASC`,
        [req.user.classGroup]
      ),
      db.all(
        `SELECT DISTINCT u.id, u.name, u.username, u.avatar_color FROM users u
         LEFT JOIN classrooms c ON c.teacher_id = u.id
         WHERE u.role = 'teacher' AND (c.code = $1 OR u.class_group = $1)
         ORDER BY u.name ASC`,
        [req.user.classGroup]
      ),
    ]);
    const fmt = (r) => ({
      id: Number(r.id),
      name: r.name,
      username: r.username,
      avatarColor: r.avatar_color,
      isMe: Number(r.id) === req.user.id,
    });
    res.json({ classGroup: req.user.classGroup, students: students.map(fmt), teachers: teachers.map(fmt) });
  })
);

// GET /api/classroom/topics — temas visibles para practicar con IA
router.get(
  '/topics',
  asyncHandler(async (req, res) => {
    const rows = await getDb().all(
      `SELECT t.id, t.title, t.description,
              (SELECT COUNT(*) FROM topic_files f WHERE f.topic_id = t.id) AS file_count
       FROM topics t WHERE t.visible_to_students = 1 ORDER BY t.created_at DESC, t.id DESC`
    );
    res.json({
      aiConfigured: isAiConfigured(),
      topics: rows.map((r) => ({ id: Number(r.id), title: r.title, description: r.description, fileCount: Number(r.file_count) })),
    });
  })
);

// POST /api/classroom/practice — la IA crea un ejercicio de aprendizaje personal sobre un tema
router.post(
  '/practice',
  validateBody(practiceSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topic = await db.get('SELECT * FROM topics WHERE id = $1 AND visible_to_students = 1', [Number(req.body.topicId)]);
    if (!topic) return res.status(404).json({ error: 'Tema no disponible.' });

    const recent = await db.get(
      `SELECT COUNT(*) AS cnt FROM assignments a JOIN assignment_students s ON s.assignment_id = a.id
       WHERE a.is_practice = 1 AND s.user_id = $1 AND a.published_at > NOW() - INTERVAL '1 hour'`,
      [req.user.id]
    );
    if (Number(recent?.cnt || 0) >= PRACTICE_PER_HOUR) {
      return res.status(429).json({ error: `Has llegado al límite de ${PRACTICE_PER_HOUR} prácticas por hora. Termina las que tienes y vuelve más tarde.` });
    }

    const files = await db.all('SELECT filename, text_content FROM topic_files WHERE topic_id = $1 ORDER BY id', [topic.id]);
    const previous = await db.all(
      `SELECT c.title FROM challenges c JOIN assignments a ON a.challenge_id = c.id
       JOIN assignment_students s ON s.assignment_id = a.id
       WHERE c.topic_id = $1 AND s.user_id = $2 ORDER BY c.id DESC LIMIT 10`,
      [topic.id, req.user.id]
    );

    let def;
    try {
      def = await generateAiExercise({
        topic,
        files,
        mode: 'learning',
        difficulty: req.body.difficulty,
        language: req.body.language,
        uiLanguage: req.body.uiLanguage || req.user.preferences?.language || 'es',
        avoidTitles: previous.map((p) => p.title),
      });
    } catch (err) {
      return res.status(err.status || 502).json({ error: err.message });
    }

    const challenge = await createCustomChallenge(db, { ...def, topicId: topic.id, isPractice: true, createdBy: req.user.id });
    const insert = await db.run(
      `INSERT INTO assignments (challenge_id, teacher_id, audience_type, is_practice) VALUES ($1, NULL, 'students', 1) RETURNING id`,
      [challenge.id]
    );
    await db.run('INSERT INTO assignment_students (assignment_id, user_id) VALUES ($1, $2)', [insert.lastInsertRowid, req.user.id]);
    res.status(201).json({ assignmentId: Number(insert.lastInsertRowid), challengeId: challenge.id, title: challenge.title });
  })
);

export default router;
