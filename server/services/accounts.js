import crypto from 'node:crypto';

/**
 * Cuentas propias de CodeMentor C:
 *  - Contraseñas cifradas con scrypt (sal aleatoria por usuario).
 *  - Sesiones con token firmado HMAC-SHA256 (sin dependencias externas).
 *  - Códigos extra para registrar cuentas de admin y profesor.
 */

// Se leen en cada uso (no al importar) para respetar el .env cargado después
function getRoleSignupCode(role) {
  if (role === 'admin') return (process.env.ADMIN_SIGNUP_CODE || '').trim() || 'geishack123';
  if (role === 'teacher') return (process.env.TEACHER_SIGNUP_CODE || '').trim() || 'geiscode123';
  return null;
}

export const DEMO_PASSWORD = 'demo1234';
export const DEMO_ACCOUNTS = ['admin', 'profe', 'alumno1', 'alumno2'];

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días
const DEV_FALLBACK_SECRET = 'codementor-c-dev-only-secret-change-me';

function getSessionSecret() {
  const secret = (process.env.SESSION_SECRET || '').trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET es obligatorio en producción.');
  }
  return DEV_FALLBACK_SECRET;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function signValue(data) {
  return sign(String(data)).slice(0, 22);
}

function sign(data) {
  return crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
}

export function createSessionToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ uid: Number(user.id), iat: now, exp: now + SESSION_TTL_SECONDS }));
  return `${payload}.${sign(payload)}`;
}

/** Devuelve el id de usuario si el token es válido y no ha caducado; si no, null. */
export function verifySessionToken(rawToken) {
  const token = String(rawToken || '').replace(/^Bearer\s+/i, '').trim();
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.uid || !data?.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return Number(data.uid);
  } catch {
    return null;
  }
}

/** Comprueba el código extra exigido para crear cuentas de admin o profesor. */
export function isValidRoleCode(role, code) {
  const required = getRoleSignupCode(role);
  if (!required) return true; // alumno: sin código extra
  const a = Buffer.from(String(code || ''));
  const b = Buffer.from(required);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Asigna la contraseña de demo a las cuentas de demostración que aún no tengan contraseña. */
export async function ensureDemoPasswords(db) {
  const rows = await db.all(
    'SELECT id FROM users WHERE password_hash IS NULL AND username = ANY($1::text[])',
    [DEMO_ACCOUNTS]
  );
  for (const row of rows) {
    await db.run('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(DEMO_PASSWORD), row.id]);
  }
}
