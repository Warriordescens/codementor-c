import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, getClassroomId } from './helpers.js';
import { setAiCompletionForTests } from '../services/aiExerciseGenerator.js';
import { sampleAiExercise, aiSolutionBlocks } from './fixtures/aiExercise.js';

describe('Profesor: ejercicios, publicación y notas (HTTP)', () => {
  let t;
  const ids = {};
  before(async () => {
    t = await startTestServer();
    setAiCompletionForTests(async () => JSON.stringify(sampleAiExercise()));
    ids.daw = await getClassroomId(t.api, 'profe', '1º DAW');
    ids.dam = await getClassroomId(t.api, 'profe', '1º DAM');
    const topics = await t.api('/api/topics', { user: 'profe', classroomId: ids.daw });
    ids.topic = topics.data.topics[0].id;
    const students = await t.api('/api/teacher/students', { user: 'profe', classroomId: ids.daw });
    for (const s of students.data.students) ids[s.username] = s.id;
  });
  after(async () => {
    setAiCompletionForTests(null);
    await t?.stop();
  });

  it('solo profesor/admin acceden a /api/teacher', async () => {
    assert.equal((await t.api('/api/teacher/students', { user: 'alumno1', classroomId: ids.daw })).status, 403);
    assert.equal((await t.api('/api/teacher/students', { user: 'admin', classroomId: ids.daw })).status, 200);
    assert.equal((await t.api('/api/teacher/students', { user: 'profe' })).status, 400);
  });

  it('lista de alumnos por clase activa (1º DAW y 1º DAM) y clases', async () => {
    const res = await t.api('/api/teacher/students', { user: 'profe', classroomId: ids.daw });
    assert.equal(res.status, 200);
    assert.equal(res.data.students.length, 8);
    assert.equal(res.data.totalAssignments, 4);
    assert.ok('avatarUrl' in res.data.students[0]);

    const damRes = await t.api('/api/teacher/students', { user: 'profe', classroomId: ids.dam });
    assert.equal(damRes.status, 200);
    assert.equal(damRes.data.students.length, 4);
    assert.equal(damRes.data.totalAssignments, 2);

    const classes = await t.api('/api/teacher/classes', { user: 'profe' });
    assert.equal(classes.data.classes.length, 2);
    assert.equal(classes.data.classes[0].code, '1º DAW');
    assert.equal(classes.data.classes[0].students, 8);
    assert.equal(classes.data.classes[1].code, '1º DAM');
    assert.equal(classes.data.classes[1].students, 4);
  });

  it('genera un ejercicio con IA desde un tema, lo edita y lo publica a un alumno concreto', async () => {
    const gen = await t.api(`/api/topics/${ids.topic}/generate`, {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: { mode: 'correction', difficulty: 'Intermedio' },
    });
    assert.equal(gen.status, 201);
    const ch = gen.data.exercises[0];
    assert.equal(ch.mode, 'correction');
    assert.equal(ch.aiGenerated, true);
    assert.equal(ch.topicId, ids.topic);

    const edit = await t.api(`/api/teacher/exercises/${ch.id}`, {
      method: 'PATCH',
      user: 'profe',
      body: { title: 'Corrige: reto editado' },
    });
    assert.equal(edit.data.challenge.title, 'Corrige: reto editado');

    const list = await t.api('/api/teacher/exercises', { user: 'profe' });
    const mine = list.data.exercises.find((e) => e.id === ch.id);
    assert.ok(mine.canEdit && !mine.isCatalog && mine.assignmentCount === 0);
    assert.ok(list.data.exercises.some((e) => e.isCatalog && !e.canEdit));

    const pub = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: { challengeId: ch.id, audienceType: 'students', studentIds: [ids.alumno1] },
    });
    assert.equal(pub.status, 201);
    assert.equal(pub.data.assignment.audienceLabel, '1 alumno');

    const a1 = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: ids.daw });
    const a2 = await t.api('/api/classroom/activities', { user: 'alumno2', classroomId: ids.daw });
    assert.ok(a1.data.activities.some((a) => a.challengeId === ch.id));
    assert.ok(!a2.data.activities.some((a) => a.challengeId === ch.id));
    ids.privateAssignment = pub.data.assignment.id;
    ids.privateChallenge = ch;
  });

  it('publicación a la clase activa y validaciones', async () => {
    const genRes = await t.api(`/api/topics/${ids.topic}/generate`, {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: { mode: 'learning' },
    });
    const gen = { data: { challenge: genRes.data.exercises[0] } };
    const bad = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: { challengeId: gen.data.challenge.id, audienceType: 'students', studentIds: [] },
    });
    assert.equal(bad.status, 400);
    const ok = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: {
        challengeId: gen.data.challenge.id,
        audienceType: 'class',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(ok.status, 201);
    const a2 = await t.api('/api/classroom/activities', { user: 'alumno2', classroomId: ids.daw });
    const act = a2.data.activities.find((a) => a.challengeId === gen.data.challenge.id);
    assert.ok(act && act.dueAt && act.mode === 'learning');
  });

  it('notas automáticas, ajuste manual y publicación visible para el alumno', async () => {
    const ch = (await t.api(`/api/challenges/${ids.privateChallenge.id}`, { user: 'alumno1' })).data.challenge;
    await t.api('/api/submissions', { method: 'POST', user: 'alumno1', body: { challengeId: ch.id, blocks: ch.initialBlocks } });
    const solved = await t.api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: ch.id, blocks: aiSolutionBlocks(ids.privateChallenge) },
    });
    assert.equal(solved.data.evaluation.passed, true);

    const grades = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/grades`, { user: 'profe', classroomId: ids.daw });
    assert.equal(grades.status, 200);
    assert.equal(grades.data.grades.length, 1);
    assert.equal(grades.data.grades[0].autoScore, 9.5); // 2 intentos
    assert.equal(grades.data.grades[0].status, 'done');
    assert.ok('avatarUrl' in grades.data.grades[0]);

    // No accesible desde otra clase
    const wrongClass = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/grades`, { user: 'profe', classroomId: ids.dam });
    assert.equal(wrongClass.status, 404);

    // Sin publicar: el alumno no ve la nota
    let mine = await t.api('/api/classroom/grades', { user: 'alumno1', classroomId: ids.daw });
    assert.equal(mine.data.grades.length, 0);

    const manual = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/grades/${ids.alumno1}`, {
      method: 'PUT',
      user: 'profe',
      classroomId: ids.daw,
      body: { score: 10, feedback: 'Muy bien' },
    });
    assert.equal(manual.data.grade.score, 10);
    assert.equal(manual.data.grade.manualScore, 10);

    const notTarget = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/grades/${ids.alumno2}`, {
      method: 'PUT',
      user: 'profe',
      classroomId: ids.daw,
      body: { score: 5 },
    });
    assert.equal(notTarget.status, 400);

    const pub = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/publish-grades`, {
      method: 'POST',
      user: 'profe',
      classroomId: ids.daw,
      body: { published: true },
    });
    assert.equal(pub.status, 200);
    mine = await t.api('/api/classroom/grades', { user: 'alumno1', classroomId: ids.daw });
    assert.equal(mine.data.grades.length, 1);
    assert.equal(mine.data.grades[0].grade, 10);
    assert.equal(mine.data.grades[0].feedback, 'Muy bien');
    assert.equal(mine.data.average, 10);

    // Volver a la nota automática
    const reset = await t.api(`/api/teacher/assignments/${ids.privateAssignment}/grades/${ids.alumno1}`, {
      method: 'PUT',
      user: 'profe',
      classroomId: ids.daw,
      body: { score: null },
    });
    assert.equal(reset.data.grade.score, 9.5);

    const list = await t.api('/api/teacher/assignments', { user: 'profe', classroomId: ids.daw });
    const row = list.data.assignments.find((a) => a.id === ids.privateAssignment);
    assert.equal(row.done, 1);
    assert.equal(row.targets, 1);
    assert.equal(row.gradesPublished, true);
  });

  it('no se pueden editar retos del catálogo; borrar un ejercicio retira sus tareas', async () => {
    const list = await t.api('/api/teacher/exercises', { user: 'profe' });
    const catalog = list.data.exercises.find((e) => e.isCatalog);
    assert.equal((await t.api(`/api/teacher/exercises/${catalog.id}`, { method: 'DELETE', user: 'profe' })).status, 403);

    const del = await t.api(`/api/teacher/exercises/${ids.privateChallenge.id}`, { method: 'DELETE', user: 'profe' });
    assert.equal(del.status, 200);
    const a1 = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: ids.daw });
    assert.ok(!a1.data.activities.some((a) => a.challengeId === ids.privateChallenge.id));
  });
});
