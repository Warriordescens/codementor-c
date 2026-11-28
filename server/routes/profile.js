import express from 'express';
import { z } from 'zod';
import { getDb, getGlobalPedagogyMode, formatUserRow, USER_COLUMNS } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashPassword, verifyPassword } from '../services/accounts.js';
import {
  isValidAvatarSignature,
  isValidBannerSignature,
  MAX_BANNER_BYTES,
  parseAvatarDataUrl,
} from '../services/avatars.js';
import { listClassroomsFor } from '../repositories/classroomsRepo.js';
import { passwordSchema } from './auth.js';

/** Perfil del usuario: datos personales, banner, descripción, foto y contraseña. */
const router = express.Router();

export const BANNER_PRESETS = ['aurora', 'ocean', 'sunset', 'forest', 'midnight', 'ember', 'rose', 'mono', 'custom'];

const profileSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(120).optional(),
  email: z.union([z.string().trim().email('Email no válido.'), z.literal('')]).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  headline: z.string().trim().max(100).optional(),
  bio: z.string().trim().max(400).optional(),
  location: z.string().trim().max(80).optional(),
  favoriteLanguage: z.enum(['', 'c', 'java', 'python']).optional(),
  bannerPreset: z.enum(BANNER_PRESETS).optional(),
  bannerColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  interests: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
  links: z
    .object({
      github: z.string().trim().max(80).optional(),
      website: z.string().trim().max(200).optional(),
    })
    .optional(),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Escribe tu contraseña actual.'),
  newPassword: passwordSchema,
});

function sanitizeLinks(raw = {}) {
  const out = {};
  const gh = String(raw.github || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .slice(0, 39);
  if (gh) out.github = gh;

  const web = String(raw.website || '').trim();
  if (web) {
    const withProto = /^https?:\/\//i.test(web) ? web : `https://${web}`;
    try {
      const parsed = new URL(withProto);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        out.website = parsed.toString().slice(0, 200);
      }
    } catch {
      // URL inválida: se ignora
    }
  }
  return out;
}

function sanitizeInterests(list) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const clean = [];
  for (const item of list) {
    const val = String(item || '').trim().slice(0, 24);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(val);
    if (clean.length >= 8) break;
  }
  return clean;
}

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
    const {
      name,
      email,
      avatarColor,
      headline,
      bio,
      location,
      favoriteLanguage,
      bannerPreset,
      bannerColor,
      interests,
      links,
    } = req.body;

    if (email) {
      const taken = await db.get('SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2', [email, req.user.id]);
      if (taken) return res.status(409).json({ error: 'Ese email ya está en uso.', field: 'email' });
    }

    const cleanInterests = sanitizeInterests(interests);
    const cleanLinks = links !== undefined ? sanitizeLinks(links) : null;

    await db.run(
      `UPDATE users SET
         name = COALESCE($1, name),
         email = CASE WHEN $2::text IS NULL THEN email WHEN $2 = '' THEN NULL ELSE lower($2) END,
         avatar_color = COALESCE($3, avatar_color),
         headline = COALESCE($4, headline),
         bio = COALESCE($5, bio),
         location = COALESCE($6, location),
         favorite_language = COALESCE($7, favorite_language),
         banner_preset = COALESCE($8, banner_preset),
         banner_color = COALESCE($9, banner_color),
         interests_json = COALESCE($10, interests_json),
         profile_links_json = COALESCE($11, profile_links_json)
       WHERE id = $12`,
      [
        name ?? null,
        email ?? null,
        avatarColor ?? null,
        headline ?? null,
        bio ?? null,
        location ?? null,
        favoriteLanguage ?? null,
        bannerPreset ?? null,
        bannerColor ?? null,
        cleanInterests !== null ? JSON.stringify(cleanInterests) : null,
        cleanLinks !== null ? JSON.stringify(cleanLinks) : null,
        req.user.id,
      ]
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

// PUT /api/me/banner — imagen de banner personalizada recortada en el navegador
router.put(
  '/banner',
  requireAuth,
  validateBody(z.object({ dataUrl: z.string().min(30).max(700_000) })),
  asyncHandler(async (req, res) => {
    let parsed;
    try {
      parsed = parseAvatarDataUrl(req.body.dataUrl, MAX_BANNER_BYTES);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    const db = getDb();
    await db.run(
      "UPDATE users SET banner_data = $1, banner_version = banner_version + 1, banner_preset = 'custom' WHERE id = $2",
      [`data:${parsed.mime};base64,${parsed.buffer.toString('base64')}`, req.user.id]
    );
    res.json({ user: await currentUser(db, req.user.id) });
  })
);

// DELETE /api/me/banner
router.delete(
  '/banner',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    await db.run(
      "UPDATE users SET banner_data = NULL, banner_version = 0, banner_preset = CASE WHEN banner_preset = 'custom' THEN 'aurora' ELSE banner_preset END WHERE id = $1",
      [req.user.id]
    );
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

/** GET /api/banners/:id?v=&s= — sirve la imagen de banner si la firma es válida. */
export const bannersRouter = express.Router();
bannersRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const v = Number(req.query.v);
    if (!id || !v || !isValidBannerSignature(id, v, String(req.query.s || ''))) return res.status(404).end();
    const row = await getDb().get('SELECT banner_data, banner_version FROM users WHERE id = $1', [id]);
    if (!row?.banner_data || Number(row.banner_version) !== v) return res.status(404).end();
    const m = row.banner_data.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return res.status(404).end();
    res.set('Content-Type', m[1]);
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(Buffer.from(m[2], 'base64'));
  })
);

/** GET /api/users/:id/profile — perfil público configurado por otro usuario. */
export const publicProfileRouter = express.Router();
publicProfileRouter.get(
  '/:id/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Usuario no válido.' });
    }
    const db = getDb();
    const row = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [targetId]);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const formatted = formatUserRow(row, await getGlobalPedagogyMode(db));
    const isMe = Number(row.id) === req.user.id;
    const [classrooms, statsRow] = await Promise.all([
      listClassroomsFor(db, row),
      db.get(
        `SELECT
           (SELECT COUNT(*) FROM analytics WHERE user_id = $1 AND passed = 1) AS solved_challenges,
           (SELECT COUNT(*) FROM submissions WHERE user_id = $1) AS total_submissions`,
        [targetId]
      ),
    ]);

    res.json({
      profile: {
        id: formatted.id,
        username: formatted.username,
        name: formatted.name,
        role: formatted.role,
        avatarColor: formatted.avatarColor,
        avatarUrl: formatted.avatarUrl,
        headline: formatted.headline,
        bio: formatted.bio,
        location: formatted.location,
        favoriteLanguage: formatted.favoriteLanguage,
        bannerPreset: formatted.bannerPreset,
        bannerColor: formatted.bannerColor,
        bannerUrl: formatted.bannerUrl,
        interests: formatted.interests,
        links: formatted.links,
        createdAt: formatted.createdAt,
        isMe,
        classrooms: classrooms.map((c) => ({ id: c.id, code: c.code, name: c.name })),
        stats: {
          solvedChallenges: Number(statsRow?.solved_challenges || 0),
          totalSubmissions: Number(statsRow?.total_submissions || 0),
        },
      },
    });
  })
);
