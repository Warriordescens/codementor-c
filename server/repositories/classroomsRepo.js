import crypto from 'node:crypto';
import { avatarUrlFor } from '../services/avatars.js';

/** Código de clase legible (sin 0/O ni 1/I para evitar confusiones). */
export function generateJoinCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('');
}

export async function uniqueJoinCode(db) {
  for (let i = 0; i < 10; i++) {
    const code = generateJoinCode();
    const taken = await db.get('SELECT 1 FROM classrooms WHERE join_code = $1', [code]);
    if (!taken) return code;
  }
  throw new Error('No se pudo generar un código de clase único.');
}

export function formatClassroom(row, { includeCode = false } = {}) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    teacherId: row.teacher_id ? Number(row.teacher_id) : null,
    teacherName: row.teacher_name || null,
    teacherAvatarUrl: row.teacher_id ? avatarUrlFor(row.teacher_id, row.teacher_avatar_version) : null,
    studentCount: Number(row.student_count || 0),
    joinCode: includeCode ? row.join_code : undefined,
    createdAt: row.created_at,
  };
}

const CLASS_SELECT = `
  SELECT c.*, t.name AS teacher_name, t.avatar_version AS teacher_avatar_version,
         (SELECT COUNT(*) FROM classroom_members m JOIN users s ON s.id = m.user_id
           WHERE m.classroom_id = c.id AND s.role = 'student') AS student_count
  FROM classrooms c LEFT JOIN users t ON t.id = c.teacher_id`;

/** Clases visibles para el usuario: las suyas (alumno), las que imparte (profesor) o todas (admin). */
export async function listClassroomsFor(db, user) {
  if (user.role === 'student') {
    const rows = await db.all(
      `${CLASS_SELECT} JOIN classroom_members me ON me.classroom_id = c.id AND me.user_id = $1 ORDER BY c.id ASC`,
      [user.id]
    );
    return rows.map((r) => formatClassroom(r));
  }
  const rows =
    user.role === 'admin'
      ? await db.all(`${CLASS_SELECT} ORDER BY c.id ASC`)
      : await db.all(`${CLASS_SELECT} WHERE c.teacher_id = $1 ORDER BY c.id ASC`, [user.id]);
  return rows.map((r) => formatClassroom(r, { includeCode: true }));
}

export async function findClassroom(db, id) {
  return db.get(`${CLASS_SELECT} WHERE c.id = $1`, [Number(id)]);
}

/** ¿Puede el usuario entrar en esta clase? Admin: siempre; profesor: si es suya; alumno: si es miembro. */
export async function canAccessClassroom(db, user, classroom) {
  if (!classroom) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return Number(classroom.teacher_id) === user.id;
  const member = await db.get('SELECT 1 FROM classroom_members WHERE classroom_id = $1 AND user_id = $2', [
    classroom.id,
    user.id,
  ]);
  return Boolean(member);
}

export async function listMembers(db, classroomId) {
  const rows = await db.all(
    `SELECT u.id, u.username, u.name, u.avatar_color, u.avatar_version, u.is_simulated, m.joined_at
     FROM classroom_members m JOIN users u ON u.id = m.user_id
     WHERE m.classroom_id = $1 AND u.role = 'student'
     ORDER BY u.is_simulated ASC, u.name ASC`,
    [Number(classroomId)]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    username: r.username,
    name: r.name,
    avatarColor: r.avatar_color,
    avatarUrl: avatarUrlFor(r.id, r.avatar_version),
    isSimulated: Boolean(r.is_simulated),
    joinedAt: r.joined_at,
  }));
}

/** ¿Comparten alguna clase un alumno y un profesor? (para permitir mensajes) */
export async function shareClassroom(db, studentId, teacherId) {
  const row = await db.get(
    `SELECT 1 FROM classrooms c JOIN classroom_members m ON m.classroom_id = c.id
     WHERE c.teacher_id = $1 AND m.user_id = $2 LIMIT 1`,
    [Number(teacherId), Number(studentId)]
  );
  return Boolean(row);
}
