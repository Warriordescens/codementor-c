import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';

import {
  initDatabase,
  getDb,
  getGlobalPedagogyMode,
  getDbEngine,
} from './db/database.js';
import { requireAuth, getAuthMode } from './middleware/auth.js';
import { getAiMode } from './services/ai-coach.js';
import { initWebsocket } from './websocket.js';
import { asyncHandler } from './utils/asyncHandler.js';

import challengesRouter from './routes/challenges.js';
import submissionsRouter from './routes/submissions.js';
import chatRouter from './routes/chat.js';
import dashboardRouter from './routes/dashboard.js';
import adminRouter from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cargar primero el .env raíz del proyecto y luego server/.env como complemento
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

export async function createApp({ databaseUrl } = {}) {
  await initDatabase(databaseUrl);

  const app = express();
  const clientUrl = process.env.CLIENT_URL || true;

  app.use(
    cors({
      origin: clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Salud del servidor
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      authMode: getAuthMode(),
      aiMode: getAiMode(),
      dbEngine: getDbEngine(),
      timestamp: new Date().toISOString(),
    });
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

  // Rutas principales
  app.use('/api/challenges', challengesRouter);
  app.use('/api', submissionsRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);

  // 404 para rutas /api inexistentes
  app.use('/api', (req, res) => {
    res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
  });

  // Manejo centralizado de errores
  app.use((err, req, res, _next) => {
    console.error('[Server Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Error interno del servidor.',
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
  const { server } = await createApp();
  server.listen(PORT, () => {
    console.log(
      `[CodeMentor C API] Escuchando en http://localhost:${PORT} | Auth: ${getAuthMode()} | IA: ${getAiMode()} | DB: ${getDbEngine()}`
    );
  });
}
