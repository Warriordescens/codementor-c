import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken } from '../services/accounts.js';

describe('Cuentas: contraseñas y tokens', () => {
  it('hashPassword/verifyPassword cifra con sal y verifica', () => {
    const h1 = hashPassword('secreto123');
    const h2 = hashPassword('secreto123');
    assert.notEqual(h1, h2);
    assert.ok(verifyPassword('secreto123', h1));
    assert.ok(!verifyPassword('otra', h1));
    assert.ok(!verifyPassword('secreto123', null));
  });

  it('tokens de sesión firmados: válidos, manipulados y basura', () => {
    const token = createSessionToken({ id: 42 });
    assert.equal(verifySessionToken(token), 42);
    assert.equal(verifySessionToken(`Bearer ${token}`), 42);
    const [payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ uid: 1, iat: 0, exp: 9999999999 })).toString('base64url');
    assert.equal(verifySessionToken(`${forged}.${sig}`), null);
    assert.equal(verifySessionToken(`${payload}.xxx`), null);
    assert.equal(verifySessionToken('demo:admin'), null);
  });
});

describe('Cuentas: registro e inicio de sesión (HTTP)', () => {
  let t;
  before(async () => {
    t = await startTestServer();
  });
  after(async () => {
    await t?.stop();
  });

  it('el modo demo antiguo ya no autentica', async () => {
    const res = await t.api('/api/me', { token: 'demo:admin' });
    assert.equal(res.status, 401);
  });

  it('login con usuario de demo y contraseña correcta / incorrecta', async () => {
    const ok = await t.api('/api/auth/login', { method: 'POST', body: { username: 'profe', password: 'demo1234' } });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token);
    assert.equal(ok.data.user.role, 'teacher');

    const me = await t.api('/api/me', { token: ok.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, 'profe');

    const bad = await t.api('/api/auth/login', { method: 'POST', body: { username: 'profe', password: 'nop' } });
    assert.equal(bad.status, 401);
    const ghost = await t.api('/api/auth/login', { method: 'POST', body: { username: 'nadie', password: 'x' } });
    assert.equal(ghost.status, 401);
  });

  it('registro de alumno sin código de clase (0 clases) y con joinCode válido/inválido', async () => {
    const res = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'nuevo_alumno', name: 'Nuevo Alumno', password: 'clave123' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'student');
    assert.equal(res.data.user.classGroup, '');

    const mineEmpty = await t.api('/api/classrooms/mine', { token: res.data.token });
    assert.equal(mineEmpty.status, 200);
    assert.deepEqual(mineEmpty.data.classrooms, []);

    const login = await t.api('/api/auth/login', {
      method: 'POST',
      body: { username: 'NUEVO_ALUMNO', password: 'clave123' },
    });
    assert.equal(login.status, 200);

    const dup = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'nuevo_alumno', name: 'Otro', password: 'clave123' },
    });
    assert.equal(dup.status, 409);

    const badJoin = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'alumno_mal_codigo', name: 'Mal Código', password: 'clave123', joinCode: 'NOEX99' },
    });
    assert.equal(badJoin.status, 404);
    assert.equal(badJoin.data.field, 'joinCode');

    const withJoin = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'alumno_dam', name: 'Alumno DAM', password: 'clave123', joinCode: ' dam2026 ' },
    });
    assert.equal(withJoin.status, 201);
    assert.equal(withJoin.data.joinedClassroom?.name, '1º DAM');
    const mineDam = await t.api('/api/classrooms/mine', { token: withJoin.data.token });
    assert.equal(mineDam.data.classrooms.length, 1);
    assert.equal(mineDam.data.classrooms[0].name, '1º DAM');
  });

  it('profesor y admin exigen su contraseña extra', async () => {
    const base = { name: 'Persona Test', password: 'clave123' };
    const tNo = await t.api('/api/auth/register', {
      method: 'POST',
      body: { ...base, role: 'teacher', username: 'profe_x', roleCode: 'geishack123' },
    });
    assert.equal(tNo.status, 403);
    const tOk = await t.api('/api/auth/register', {
      method: 'POST',
      body: { ...base, role: 'teacher', username: 'profe_x', roleCode: 'geiscode123' },
    });
    assert.equal(tOk.status, 201);
    assert.equal(tOk.data.user.role, 'teacher');

    const aNo = await t.api('/api/auth/register', {
      method: 'POST',
      body: { ...base, role: 'admin', username: 'admin_x' },
    });
    assert.equal(aNo.status, 403);
    const aOk = await t.api('/api/auth/register', {
      method: 'POST',
      body: { ...base, role: 'admin', username: 'admin_x', roleCode: 'geishack123' },
    });
    assert.equal(aOk.status, 201);
    assert.equal(aOk.data.user.role, 'admin');
  });

  it('valida datos del registro y no expone clases públicamente', async () => {
    const res = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'a b', name: 'X', password: '123' },
    });
    assert.equal(res.status, 400);
    const cls = await t.api('/api/auth/classrooms');
    assert.equal(cls.status, 200);
    assert.deepEqual(cls.data.classrooms, []);
  });

  it('preferencias de interfaz: se guardan en la cuenta y se validan', async () => {
    const noAuth = await t.api('/api/me/preferences', { method: 'PATCH', body: { language: 'ca' } });
    assert.equal(noAuth.status, 401);
    const saved = await t.api('/api/me/preferences', { method: 'PATCH', user: 'alumno1', body: { language: 'ca', accent: 'salvia' } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.data.preferences, { language: 'ca', accent: 'salvia' });
    const merged = await t.api('/api/me/preferences', { method: 'PATCH', user: 'alumno1', body: { tone: 'noche' } });
    assert.deepEqual(merged.data.preferences, { language: 'ca', accent: 'salvia', tone: 'noche' });
    const me = await t.api('/api/me', { user: 'alumno1' });
    assert.equal(me.data.user.preferences.language, 'ca');
    const bad = await t.api('/api/me/preferences', { method: 'PATCH', user: 'alumno1', body: { language: 'fr' } });
    assert.equal(bad.status, 400);
  });
});
