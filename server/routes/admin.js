import express from 'express';
import {
  getDb,
  getDbEngine,
  getGlobalPedagogyMode,
  formatUserRow,
  resetDemoData,
} from '../db/database.js';
import { requireAuth, requireRole, getAuthMode } from '../middleware/auth.js';
import { validateBody, createUserSchema, updateUserSchema } from '../middleware/validate.js';
import { getAiMode } from '../services/ai-coach.js';
import { emitPedagogy } from '../websocket.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listAll as listAllUsers, findById as findUserById } from '../repositories/usersRepo.js';

const router = express.Router();
const VALID_ROLES = new Set(['admin', 'teacher', 'student']);
const VALID_PEDAGOGY = new Set(['analogies', 'socratic', 'c_memory']);
const AVATAR_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6'];

router.use(requireAuth, requireRole('admin'));

// GET /api/admin/users
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const globalPedagogyMode = await getGlobalPedagogyMode(db);
    const rows = await listAllUsers(db);

    const users = rows.map((r) => formatUserRow(r, globalPedagogyMode));
    const stats = {
      total: users.length,
      admins: users.filter((u) => u.role === 'admin').length,
      teachers: users.filter((u) => u.role === 'teacher').length,
      students: users.filter((u) => u.role === 'student').length,
      simulated: users.filter((u) => u.isSimulated).length,
      real: users.filter((u) => !u.isSimulated).length,
    };

    const authMode = getAuthMode();
    const aiMode = getAiMode();

    res.json({
      users,
      stats,
      system: {
        authMode,
        aiMode,
        dbEngine: getDbEngine(),
        postgresConfigured: true,
        globalPedagogyMode,
        auth0Configured: authMode === 'auth0',
        openaiConfigured: aiMode === 'openai',
        auth0DomainConfigured: Boolean((process.env.AUTH0_DOMAIN || '').trim()),
        auth0AudienceConfigured: Boolean((process.env.AUTH0_AUDIENCE || '').trim()),
        nodeVersion: process.version,
      },
    });
  })
);

// POST /api/admin/users
router.post(
  '/users',
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const {
      username,
      email,
      name,
      role = 'student',
      classGroup = '1º DAW',
      pedagogyMode = null,
    } = req.body || {};

    const cleanUsername = String(username || '').trim().toLowerCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();

    if (!cleanUsername || !cleanEmail || !cleanName) {
      return res.status(400).json({ error: 'username, email y name son obligatorios.' });
    }
    if (!VALID_ROLES.has(role)) {
      return res.status(400).json({ error: 'Rol inválido. Usa admin, teacher o student.' });
    }
    if (pedagogyMode !== null && pedagogyMode !== '' && !VALID_PEDAGOGY.has(pedagogyMode)) {
      return res.status(400).json({ error: 'pedagogyMode inválido.' });
    }

    const db = getDb();
    const conflict = await db.get(
      'SELECT id FROM users WHERE lower(username) = $1 OR lower(email) = $2',
      [cleanUsername, cleanEmail]
    );
    if (conflict) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese username o email.' });
    }

    const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    const insert = await db.run(
      `INSERT INTO users (username, auth0_id, email, name, role, class_group, pedagogy_mode, is_simulated, avatar_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8)
       RETURNING id`,
      [
        cleanUsername,
        `demo|${cleanUsername}`,
        cleanEmail,
        cleanName,
        role,
        String(classGroup || '1º DAW').trim(),
        pedagogyMode || null,
        avatarColor,
      ]
    );

    const created = await db.get('SELECT * FROM users WHERE id = $1', [insert.lastInsertRowid]);

    res.status(201).json({
      user: formatUserRow(created, await getGlobalPedagogyMode(db)),
    });
  })
);

// PATCH /api/admin/users/:id
router.patch(
  '/users/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = await findUserById(db, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const { name, role, classGroup, pedagogyMode, email } = req.body || {};

    if (role !== undefined && !VALID_ROLES.has(role)) {
      return res.status(400).json({ error: 'Rol inválido. Usa admin, teacher o student.' });
    }
    if (
      pedagogyMode !== undefined &&
      pedagogyMode !== null &&
      pedagogyMode !== '' &&
      !VALID_PEDAGOGY.has(pedagogyMode)
    ) {
      return res.status(400).json({ error: 'pedagogyMode inválido.' });
    }

    if (existing.role === 'admin' && role && role !== 'admin') {
      const adminRow = await db.get("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'");
      const adminCount = Number(adminRow?.cnt || 0);
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'No puedes quitar el rol admin al único administrador.' });
      }
    }

    const nextName = name !== undefined ? String(name).trim() || existing.name : existing.name;
    const nextRole = role !== undefined ? role : existing.role;
    const nextGroup =
      classGroup !== undefined ? String(classGroup).trim() || existing.class_group : existing.class_group;
    const nextPedagogy =
      pedagogyMode !== undefined ? pedagogyMode || null : existing.pedagogy_mode;
    const nextEmail =
      email !== undefined ? String(email).trim().toLowerCase() || existing.email : existing.email;

    try {
      await db.run(
        `UPDATE users
         SET name = $1, role = $2, class_group = $3, pedagogy_mode = $4, email = $5
         WHERE id = $6`,
        [nextName, nextRole, nextGroup, nextPedagogy, nextEmail, targetId]
      );
    } catch (err) {
      return res.status(409).json({
        error: 'Conflicto al actualizar usuario (email duplicado).',
        details: err.message,
      });
    }

    const updated = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
    res.json({
      user: formatUserRow(updated, await getGlobalPedagogyMode(db)),
    });
  })
);

// DELETE /api/admin/users/:id
router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
    if (!existing) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta activa.' });
    }

    if (existing.role === 'admin') {
      const adminRow = await db.get("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'");
      const adminCount = Number(adminRow?.cnt || 0);
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'No se puede eliminar al último administrador.' });
      }
    }

    await db.run('DELETE FROM users WHERE id = $1', [targetId]);
    res.json({ ok: true, deletedId: targetId });
  })
);

// POST /api/admin/reset-demo
router.post(
  '/reset-demo',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = await resetDemoData(db);

    emitPedagogy({
      target: 'global',
      userId: null,
      pedagogyMode: 'socratic',
      globalPedagogyMode: 'socratic',
      updatedAt: result.timestamp,
    });

    res.json({
      ok: true,
      message: 'Datos de demo reiniciados correctamente.',
      timestamp: result.timestamp,
    });
  })
);

export default router;
