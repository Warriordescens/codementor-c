import { USER_COLUMNS } from '../db/database.js';

export async function findById(db, id) {
  return db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [Number(id)]);
}

export async function listAll(db) {
  return db.all(
    `SELECT ${USER_COLUMNS} FROM users
     ORDER BY
       CASE role WHEN 'admin' THEN 0 WHEN 'teacher' THEN 1 ELSE 2 END,
       is_simulated ASC,
       id ASC`
  );
}

export async function listStudents(db) {
  return db.all(
    `SELECT ${USER_COLUMNS} FROM users WHERE role = 'student' ORDER BY is_simulated ASC, id ASC`
  );
}
