import express from 'express';
import { z } from 'zod';
import { getDb, getGlobalPedagogyMode, formatUserRow, USER_COLUMNS } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashPassword, verifyPassword } from '../services/accounts.js';
import { isValidAvatarSignature, parseAvatarDataUrl } from '../services/avatars.js';
import { passwordSchema } from './auth.js';

/** Perfil del usuario: lo que no es clave (nombre, email, color, foto y contraseña). */
const router = express.Router();

const profileSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(120).optional(),
  email: z.union([z.string().trim().email('Email no válido.'), z.literal('')]).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Escribe tu contraseña actual.'),
  newPassword: passwordSchema,
});

async function currentUser(db, id) {
  const row = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
  return formatUserRow(row, await getGlobalPedagogyMode(db));
}

// PATCH /api/me/profile
router.patch(
  '/profile',
  requireAuth,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { name, email, avatarColor } = req.body;
    if (email) {
      const taken = await db.get('SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2', [email, req.user.id]);
      if (taken) return res.status(409).json({ error: 'Ese email ya está en uso.', field: 'email' });
    }
    await db.run(
      `UPDATE users SET name = COALESCE($1, name), email = CASE WHEN $2::text IS NULL THEN email WHEN $2 = '' THEN NULL ELSE lower($2) END,
              avatar_color = COALESCE($3, avatar_color)
       WHERE id = $4`,
      [name ?? null, email ?? null, avatarColor ?? null, req.user.id]
    );
    res.json({ user: await currentUser(db, req.user.id) });
  })
);

// PUT /api/me/avatar — foto ya recortada y comprimida en el navegador
router.put(
  '/avatar',
  requireAuth,
  validateBody(z.object({ dataUrl: z.string().min(30).max(450_000) })),
  asyncHandler(async (req, res) => {
    let parsed;
    try {
      parsed = parseAvatarDataUrl(req.body.dataUrl);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    const db = getDb();
    await db.run('UPDATE users SET avatar_data = $1, avatar_version = avatar_version + 1 WHERE id = $2', [
      `data:${parsed.mime};base64,${parsed.buffer.toString('base64')}`,
      req.user.id,
    ]);
    res.json({ user: await currentUser(db, req.user.id) });
  })
);

// DELETE /api/me/avatar
router.delete(
  '/avatar',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    await db.run('UPDATE users SET avatar_data = NULL, avatar_version = 0 WHERE id = $1', [req.user.id]);
    res.json({ user: await currentUser(db, req.user.id) });
  })
);

// POST /api/me/password
router.post(
  '/password',
  requireAuth,
  validateBody(passwordChangeSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = await db.get('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!verifyPassword(req.body.currentPassword, row?.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.', field: 'currentPassword' });
    }
    await db.run('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(req.body.newPassword), req.user.id]);
    res.json({ ok: true });
  })
);

export default router;

/** GET /api/avatars/:id?v=&s= — sirve la foto si la firma es válida. */
export const avatarsRouter = express.Router();
avatarsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const v = Number(req.query.v);
    if (!id || !v || !isValidAvatarSignature(id, v, String(req.query.s || ''))) return res.status(404).end();
    const row = await getDb().get('SELECT avatar_data, avatar_version FROM users WHERE id = $1', [id]);
    if (!row?.avatar_data || Number(row.avatar_version) !== v) return res.status(404).end();
    const m = row.avatar_data.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return res.status(404).end();
    res.set('Content-Type', m[1]);
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(Buffer.from(m[2], 'base64'));
  })
);
