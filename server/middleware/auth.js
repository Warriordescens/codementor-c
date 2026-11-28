import { auth as jwtAuth } from 'express-oauth2-jwt-bearer';
import { getDb, getGlobalPedagogyMode, formatUserRow } from '../db/database.js';

const KNOWN_EMAIL_ROLES = {
  'admin@codementor.local': 'admin',
  'profe@codementor.local': 'teacher',
  'alumno1@codementor.local': 'student',
  'alumno2@codementor.local': 'student',
};

const VALID_ROLES = new Set(['admin', 'teacher', 'student']);
const AVATAR_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6'];

let cachedJwtCheck = null;
let cachedJwtSignature = null;

export function getAuthMode() {
  const domain = (process.env.AUTH0_DOMAIN || '').trim();
  const audience = (process.env.AUTH0_AUDIENCE || '').trim();
  return domain && audience ? 'auth0' : 'demo';
}

export function assertProductionSafety() {
  if (process.env.NODE_ENV !== 'production') return;

  if (!(process.env.DATABASE_URL || '').trim()) {
    throw new Error(
      'Fail-closed startup error: DATABASE_URL es obligatorio cuando NODE_ENV=production.'
    );
  }

  const hasAuth0 = getAuthMode() === 'auth0';
  const allowDemo = process.env.ALLOW_DEMO_AUTH === 'true';
  if (!hasAuth0 && !allowDemo) {
    throw new Error(
      'Fail-closed startup error: Auth0 (AUTH0_DOMAIN y AUTH0_AUDIENCE) es obligatorio en producción salvo que ALLOW_DEMO_AUTH=true.'
    );
  }
}

function getAuth0RoleClaim() {
  return (process.env.AUTH0_ROLE_CLAIM || 'https://codementor.local/role').trim();
}

function getJwtMiddleware() {
  const domain = (process.env.AUTH0_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const audience = (process.env.AUTH0_AUDIENCE || '').trim();
  const sig = `${domain}|${audience}`;
  if (!cachedJwtCheck || cachedJwtSignature !== sig) {
    cachedJwtSignature = sig;
    cachedJwtCheck = jwtAuth({
      audience,
      issuerBaseURL: `https://${domain}`,
      tokenSigningAlg: 'RS256',
    });
  }
  return cachedJwtCheck;
}

function normalizeRoleValue(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    const normalized = raw.map((r) => String(r).toLowerCase().trim());
    if (normalized.includes('admin')) return 'admin';
    if (normalized.includes('teacher') || normalized.includes('profe')) return 'teacher';
    if (normalized.includes('student') || normalized.includes('alumno')) return 'student';
    return null;
  }
  const str = String(raw).toLowerCase().trim();
  if (str === 'profe' || str === 'profesor') return 'teacher';
  if (str === 'alumno' || str === 'estudiante') return 'student';
  return VALID_ROLES.has(str) ? str : null;
}

export function extractRoleFromPayload(payload = {}) {
  const roleClaim = getAuth0RoleClaim();
  const candidates = [
    payload[roleClaim],
    payload['https://codementor.local/role'],
    payload['https://codementor.local/roles'],
    payload.app_metadata?.role,
    payload.app_metadata?.roles,
    payload.role,
    payload.roles,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeRoleValue(candidate);
    if (normalized) return normalized;
  }

  const email = (
    payload.email ||
    payload['https://codementor.local/email'] ||
    ''
  )
    .toLowerCase()
    .trim();

  if (email && KNOWN_EMAIL_ROLES[email]) {
    return KNOWN_EMAIL_ROLES[email];
  }

  return 'student';
}

