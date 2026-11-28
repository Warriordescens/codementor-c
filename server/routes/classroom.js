import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { findVisibleAssignment, listActivitiesForStudent } from '../repositories/classroomRepo.js';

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

export default router;
