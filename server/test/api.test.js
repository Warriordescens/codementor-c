import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';
import { loginToken } from './helpers.js';
import { closeDatabase, resetDemoData } from '../db/database.js';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test';

describe('API HTTP & RBAC Integration (PostgreSQL, Modo Demo)', () => {
  let server;
  let baseUrl;

  before(async () => {
    // Asegurar Modo Demo determinista para el test
    delete process.env.OPENAI_API_KEY;

    const appBundle = await createApp({ databaseUrl: TEST_DATABASE_URL });
    await resetDemoData();
    server = appBundle.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDatabase();
  });

  async function api(path, { method = 'GET', user = null, body = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${await loginToken(baseUrl, user)}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('GET /api/health responde ok con authMode password y aiMode demo', async () => {
    const { status, data } = await api('/api/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(data.authMode, 'password');
    assert.equal(data.aiMode, 'demo');
    assert.ok(data.dbEngine);
  });

  it('rechaza peticiones sin token con 401 y bloquea rutas por rol con 403', async () => {
    const unauth = await api('/api/me');
    assert.equal(unauth.status, 401);

    const studentDash = await api('/api/dashboard/overview', { user: 'alumno1' });
    assert.equal(studentDash.status, 403);

    const teacherAdmin = await api('/api/admin/users', { user: 'profe' });
    assert.equal(teacherAdmin.status, 403);
  });

  it('flujo completo de alumno: retos -> envío -> código C -> chat socrático', async () => {
    const me = await api('/api/me', { user: 'alumno1' });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, 'student');

    const chList = await api('/api/challenges', { user: 'alumno1' });
    assert.equal(chList.status, 200);
    assert.equal(chList.data.challenges.length, 6); // 4 retos del catálogo + 2 de aprendizaje

    const ch1 = chList.data.challenges[0];
    const toggle = await api('/api/analytics/code-toggle', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: ch1.id, open: true },
    });
    assert.equal(toggle.status, 200);
    assert.equal(toggle.data.analytics.cCodeToggles, 1);

    // Envío con bug inicial
    const subFail = await api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: ch1.id, blocks: ch1.initialBlocks, viewedCCode: true, changedBlocksCount: 0 },
    });
    assert.equal(subFail.status, 201);
    assert.equal(subFail.data.evaluation.passed, false);
    assert.equal(subFail.data.evaluation.errorTag, 'assignment_in_if');

    // Chat con tutor IA
    const chat = await api('/api/chat', {
      method: 'POST',
      user: 'alumno1',
      body: {
        challengeId: ch1.id,
        message: '¿Por qué deja entrar con el código 0?',
        blocks: ch1.initialBlocks,
      },
    });
    assert.equal(chat.status, 201);
    assert.equal(chat.data.studentMessage.sender, 'student');
    assert.equal(chat.data.aiMessage.sender, 'ai');
    assert.equal(chat.data.aiMessage.diagnosis.misconception, 'assignment_in_if');
  });

  it('flujo de profesor: overview con 6 simulados, cambio de pedagogía y pista directa', async () => {
    const overview = await api('/api/dashboard/overview', { user: 'profe' });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.summary.totalStudents >= 8);
    assert.ok(overview.data.summary.stuck >= 2);
    assert.ok(overview.data.summary.guessing >= 2);
    assert.ok(overview.data.errorRadar.length > 0);
    assert.ok(overview.data.recentChats.length > 0);

    const ped = await api('/api/dashboard/pedagogy', {
      method: 'POST',
      user: 'profe',
      body: { target: 'global', pedagogyMode: 'analogies' },
    });
    assert.equal(ped.status, 200);
    assert.equal(ped.data.globalPedagogyMode, 'analogies');

    const alumno1 = overview.data.students.find((s) => s.username === 'alumno1');
    const hint = await api('/api/dashboard/hint', {
      method: 'POST',
      user: 'profe',
      body: {
        userId: alumno1.id,
        challengeId: 1,
        message: 'Fíjate en la diferencia entre asignar (=) y comparar (==).',
      },
    });
    assert.equal(hint.status, 201);
    assert.equal(hint.data.hintMessage.sender, 'teacher');

    // Reset demo desde dashboard: permitido para teacher (200), prohibido para student (403)
    const studentReset = await api('/api/dashboard/reset-demo', {
      method: 'POST',
      user: 'alumno1',
    });
    assert.equal(studentReset.status, 403);

    const teacherReset = await api('/api/dashboard/reset-demo', {
      method: 'POST',
      user: 'profe',
    });
    assert.equal(teacherReset.status, 200);
    assert.equal(teacherReset.data.ok, true);
    assert.match(teacherReset.data.message, /reiniciados/i);
  });

  it('flujo de admin: CRUD usuarios y reset-demo', async () => {
    const list = await api('/api/admin/users', { user: 'admin' });
    assert.equal(list.status, 200);
    assert.equal(list.data.stats.total, 10);
    assert.match(list.data.system.dbEngine, /postgres|supabase/i);

    const created = await api('/api/admin/users', {
      method: 'POST',
      user: 'admin',
      body: {
        username: 'alumno3',
        email: 'alumno3@codementor.local',
        name: 'Diego Nuevo',
        role: 'student',
        classGroup: '1º DAM',
      },
    });
    assert.equal(created.status, 201);
    const newId = created.data.user.id;

    const patched = await api(`/api/admin/users/${newId}`, {
      method: 'PATCH',
      user: 'admin',
      body: { role: 'teacher', classGroup: '2º DAW' },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.user.role, 'teacher');

    const deleted = await api(`/api/admin/users/${newId}`, {
      method: 'DELETE',
      user: 'admin',
    });
    assert.equal(deleted.status, 200);

    const reset = await api('/api/admin/reset-demo', {
      method: 'POST',
      user: 'admin',
    });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.ok, true);

    const afterReset = await api('/api/admin/users', { user: 'admin' });
    assert.equal(afterReset.status, 200);
    const adminUser = afterReset.data.users.find((u) => u.username === 'admin');
    assert.equal(adminUser.id, 1);
    assert.equal(afterReset.data.stats.total, 10);
  });
});