async function upsertAuth0User(payload) {
  const db = getDb();
  const sub = String(payload.sub || '').trim();
  if (!sub) {
    throw new Error('Token Auth0 sin claim sub');
  }

  const email = (
    payload.email ||
    payload['https://codementor.local/email'] ||
    `${sub.replace(/[^a-zA-Z0-9]/g, '_')}@auth0.codementor.local`
  )
    .toLowerCase()
    .trim();

  const role = extractRoleFromPayload(payload);
  const name =
    payload.name ||
    payload['https://codementor.local/name'] ||
    payload.nickname ||
    email.split('@')[0];

  let existing = await db.get('SELECT * FROM users WHERE auth0_id = $1', [sub]);

  if (!existing && email) {
    existing = await db.get('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    if (existing) {
      await db.run('UPDATE users SET auth0_id = $1, role = $2, name = $3 WHERE id = $4', [
        sub,
        role,
        existing.name || name,
        existing.id,
      ]);
      existing = await db.get('SELECT * FROM users WHERE id = $1', [existing.id]);
    }
  }

  if (!existing) {
    const baseUsername = (payload.nickname || email.split('@')[0] || 'user')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 24);
    let username = baseUsername || `user_${Date.now()}`;
    const conflict = await db.get('SELECT id FROM users WHERE username = $1', [username]);
    if (conflict) {
      username = `${baseUsername}_${Math.floor(Math.random() * 9000 + 1000)}`;
    }
    const color = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    const res = await db.run(
      `INSERT INTO users (username, auth0_id, email, name, role, class_group, is_simulated, avatar_color)
       VALUES ($1, $2, $3, $4, $5, '1º DAW', 0, $6)
       RETURNING id`,
      [username, sub, email, name, role, color]
    );
    existing = await db.get('SELECT * FROM users WHERE id = $1', [res.lastInsertRowid]);
  } else if (existing.role !== role) {
    await db.run('UPDATE users SET role = $1 WHERE id = $2', [role, existing.id]);
    existing = await db.get('SELECT * FROM users WHERE id = $1', [existing.id]);
  }

  return formatUserRow(existing, await getGlobalPedagogyMode(db));
}

async function resolveDemoUser(rawIdentifier) {
  if (!rawIdentifier) return null;
  let cleaned = String(rawIdentifier).trim();
  cleaned = cleaned.replace(/^Bearer\s+/i, '').trim();
  if (/^demo:/i.test(cleaned)) {
    cleaned = cleaned.slice(5).trim();
  }
  if (!cleaned) return null;

  const db = getDb();
  const row = await db.get(
    'SELECT * FROM users WHERE lower(username) = lower($1) OR lower(email) = lower($2)',
    [cleaned, cleaned]
  );

  if (!row) return null;
  return formatUserRow(row, await getGlobalPedagogyMode(db));
}

function verifyAuth0BearerToken(rawToken) {
  const token = String(rawToken || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const jwtCheck = getJwtMiddleware();
    const fakeReq = {
      headers: { authorization: `Bearer ${token}` },
      is: () => false,
    };
    const fakeRes = {};
    jwtCheck(fakeReq, fakeRes, (err) => {
      if (err) return reject(err);
      resolve(fakeReq.auth?.payload || null);
    });
  });
}

export async function authenticateSocketToken(token) {
  if (!token) return null;
  if (getAuthMode() === 'demo') {
    return resolveDemoUser(token);
  }

  try {
    const payload = await verifyAuth0BearerToken(token);
    if (!payload) return null;
    return upsertAuth0User(payload);
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const mode = getAuthMode();

  if (mode === 'demo') {
    const authHeader = req.headers.authorization || '';
    const demoHeader = req.headers['x-demo-user'] || '';
    const identifier = demoHeader || authHeader;

    return Promise.resolve(resolveDemoUser(identifier))
      .then((user) => {
        if (!user) {
          return res.status(401).json({
            error: 'No autenticado en Modo Demo. Envía "Authorization: Bearer demo:<usuario>" o "x-demo-user".',
            authMode: 'demo',
          });
        }
        req.user = user;
        return next();
      })
      .catch(next);
  }

  const jwtCheck = getJwtMiddleware();
  return jwtCheck(req, res, (err) => {
    if (err) {
      return res.status(err.status || 401).json({
        error: 'Token Auth0 inválido o expirado.',
        details: err.message,
        authMode: 'auth0',
      });
    }

    const payload = req.auth?.payload;
    if (!payload) {
      return res.status(401).json({ error: 'Token Auth0 sin carga útil válida.', authMode: 'auth0' });
    }

    return Promise.resolve(upsertAuth0User(payload))
      .then((user) => {
        req.user = user;
        return next();
      })
      .catch((upsertErr) =>
        res.status(500).json({
          error: 'Error al sincronizar el perfil Auth0 en la base de datos.',
          details: upsertErr.message,
        })
      );
  });
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Autenticación requerida.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Acceso denegado: se requiere rol ${allowedRoles.join(' o ')}.`,
        currentRole: req.user.role,
      });
    }
    return next();
  };
}
