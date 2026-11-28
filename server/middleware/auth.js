import { getDb, getGlobalPedagogyMode, formatUserRow, USER_COLUMNS } from '../db/database.js';
import { verifySessionToken } from '../services/accounts.js';

export function getAuthMode() {
  return 'password';
}

async function loadUserFromToken(rawToken) {
  const userId = verifySessionToken(rawToken);
  if (!userId) return null;
  const db = getDb();
  const row = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [userId]);
  if (!row) return null;
  return formatUserRow(row, await getGlobalPedagogyMode(db));
}

export async function authenticateSocketToken(token) {
  try {
    return await loadUserFromToken(token);
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  return Promise.resolve(loadUserFromToken(req.headers.authorization || ''))
    .then((user) => {
      if (!user) {
        return res.status(401).json({ error: 'Sesión no válida o caducada. Inicia sesión de nuevo.' });
      }
      req.user = user;
      return next();
    })
    .catch(next);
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
