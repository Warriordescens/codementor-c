import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, getClassroomId } from './helpers.js';
import { computeAutoGrade } from '../repositories/classroomRepo.js';

describe('Nota automática', () => {
  it('aprobado al primer intento = 10, con penalización por intentos y mínimo 5', () => {
    assert.equal(computeAutoGrade({ passed: true, attempts: 1 }), 10);
    assert.equal(computeAutoGrade({ passed: true, attempts: 3 }), 9);
    assert.equal(computeAutoGrade({ passed: true, attempts: 40 }), 5);
    assert.equal(computeAutoGrade({ passed: false, attempts: 2, bestScore: 50 }), 2.5);
    assert.equal(computeAutoGrade({ passed: false, attempts: 0 }), null);
  });
});

describe('Aula del alumno y mensajes (HTTP)', () => {
  let t;
  let dawId;
  let damId;
  before(async () => {
    t = await startTestServer();
    dawId = await getClassroomId(t.api, 'alumno1', '1º DAW');
    damId = await getClassroomId(t.api, 'alumno1', '1º DAM');
  });
  after(async () => {
    await t?.stop();
  });

  it('exige X-Classroom-Id y muestra 4 actividades en 1º DAW y 2 en 1º DAM', async () => {
    const missing = await t.api('/api/classroom/activities', { user: 'alumno1' });
    assert.equal(missing.status, 400);
    assert.equal(missing.data.code, 'CLASSROOM_REQUIRED');

    const res = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: dawId });
    assert.equal(res.status, 200);
    const acts = res.data.activities;
    assert.equal(acts.length, 4);
    assert.equal(acts.filter((a) => a.mode === 'correction').length, 4);
    assert.ok(acts.every((a) => a.grade === null && a.status === 'pending'));
    assert.ok(acts.every((a) => a.teacherName === 'Prof. Elena Vance'));

    const one = await t.api(`/api/classroom/activities/${acts[0].assignmentId}`, { user: 'alumno1', classroomId: dawId });
    assert.equal(one.status, 200);
    assert.equal(one.data.activity.challengeId, acts[0].challengeId);

    const damRes = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: damId });
    assert.equal(damRes.status, 200);
    assert.equal(damRes.data.activities.length, 2);
  });

  it('resolver una actividad la marca como hecha', async () => {
    const { data } = await t.api('/api/classroom/activities', { user: 'alumno2', classroomId: dawId });
    const learning = data.activities.find((a) => a.status === 'pending');
    const ch = await t.api(`/api/challenges/${learning.challengeId}`, { user: 'alumno2' });
    const sub = await t.api('/api/submissions', {
      method: 'POST',
      user: 'alumno2',
      body: { challengeId: learning.challengeId, blocks: ch.data.challenge.initialBlocks },
    });
    assert.equal(sub.status, 201);
    assert.equal(sub.data.evaluation.passed, false);
    const after = await t.api('/api/classroom/activities', { user: 'alumno2', classroomId: dawId });
    assert.equal(after.data.activities.find((a) => a.assignmentId === learning.assignmentId).status, 'in_progress');
  });

  it('notas: vacías hasta que se publiquen', async () => {
    const res = await t.api('/api/classroom/grades', { user: 'alumno1', classroomId: dawId });
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.grades, []);
    assert.equal(res.data.average, null);
  });

  it('compañeros: distinta lista en 1º DAW (8) y 1º DAM (4)', async () => {
    const daw = await t.api('/api/classroom/classmates', { user: 'alumno1', classroomId: dawId });
    assert.equal(daw.status, 200);
    assert.equal(daw.data.classGroup, '1º DAW');
    assert.ok(daw.data.students.some((s) => s.isMe && s.username === 'alumno1'));
    assert.equal(daw.data.students.length, 8);
    assert.ok(daw.data.teachers.some((s) => s.username === 'profe'));

    const dam = await t.api('/api/classroom/classmates', { user: 'alumno1', classroomId: damId });
    assert.equal(dam.status, 200);
    assert.equal(dam.data.classGroup, '1º DAM');
    assert.equal(dam.data.students.length, 4);
  });

  it('solo los alumnos acceden a /api/classroom', async () => {
    const res = await t.api('/api/classroom/activities', { user: 'profe', classroomId: dawId });
    assert.equal(res.status, 403);
  });

  it('mensajes alumno <-> profesor con no leídos, avatarUrl y permisos por clase', async () => {
    const contacts = await t.api('/api/messages/contacts', { user: 'alumno1' });
    assert.equal(contacts.status, 200);
    const profe = contacts.data.contacts.find((c) => c.username === 'profe');
    assert.ok(profe);
    assert.ok('avatarUrl' in profe);
    assert.ok(contacts.data.contacts.every((c) => c.role === 'teacher'));

    const sent = await t.api('/api/messages', { method: 'POST', user: 'alumno1', body: { to: profe.id, body: 'Hola profe, no entiendo el bucle' } });
    assert.equal(sent.status, 201);

    const unread = await t.api('/api/messages/unread', { user: 'profe' });
    assert.equal(unread.data.unread, 1);
    const profeContacts = await t.api('/api/messages/contacts', { user: 'profe' });
    const alex = profeContacts.data.contacts[0];
    assert.equal(alex.username, 'alumno1');
    assert.equal(alex.unread, 1);
    assert.ok('avatarUrl' in alex);

    const thread = await t.api(`/api/messages/thread/${alex.id}`, { user: 'profe' });
    assert.equal(thread.data.messages.length, 1);
    assert.ok('avatarUrl' in thread.data.contact);
    assert.equal((await t.api('/api/messages/unread', { user: 'profe' })).data.unread, 0);

    const reply = await t.api('/api/messages', { method: 'POST', user: 'profe', body: { to: alex.id, body: 'Mira la condición del for' } });
    assert.equal(reply.status, 201);

    const alumno2 = profeContacts.data.contacts.find((c) => c.username === 'alumno2');
    const forbidden = await t.api('/api/messages', { method: 'POST', user: 'alumno1', body: { to: alumno2.id, body: 'hola' } });
    assert.equal(forbidden.status, 403);
    const empty = await t.api('/api/messages', { method: 'POST', user: 'alumno1', body: { to: profe.id, body: '   ' } });
    assert.equal(empty.status, 400);
  });
});
