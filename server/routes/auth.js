import express from 'express';
import { z } from 'zod';
import { getDb, getGlobalPedagogyMode, formatUserRow, USER_COLUMNS } from '../db/database.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createSessionToken,
  hashPassword,
  isValidRoleCode,
  verifyPassword,
} from '../services/accounts.js';

const router = express.Router();

const AVATAR_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6', '#f97316'];

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'El usuario debe tener al menos 3 caracteres.')
  .max(32, 'El usuario puede tener como máximo 32 caracteres.')
  .regex(/^[a-zA-Z0-9_.-]+$/, 'El usuario solo puede contener letras, números, punto, guion y guion bajo.');

export const passwordSchema = z
  .string()
  .min(6, 'La contraseña debe tener al menos 6 caracteres.')
  .max(128, 'La contraseña es demasiado larga.');

const registerSchema = z.object({
  role: z.enum(['admin', 'teacher', 'student']),
  username: usernameSchema,
  name: z.string().trim().min(2, 'Escribe tu nombre completo.').max(120),
  password: passwordSchema,
  roleCode: z.string().optional().default(''),
  joinCode: z.string().trim().max(16).optional().default(''),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Escribe tu usuario.'),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});

async function sessionResponse(db, row, extra = {}) {
  const user = formatUserRow(row, await getGlobalPedagogyMode(db));
  return { token: createSessionToken(user), user, ...extra };
}

// GET /api/auth/classrooms — no expone clases ni códigos de invitación públicamente
router.get('/classrooms', (req, res) => {
  res.json({ classrooms: [] });
});

// POST /api/auth/register
router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { role, username, name, password, roleCode, joinCode } = req.body;

    if (!isValidRoleCode(role, roleCode)) {
      return res.status(403).json({
        error:
          role === 'admin'
            ? 'La contraseña de administrador no es correcta.'
            : 'La contraseña de profesor no es correcta.',
        field: 'roleCode',
      });
    }

    const db = getDb();
    const existing = await db.get('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
    if (existing) {
      return res.status(409).json({ error: 'Ese nombre de usuario ya existe.', field: 'username' });
    }

    let group = role === 'admin' ? 'Administración' : '';
    let matchedClassroom = null;
    if (role === 'student' && joinCode) {
      const cleanCode = joinCode.replace(/\s+/g, '').toUpperCase();
      if (cleanCode) {
        matchedClassroom = await db.get(
          'SELECT id, name, code FROM classrooms WHERE join_code = upper($1)',
          [cleanCode]
        );
        if (!matchedClassroom) {
          return res.status(404).json({
            error: 'No existe ninguna clase con ese código.',
            field: 'joinCode',
          });
        }
        group = matchedClassroom.code;
      }
    }

    const color = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    const insert = await db.run(
      `INSERT INTO users (username, email, name, role, class_group, is_simulated, avatar_color, password_hash)
       VALUES ($1, NULL, $2, $3, $4, 0, $5, $6)
       RETURNING ${USER_COLUMNS}`,
      [username, name, role, group, color, hashPassword(password)]
    );

    if (matchedClassroom) {
      await db.run(
        'INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [matchedClassroom.id, insert.rows[0].id]
      );
    }

    res.status(201).json(
      await sessionResponse(db, insert.rows[0], {
        joinedClassroom: matchedClassroom
          ? { id: Number(matchedClassroom.id), name: matchedClassroom.name }
          : null,
      })
    );
  })
);

// POST /api/auth/login
router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const db = getDb();
    const row = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE lower(username) = lower($1)`, [username]);

    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }

    res.json(await sessionResponse(db, row));
  })
);

export default router;
