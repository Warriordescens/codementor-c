import { DEMO_PASSWORD } from '../services/accounts.js';

const tokenCache = new Map();

export function clearTokenCache(baseUrl = null) {
  if (!baseUrl) {
    tokenCache.clear();
    return;
  }
  for (const key of tokenCache.keys()) {
    if (key.startsWith(`${baseUrl}|`)) tokenCache.delete(key);
  }
}

/** Inicia sesión con la contraseña de demo y cachea el token por servidor + usuario. */
export async function loginToken(baseUrl, username, password = DEMO_PASSWORD) {
  const key = `${baseUrl}|${username}`;
  if (tokenCache.has(key)) return tokenCache.get(key);
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Login de test fallido para ${username}: ${data.error}`);
  tokenCache.set(key, data.token);
  return data.token;
}

/** Obtiene el ID de una clase del usuario por nombre exacto o índice (0 por defecto). */
export async function getClassroomId(api, user, nameOrIndex = 0) {
  const res = await api('/api/classrooms/mine', { user });
  if (res.status !== 200) {
    throw new Error(`No se pudieron listar clases de ${user}: HTTP ${res.status}`);
  }
  const classrooms = res.data?.classrooms || [];
  if (typeof nameOrIndex === 'string') {
    const match = classrooms.find((c) => c.name === nameOrIndex);
    if (!match) {
      throw new Error(`Clase "${nameOrIndex}" no encontrada para ${user} (disponibles: ${classrooms.map((c) => c.name).join(', ')})`);
    }
    return match.id;
  }
  const item = classrooms[nameOrIndex];
  if (!item) {
    throw new Error(`Clase en índice ${nameOrIndex} no encontrada para ${user}`);
  }
  return item.id;
}

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test';

/** Evita que los tests borren por accidente la BD compartida de Supabase. */
export function assertSafeTestDatabaseUrl(url = TEST_DATABASE_URL) {
  const lower = String(url || '').toLowerCase();
  if (!lower || lower.includes('supabase.co') || lower.includes('supabase.com')) {
    throw new Error('SEGURIDAD: Abortando tests porque TEST_DATABASE_URL apunta a Supabase.');
  }
  const isLocal = lower.includes('localhost') || lower.includes('127.0.0.1');
  if (!isLocal && !lower.includes('test')) {
    throw new Error('SEGURIDAD: TEST_DATABASE_URL debe apuntar a localhost/127.0.0.1 o a una BD de test.');
  }
}

function parseBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

/** Arranca la app sobre la BD de test (reiniciada) en un puerto libre. */
export async function startTestServer(options = {}) {
  assertSafeTestDatabaseUrl(TEST_DATABASE_URL);
  const { createApp } = await import('../index.js');
  // Tras importar (index.js carga el .env): los tests nunca llaman a OpenAI de verdad
  delete process.env.OPENAI_API_KEY;
  const { resetDemoData } = await import('../db/database.js');
  const appBundle = await createApp({ databaseUrl: TEST_DATABASE_URL, ...options });
  await resetDemoData();
  const { server } = appBundle;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function api(path, { method = 'GET', user = null, token = null, body = null, classroomId = null, raw = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const bearer = token || (user ? await loginToken(baseUrl, user) : null);
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (classroomId !== null && classroomId !== undefined) {
      headers['X-Classroom-Id'] = String(classroomId);
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (raw) {
      const buffer = Buffer.from(await res.arrayBuffer());
      return { status: res.status, buffer, contentType: res.headers.get('content-type'), headers: res.headers };
    }
    const text = await res.text();
    return { status: res.status, data: parseBody(text), headers: res.headers };
  }

  async function stop() {
    clearTokenCache(baseUrl);
    const { closeDatabase } = await import('../db/database.js');
    await new Promise((resolve) => server.close(resolve));
    await closeDatabase();
  }

  return { server, baseUrl, api, stop };
}
