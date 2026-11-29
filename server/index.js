import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import {
  initDatabase,
  closeDatabase,
  getDb,
  getGlobalPedagogyMode,
  getDbEngine,
  assertProductionSafety,
} from './db/database.js';
import { requireAuth, getAuthMode } from './middleware/auth.js';
import { getAiMode } from './services/ai-coach.js';
import { initWebsocket } from './websocket.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { validateBody } from './middleware/validate.js';
import { uiLanguageSchema } from './services/uiLanguages.js';
import { logger, requestContextMiddleware } from './utils/logger.js';

import challengesRouter from './routes/challenges.js';
import submissionsRouter from './routes/submissions.js';
import chatRouter from './routes/chat.js';
import dashboardRouter from './routes/dashboard.js';
import adminRouter from './routes/admin.js';
import authRouter from './routes/auth.js';
import classroomRouter from './routes/classroom.js';
import messagesRouter from './routes/messages.js';
import teacherRouter from './routes/teacher.js';
import topicsRouter from './routes/topics.js';
import profileRouter, { avatarsRouter, bannersRouter, publicProfileRouter } from './routes/profile.js';
import classroomsRouter from './routes/classrooms.js';
import gamesRouter from './routes/games.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cargar primero el .env raíz del proyecto y luego server/.env como complemento
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

