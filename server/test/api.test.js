import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';
import { loginToken, getClassroomId, clearTokenCache, assertSafeTestDatabaseUrl } from './helpers.js';
import { closeDatabase, resetDemoData } from '../db/database.js';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test';

describe('API HTTP & RBAC Integration (PostgreSQL, Modo Demo)', () => {
  let server;
  let baseUrl;

  before(async () => {
    assertSafeTestDatabaseUrl(TEST_DATABASE_URL);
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
    clearTokenCache(baseUrl);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDatabase();
  });

  async function api(path, { method = 'GET', user = null, body = null, classroomId = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${await loginToken(baseUrl, user)}`;
    if (classroomId !== null && classroomId !== undefined) {
      headers['X-Classroom-Id'] = String(classroomId);
    }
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
    assert.equal(chList.data.challenges.length, 4);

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

    // Todos los idiomas de la interfaz (incluido el serbio) son válidos para el chat
    for (const uiLanguage of ['es', 'ca', 'en', 'sr']) {
      const localized = await api('/api/chat', {
        method: 'POST',
        user: 'alumno1',
        body: { challengeId: ch1.id, message: `Pregunta en ${uiLanguage}`, uiLanguage },
      });
      assert.equal(localized.status, 201, `uiLanguage ${uiLanguage} debería aceptarse`);
    }
    const unknownLanguage = await api('/api/chat', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: ch1.id, message: 'Hola', uiLanguage: 'xx' },
    });
    assert.equal(unknownLanguage.status, 400);
  });

  it('flujo de profesor: overview filtrado por clase (1º DAW y 1º DAM), cambio de pedagogía y pista directa', async () => {
    const dawId = await getClassroomId(api, 'profe', '1º DAW');
    const damId = await getClassroomId(api, 'profe', '1º DAM');

    const noClass = await api('/api/dashboard/overview', { user: 'profe' });
    assert.equal(noClass.status, 400);

    const overview = await api('/api/dashboard/overview', { user: 'profe', classroomId: dawId });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.summary.totalStudents, 8);
    assert.ok(overview.data.summary.stuck >= 2);
    assert.ok(overview.data.summary.guessing >= 2);
    assert.ok(overview.data.errorRadar.length > 0);
    assert.ok(overview.data.recentChats.length > 0);
    assert.ok('avatarUrl' in overview.data.students[0]);
    assert.ok('studentAvatarUrl' in overview.data.recentChats[0]);

    const damOverview = await api('/api/dashboard/overview', { user: 'profe', classroomId: damId });
    assert.equal(damOverview.status, 200);
    assert.equal(damOverview.data.summary.totalStudents, 4);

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

  it('solo el autor puede editar o eliminar sus mensajes directos', async () => {
    const contacts = await api('/api/messages/contacts', { user: 'alumno1' });
    assert.equal(contacts.status, 200);
    const teacher = contacts.data.contacts.find((contact) => contact.role === 'teacher');
    assert.ok(teacher);

    const sent = await api('/api/messages', {
      method: 'POST',
      user: 'alumno1',
      body: { to: teacher.id, body: 'Mensaje original' },
    });
    assert.equal(sent.status, 201);
    const messageId = sent.data.message.id;

    const forbiddenEdit = await api(`/api/messages/${messageId}`, {
      method: 'PATCH',
      user: 'profe',
      body: { body: 'Intento de edición ajena' },
    });
    assert.equal(forbiddenEdit.status, 404);

    const forbiddenDelete = await api(`/api/messages/${messageId}`, {
      method: 'DELETE',
      user: 'profe',
    });
    assert.equal(forbiddenDelete.status, 404);

    const edited = await api(`/api/messages/${messageId}`, {
      method: 'PATCH',
      user: 'alumno1',
      body: { body: 'Mensaje editado' },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.message.body, 'Mensaje editado');

    // El profesor abre la conversación con el alumno (el remitente), no consigo mismo.
    const studentId = sent.data.message.senderId;
    const recipientThread = await api(`/api/messages/thread/${studentId}`, { user: 'profe' });
    assert.equal(recipientThread.status, 200);
    assert.ok(recipientThread.data.messages.some((message) => message.id === messageId && message.body === 'Mensaje editado'));

    const deleted = await api(`/api/messages/${messageId}`, { method: 'DELETE', user: 'alumno1' });
    assert.equal(deleted.status, 200);

    const afterDelete = await api(`/api/messages/thread/${teacher.id}`, { user: 'alumno1' });
    assert.equal(afterDelete.data.messages.some((message) => message.id === messageId), false);
  });
});
