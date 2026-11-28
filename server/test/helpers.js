import { DEMO_PASSWORD } from '../services/accounts.js';

const tokenCache = new Map();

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

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test';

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
  const { createApp } = await import('../index.js');
  // Tras importar (index.js carga el .env): los tests nunca llaman a OpenAI de verdad
  delete process.env.OPENAI_API_KEY;
  const { resetDemoData } = await import('../db/database.js');
  const appBundle = await createApp({ databaseUrl: TEST_DATABASE_URL, ...options });
  await resetDemoData();
  const { server } = appBundle;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function api(path, { method = 'GET', user = null, token = null, body = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const bearer = token || (user ? await loginToken(baseUrl, user) : null);
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, data: parseBody(text) };
  }

  async function stop() {
    const { closeDatabase } = await import('../db/database.js');
    await new Promise((resolve) => server.close(resolve));
    await closeDatabase();
  }

  return { server, baseUrl, api, stop };
}