export async function createApp(options = {}) {
  const { databaseUrl, rateLimitMaxChat, rateLimitMaxSubmissions, rateLimitMaxAiGeneration, rateLimitMaxGameScore } =
    options;

  assertProductionSafety();
  await initDatabase(databaseUrl);

  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const configuredClientUrl = (process.env.CLIENT_URL || '').trim();
  const corsOrigin = isProd
    ? configuredClientUrl || false
    : configuredClientUrl || ['http://localhost:5173', 'http://127.0.0.1:5173'];

  app.use(requestContextMiddleware);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    })
  );
  // Subida de apuntes (base64): límite mayor solo en /api/topics
  app.use('/api/topics', express.json({ limit: '15mb' }));
  // Generar con IA desde el editor del profesor también puede llevar apuntes en base64
  app.use('/api/teacher/exercises/ai', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '1mb' }));

  const keyGenerator = (req) => (req.user?.id ? `u:${req.user.id}` : req.ip);

  const chatLimiter = rateLimit({
    windowMs: 60_000,
    max: rateLimitMaxChat ?? (Number(process.env.RATE_LIMIT_CHAT_MAX) || 15),
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    validate: false,
    handler: (req, res) => {
      res.status(429).json({
        error: 'Demasiadas peticiones al tutor IA. Espera unos segundos.',
        requestId: req.id || null,
      });
    },
  });

  const submissionsLimiter = rateLimit({
    windowMs: 60_000,
    max: rateLimitMaxSubmissions ?? (Number(process.env.RATE_LIMIT_SUBMISSIONS_MAX) || 40),
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    validate: false,
    handler: (req, res) => {
      res.status(429).json({
        error: 'Demasiados envíos en poco tiempo. Espera unos segundos.',
        requestId: req.id || null,
      });
    },
  });

  // Generar ejercicios con IA cuesta tokens de OpenAI: límite por usuario para evitar abusos.
  const aiGenerationLimiter = rateLimit({
    windowMs: 60_000,
    max: rateLimitMaxAiGeneration ?? (Number(process.env.RATE_LIMIT_AI_GENERATION_MAX) || 10),
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    validate: false,
    handler: (req, res) => {
      res.status(429).json({
        error: 'Demasiados ejercicios generados en poco tiempo. Espera un minuto.',
        requestId: req.id || null,
      });
    },
  });

  // Puntuaciones del modo juego: el cliente las envía cada 20 s; esto frena abusos sin molestar.
  const gameScoreLimiter = rateLimit({
    windowMs: 60_000,
    max: rateLimitMaxGameScore ?? (Number(process.env.RATE_LIMIT_GAME_SCORE_MAX) || 20),
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    validate: false,
    handler: (req, res) => {
      res.status(429).json({ error: 'Demasiadas puntuaciones enviadas. Espera un minuto.', requestId: req.id || null });
    },
  });

  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: Number(process.env.RATE_LIMIT_AUTH_MAX) || 20,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    handler: (req, res) => {
      res.status(429).json({ error: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.' });
    },
  });

  // Salud del servidor (retrocompatible + liveness/readiness)
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      authMode: getAuthMode(),
      aiMode: getAiMode(),
      dbEngine: getDbEngine(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health/live', (req, res) => {
    res.status(200).json({ status: 'live' });
  });

  app.get('/api/health/ready', async (req, res) => {
    try {
      const db = getDb();
      await db.get('SELECT 1 AS ok');
      res.status(200).json({ status: 'ready', dbEngine: getDbEngine() });
    } catch (err) {
      logger.error('Readiness check failed', { requestId: req.id, error: err.message });
      res.status(503).json({ status: 'unavailable' });
    }
  });

  // Perfil autenticado actual + configuración activa
  app.get(
    '/api/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = getDb();
      const globalPedagogyMode = await getGlobalPedagogyMode(db);
      res.json({
        user: {
          ...req.user,
          effectivePedagogyMode: req.user.pedagogyMode || globalPedagogyMode,
        },
        globalPedagogyMode,
        authMode: getAuthMode(),
        aiMode: getAiMode(),
      });
    })
  );

  // Preferencias de interfaz del usuario (idioma, color principal, tono de fondo y daltonismo)
  const preferencesSchema = z.object({
    language: uiLanguageSchema.optional(),
    accent: z.string().trim().regex(/^[a-z]{2,20}$/).optional(),
    tone: z.string().trim().regex(/^[a-z]{2,20}$/).optional(),
    colorblind: z.enum(['none', 'deuteranopia', 'protanopia', 'tritanopia']).optional(),
  });
  app.patch(
    '/api/me/preferences',
    requireAuth,
    validateBody(preferencesSchema),
    asyncHandler(async (req, res) => {
      const db = getDb();
      const merged = { ...(req.user.preferences || {}), ...req.body };
      await db.run('UPDATE users SET preferences = $1 WHERE id = $2', [JSON.stringify(merged), req.user.id]);
      res.json({ preferences: merged });
    })
  );

  // Rate limiting en endpoints sensibles (tras requireAuth para clave por usuario)
  app.post('/api/chat', requireAuth, chatLimiter);
  app.post('/api/submissions', requireAuth, submissionsLimiter);
  app.post('/api/classroom/practice', requireAuth, aiGenerationLimiter);
  app.post('/api/topics/:id/generate', requireAuth, aiGenerationLimiter);
  app.post('/api/teacher/exercises/ai', requireAuth, aiGenerationLimiter);
  app.post('/api/teacher/class-plan', requireAuth, aiGenerationLimiter);
  app.post('/api/teacher/class-plan/create-drill', requireAuth, aiGenerationLimiter);
  app.post('/api/games/:gameId/score', requireAuth, gameScoreLimiter);

  // Rutas principales
  app.post('/api/auth/login', authLimiter);
  app.post('/api/auth/register', authLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/classroom', classroomRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/teacher', teacherRouter);
  app.use('/api/topics', topicsRouter);
  app.use('/api/me', profileRouter);
  app.use('/api/avatars', avatarsRouter);
  app.use('/api/banners', bannersRouter);
  app.use('/api/users', publicProfileRouter);
  app.use('/api/classrooms', classroomsRouter);
  app.use('/api/challenges', challengesRouter);
  app.use('/api', submissionsRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/games', gamesRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);

  // 404 para rutas /api inexistentes
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
      requestId: req.id || null,
    });
  });

  // Servir el frontend compilado (client/dist) desde la propia API en producción
  const clientDistDir = path.resolve(__dirname, '../client/dist');
  const clientIndexHtml = path.join(clientDistDir, 'index.html');
  const shouldServeStatic =
    process.env.SERVE_STATIC === 'true' || (isProd && fs.existsSync(clientIndexHtml));

  if (shouldServeStatic && fs.existsSync(clientIndexHtml)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(clientIndexHtml);
    });
  }

  // Manejo centralizado de errores
  app.use((err, req, res, _next) => {
    logger.error('Unhandled server error', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      error: err.message,
    });
    const status = err.status || err.statusCode || 500;
    // Los errores 4xx llevan mensajes pensados para el usuario. Los 5xx pueden contener detalles
    // internos (SQL, rutas, proveedores), así que en producción solo se registran en el log.
    const exposeMessage = status < 500 || !isProd;
    res.status(status).json({
      error: (exposeMessage && err.message) || 'Error interno del servidor.',
      requestId: req.id || null,
    });
  });

  const server = http.createServer(app);
  const io = initWebsocket(server);

  return { app, server, io };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 3001;
  const { server, io } = await createApp();
  server.listen(PORT, () => {
    logger.info('CodeMentor C API listening', {
      port: PORT,
      authMode: getAuthMode(),
      aiMode: getAiMode(),
      dbEngine: getDbEngine(),
    });
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Graceful shutdown initiated', { signal });
    try {
      await new Promise((resolve) => io.close(() => resolve()));
      await new Promise((resolve) => server.close(() => resolve()));
      await closeDatabase();
      logger.info('Graceful shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', { error: err.message });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
