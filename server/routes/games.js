import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireClassroom } from '../middleware/classroom.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { avatarUrlFor } from '../services/avatars.js';

const router = express.Router();

/** Juegos admitidos en el modo juego del alumno. */
const GAME_IDS = new Set(['sproutflow']);
const MAX_SCORE = 1e15;          // techo defensivo: la puntuación llega del navegador
const BOARD_LIMIT = 25;

// La puntuación llega del navegador: se valida el formato y se acota (no se confía en ella).
const scoreNumber = (max) => z.coerce.number().finite().min(0).max(max).transform(Math.floor);
export const gameScoreSchema = z.object({
  score: scoreNumber(MAX_SCORE).default(0),
  best: scoreNumber(MAX_SCORE).default(0),
  petals: scoreNumber(1e6).default(0),
  cycles: scoreNumber(1e6).default(0),
});

const cleanNumber = (value, max = MAX_SCORE) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), max);
};

router.use(requireAuth);

/**
 * POST /api/games/:gameId/score — el alumno envía su partida.
 * Guarda el dinero actual y sube el récord histórico si lo ha batido.
 */
router.post(
  '/:gameId/score',
  requireRole('student'),
  requireClassroom,
  validateBody(gameScoreSchema),
  asyncHandler(async (req, res) => {
    const gameId = String(req.params.gameId || '');
    if (!GAME_IDS.has(gameId)) {
      return res.status(404).json({ error: 'Juego desconocido.' });
    }

    const score = cleanNumber(req.body?.score);
    const petals = cleanNumber(req.body?.petals, 1e6);
    const cycles = cleanNumber(req.body?.cycles, 1e6);
    const best = Math.max(score, cleanNumber(req.body?.best));

    const db = getDb();
    await db.run(
      `INSERT INTO game_scores (user_id, classroom_id, game_id, score, best_score, petals, cycles, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (user_id, classroom_id, game_id) DO UPDATE SET
         score = EXCLUDED.score,
         best_score = GREATEST(game_scores.best_score, EXCLUDED.best_score),
         petals = GREATEST(game_scores.petals, EXCLUDED.petals),
         cycles = GREATEST(game_scores.cycles, EXCLUDED.cycles),
         updated_at = NOW()`,
      [req.user.id, req.classroom.id, gameId, score, best, petals, cycles]
    );

    res.json({ ok: true });
  })
);

/**
 * GET /api/games/:gameId/leaderboard — clasificación de la clase activa.
 * Ordena por récord histórico; devuelve también la fila del propio alumno.
 */
router.get(
  '/:gameId/leaderboard',
  requireClassroom,
  asyncHandler(async (req, res) => {
    const gameId = String(req.params.gameId || '');
    if (!GAME_IDS.has(gameId)) {
      return res.status(404).json({ error: 'Juego desconocido.' });
    }

    // Se puede ordenar por dinero (récord histórico) o por prestigio (pétalos)
    const order = req.query.order === 'petals' ? 'petals' : 'money';
    const orderSql =
      order === 'petals'
        ? 'g.petals DESC, g.cycles DESC, g.best_score DESC'
        : 'g.best_score DESC, g.petals DESC';

    const db = getDb();
    const rows = await db.all(
      `SELECT g.user_id, g.score, g.best_score, g.petals, g.cycles, g.updated_at,
              u.name, u.avatar_color, u.avatar_version
       FROM game_scores g
       JOIN users u ON u.id = g.user_id
       JOIN classroom_members m ON m.user_id = g.user_id AND m.classroom_id = g.classroom_id
       WHERE g.classroom_id = $1 AND g.game_id = $2 AND u.role = 'student'
       ORDER BY ${orderSql}, g.updated_at ASC
       LIMIT $3`,
      [req.classroom.id, gameId, BOARD_LIMIT]
    );

    const entries = rows.map((row, i) => ({
      rank: i + 1,
      userId: Number(row.user_id),
      name: row.name,
      avatarColor: row.avatar_color || null,
      avatarUrl: avatarUrlFor(row.user_id, row.avatar_version),
      score: Number(row.score),
      bestScore: Number(row.best_score),
      petals: Number(row.petals),
      cycles: Number(row.cycles),
      updatedAt: row.updated_at,
      isMe: Number(row.user_id) === Number(req.user.id),
    }));

    res.json({
      gameId,
      order,
      classroom: { id: Number(req.classroom.id), name: req.classroom.name },
      entries,
      me: entries.find((e) => e.isMe) || null,
    });
  })
);

export default router;
