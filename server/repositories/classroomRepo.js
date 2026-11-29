/**
 * Consultas del aula: tareas visibles por alumno, estado de entrega y notas.
 */

/** Nota automática 0-10 a partir del rendimiento en el reto. */
export function computeAutoGrade({ passed, attempts, bestScore }) {
  const tries = Number(attempts || 0);
  if (passed) return Math.max(5, 10 - 0.5 * Math.max(0, tries - 1));
  if (tries > 0) return Math.round(((Number(bestScore || 0) / 100) * 4.5) * 2) / 2;
  return null;
}

// $1 = alumno, $2 = clase activa
const VISIBLE_TO_STUDENT = `
  (a.classroom_id = $2
   AND (a.audience_type IN ('all', 'class')
        OR (a.audience_type = 'students' AND EXISTS (
              SELECT 1 FROM assignment_students s WHERE s.assignment_id = a.id AND s.user_id = $1))))
`;

/** Tareas visibles para un alumno en una clase, con su progreso y la nota (si está publicada). */
export async function listActivitiesForStudent(db, user, classroomId) {
  const rows = await db.all(
    `SELECT a.id AS assignment_id, a.due_at, a.published_at, a.grades_published, a.is_practice,
            c.id AS challenge_id, c.title, c.subtitle, c.concept, c.difficulty, c.mode, c.description, c.language,
            t.name AS teacher_name,
            COALESCE(an.attempts, 0) AS attempts, COALESCE(an.passed, 0) AS passed,
            (SELECT MAX(sb.score) FROM submissions sb WHERE sb.user_id = $1 AND sb.challenge_id = c.id) AS best_score,
            g.score AS manual_score, g.feedback
     FROM assignments a
     JOIN challenges c ON c.id = a.challenge_id
     LEFT JOIN users t ON t.id = a.teacher_id
     LEFT JOIN analytics an ON an.user_id = $1 AND an.challenge_id = c.id
     LEFT JOIN grades g ON g.assignment_id = a.id AND g.user_id = $1
     WHERE ${VISIBLE_TO_STUDENT}
     ORDER BY a.published_at DESC, a.id DESC`,
    [user.id, Number(classroomId)]
  );

  return rows.map((r) => {
    const passed = Boolean(r.passed);
    const attempts = Number(r.attempts);
    const autoScore = computeAutoGrade({ passed, attempts, bestScore: r.best_score });
    const score = r.manual_score !== null && r.manual_score !== undefined ? Number(r.manual_score) : autoScore;
    const gradesPublished = Boolean(r.grades_published);
    return {
      assignmentId: Number(r.assignment_id),
      challengeId: Number(r.challenge_id),
      title: r.title,
      subtitle: r.subtitle,
      concept: r.concept,
      difficulty: r.difficulty,
      mode: r.mode || 'correction',
      language: r.language || 'c',
      description: r.description,
      teacherName: r.is_practice ? 'Práctica con IA' : r.teacher_name || 'Profesor',
      isPractice: Boolean(r.is_practice),
      dueAt: r.due_at,
      publishedAt: r.published_at,
      attempts,
      status: passed ? 'done' : attempts > 0 ? 'in_progress' : 'pending',
      gradesPublished,
      grade: gradesPublished ? score : null,
      feedback: gradesPublished ? r.feedback || null : null,
    };
  });
}

export async function findVisibleAssignment(db, user, classroomId, assignmentId) {
  return db.get(
    `SELECT a.* FROM assignments a WHERE a.id = $3 AND ${VISIBLE_TO_STUDENT}`,
    [user.id, Number(classroomId), Number(assignmentId)]
  );
}

/** Alumnos destinatarios de una tarea: toda su clase o una selección de alumnos. */
export async function listAssignmentStudents(db, assignment) {
  if (assignment.audience_type === 'all' || assignment.audience_type === 'class') {
    return db.all(
      `SELECT u.id, u.username, u.name, u.avatar_color, u.avatar_version, u.is_simulated
       FROM classroom_members m JOIN users u ON u.id = m.user_id
       WHERE m.classroom_id = $1 AND u.role = 'student'
       ORDER BY u.is_simulated ASC, u.name ASC`,
      [assignment.classroom_id]
    );
  }
  return db.all(
    `SELECT u.id, u.username, u.name, u.avatar_color, u.avatar_version, u.is_simulated
     FROM users u JOIN assignment_students s ON s.user_id = u.id
     WHERE s.assignment_id = $1 ORDER BY u.is_simulated ASC, u.name ASC`,
    [assignment.id]
  );
}

/**
 * ¿Puede este usuario abrir el reto? Profesores y admins sí. Un alumno solo si el reto le llega
 * como tarea visible (toda la clase o él en concreto) en alguna de las clases de las que es miembro.
 * Así no puede leer borradores sin publicar, prácticas privadas de otros ni retos de otras clases.
 */
export async function canStudentAccessChallenge(db, user, challengeId) {
  if (!user) return false;
  if (user.role === 'teacher' || user.role === 'admin') return true;
  const id = Number(challengeId);
  if (!Number.isInteger(id) || id <= 0) return false;
  const row = await db.get(
    `SELECT 1 AS ok
     FROM assignments a
     JOIN classroom_members m ON m.classroom_id = a.classroom_id AND m.user_id = $1
     WHERE a.challenge_id = $2
       AND (a.audience_type IN ('all', 'class')
            OR (a.audience_type = 'students' AND EXISTS (
                  SELECT 1 FROM assignment_students s WHERE s.assignment_id = a.id AND s.user_id = $1)))
     LIMIT 1`,
    [user.id, id]
  );
  return Boolean(row);
}

/** IDs de los retos que un alumno puede abrir (misma regla que canStudentAccessChallenge). */
export async function listAccessibleChallengeIds(db, user) {
  const rows = await db.all(
    `SELECT DISTINCT a.challenge_id
     FROM assignments a
     JOIN classroom_members m ON m.classroom_id = a.classroom_id AND m.user_id = $1
     WHERE a.audience_type IN ('all', 'class')
        OR (a.audience_type = 'students' AND EXISTS (
              SELECT 1 FROM assignment_students s WHERE s.assignment_id = a.id AND s.user_id = $1))`,
    [user.id]
  );
  return new Set(rows.map((row) => Number(row.challenge_id)));
}
