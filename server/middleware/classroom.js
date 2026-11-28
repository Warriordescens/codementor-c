import { getDb } from '../db/database.js';
import { canAccessClassroom, findClassroom } from '../repositories/classroomsRepo.js';

/**
 * Clase activa de la petición: cabecera "X-Classroom-Id" (o ?classroomId=).
 * Comprueba que el usuario tiene acceso y deja la clase en req.classroom.
 */
export function requireClassroom(req, res, next) {
  const raw = req.headers['x-classroom-id'] || req.query.classroomId;
  if (!raw || !/^\d+$/.test(String(raw))) {
    return res.status(400).json({ error: 'Elige primero una clase.', code: 'CLASSROOM_REQUIRED' });
  }
  const db = getDb();
  return findClassroom(db, raw)
    .then(async (classroom) => {
      if (!classroom || !(await canAccessClassroom(db, req.user, classroom))) {
        return res.status(403).json({ error: 'No tienes acceso a esta clase.', code: 'CLASSROOM_FORBIDDEN' });
      }
      req.classroom = classroom;
      return next();
    })
    .catch(next);
}
