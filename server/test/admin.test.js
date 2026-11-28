import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

describe('Administración: cuentas y mantenimiento (HTTP)', () => {
  let t;
  let adminId;
  before(async () => {
    t = await startTestServer();
  });
  after(async () => {
    await t?.stop();
  });

  it('solo el admin accede y ve avatarUrl y classrooms de cada usuario', async () => {
    assert.equal((await t.api('/api/admin/users', { user: 'profe' })).status, 403);
    const res = await t.api('/api/admin/users', { user: 'admin' });
    assert.equal(res.status, 200);
    assert.equal(res.data.stats.total, 10);
    assert.equal(res.data.system.authMode, 'password');
    const admin = res.data.users.find((u) => u.username === 'admin');
    adminId = admin.id;
    assert.ok(admin.editable);
    const alumno1 = res.data.users.find((u) => u.username === 'alumno1');
    assert.ok('avatarUrl' in alumno1);
    assert.equal(alumno1.classrooms.length, 2);
    const profe = res.data.users.find((u) => u.username === 'profe');
    assert.equal(profe.classrooms.length, 2);
  });

  it('crea cuentas de alumno (con classroomIds), profesor y admin que pueden iniciar sesión', async () => {
    for (const [role, username, extra] of [
      ['student', 'diego', { classroomIds: [1, 2] }],
      ['teacher', 'profe2', {}],
      ['admin', 'admin2', {}],
    ]) {
      const res = await t.api('/api/admin/users', {
        method: 'POST',
        user: 'admin',
        body: { role, username, name: `Cuenta ${username}`, password: 'clave123', ...extra },
      });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      assert.equal(res.data.user.role, role);
      if (role === 'student') {
        assert.equal(res.data.user.classrooms.length, 2);
      }
      const login = await t.api('/api/auth/login', { method: 'POST', body: { username, password: 'clave123' } });
      assert.equal(login.status, 200);
    }
    const dup = await t.api('/api/admin/users', {
      method: 'POST',
      user: 'admin',
      body: { role: 'student', username: 'diego', name: 'Otro', password: 'clave123' },
    });
    assert.equal(dup.status, 409);
    const badClass = await t.api('/api/admin/users', {
      method: 'POST',
      user: 'admin',
      body: { role: 'student', username: 'zz_x', name: 'Otro', password: 'clave123', classGroup: 'No existe' },
    });
    assert.equal(badClass.status, 400);
  });

  it('modifica alumnos y profesores (rol, classroomIds, contraseña) pero no a otros admins', async () => {
    const { data } = await t.api('/api/admin/users', { user: 'admin' });
    const diego = data.users.find((u) => u.username === 'diego');
    const admin2 = data.users.find((u) => u.username === 'admin2');
    assert.equal(admin2.editable, false);

    const narrowClass = await t.api(`/api/admin/users/${diego.id}`, {
      method: 'PATCH',
      user: 'admin',
      body: { classroomIds: [2] },
    });
    assert.equal(narrowClass.status, 200);
    assert.deepEqual(narrowClass.data.user.classrooms.map((c) => c.id), [2]);

    const patched = await t.api(`/api/admin/users/${diego.id}`, {
      method: 'PATCH',
      user: 'admin',
      body: { role: 'teacher', name: 'Diego Profe', password: 'nueva123' },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.user.role, 'teacher');
    assert.equal(patched.data.user.name, 'Diego Profe');
    const login = await t.api('/api/auth/login', { method: 'POST', body: { username: 'diego', password: 'nueva123' } });
    assert.equal(login.status, 200);

    assert.equal((await t.api(`/api/admin/users/${admin2.id}`, { method: 'PATCH', user: 'admin', body: { name: 'Otro nombre' } })).status, 403);
    assert.equal((await t.api(`/api/admin/users/${admin2.id}`, { method: 'DELETE', user: 'admin' })).status, 403);

    const self = await t.api(`/api/admin/users/${adminId}`, { method: 'PATCH', user: 'admin', body: { name: 'Admin Renombrado' } });
    assert.equal(self.status, 200);
    const selfDemote = await t.api(`/api/admin/users/${adminId}`, { method: 'PATCH', user: 'admin', body: { role: 'student' } });
    assert.equal(selfDemote.status, 400);
    assert.equal((await t.api(`/api/admin/users/${adminId}`, { method: 'DELETE', user: 'admin' })).status, 400);

    const del = await t.api(`/api/admin/users/${diego.id}`, { method: 'DELETE', user: 'admin' });
    assert.equal(del.status, 200);
  });

  it('mantenimiento: estado, 2 clases de demo, alta/baja por id o code y limpieza', async () => {
    const m = await t.api('/api/admin/maintenance', { user: 'admin' });
    assert.equal(m.status, 200);
    assert.equal(m.data.system.status, 'ok');
    assert.ok(m.data.system.migrations.includes('007_profiles_multiclass.sql'));
    assert.ok(m.data.counts.find((c) => c.table === 'submissions').count > 0);
    assert.equal(m.data.classes.length, 2);
    assert.equal(m.data.classes[0].code, '1º DAW');
    assert.equal(m.data.classes[0].joinCode, 'DAW2026');
    assert.equal(m.data.classes[0].students, 8);
    assert.equal(m.data.classes[1].code, '1º DAM');
    assert.equal(m.data.classes[1].joinCode, 'DAM2026');
    assert.equal(m.data.classes[1].students, 4);

    const created = await t.api('/api/admin/classes', { method: 'POST', user: 'admin', body: { code: '2º DAW', name: '2º DAW' } });
    assert.equal(created.status, 201);
    assert.ok(created.data.classroom.joinCode);
    const autoCode = await t.api('/api/admin/classes', { method: 'POST', user: 'admin', body: { name: '2º ASIR', description: 'Sistemas' } });
    assert.equal(autoCode.status, 201);
    assert.ok(autoCode.data.classroom.id && autoCode.data.classroom.joinCode);

    const reg = await t.api('/api/auth/classrooms');
    assert.deepEqual(reg.data.classrooms, []);

    assert.equal((await t.api('/api/admin/classes', { method: 'POST', user: 'admin', body: { code: '2º DAW', name: 'Repetida' } })).status, 409);
    assert.equal((await t.api(`/api/admin/classes/${encodeURIComponent('1º DAW')}`, { method: 'DELETE', user: 'admin' })).status, 400);
    assert.equal((await t.api(`/api/admin/classes/${encodeURIComponent('2º DAW')}`, { method: 'DELETE', user: 'admin' })).status, 200);
    assert.equal((await t.api(`/api/admin/classes/${autoCode.data.classroom.id}`, { method: 'DELETE', user: 'admin' })).status, 200);

    const purge = await t.api('/api/admin/maintenance/purge/submissions', { method: 'POST', user: 'admin' });
    assert.equal(purge.status, 200);
    const after = await t.api('/api/admin/maintenance', { user: 'admin' });
    assert.equal(after.data.counts.find((c) => c.table === 'submissions').count, 0);
    assert.equal((await t.api('/api/admin/maintenance/purge/todo', { method: 'POST', user: 'admin' })).status, 404);
  });

  it('reset-demo vuelve al estado inicial determinista (admin=1, profe=2, DAW=1, DAM=2)', async () => {
    const reset = await t.api('/api/admin/reset-demo', { method: 'POST', user: 'admin' });
    assert.equal(reset.status, 200);
    const res = await t.api('/api/admin/users', { user: 'admin' });
    assert.equal(res.data.stats.total, 10);
    assert.equal(res.data.users.find((u) => u.username === 'admin').id, 1);
    assert.equal(res.data.users.find((u) => u.username === 'profe').id, 2);
    const maint = await t.api('/api/admin/maintenance', { user: 'admin' });
    assert.equal(maint.data.classes[0].id, 1);
    assert.equal(maint.data.classes[0].name, '1º DAW');
    assert.equal(maint.data.classes[1].id, 2);
    assert.equal(maint.data.classes[1].name, '1º DAM');
  });
});
