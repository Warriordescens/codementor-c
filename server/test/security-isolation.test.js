import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, getClassroomId, loginToken } from './helpers.js';
import { setAiCompletionForTests } from '../services/aiExerciseGenerator.js';
import { sampleAiExercise } from './fixtures/aiExercise.js';
import { gameScoreSchema } from '../routes/games.js';

/*
 * Seguridad y aislamiento (HTTP, BD de test local desechable — nunca Supabase):
 *  - ranking del modo juego (games.js)
 *  - IDOR de retos/entregas/traza/chat para alumnos
 *  - aislamiento de ejercicios entre profesores y reinicio de la demo
 *  - plan de clase del copiloto
 */
describe('Seguridad y aislamiento entre clases, alumnos y profesores (HTTP)', () => {
  let t;
  const ids = {};
  const OTHER_TEACHER = { username: 'profe_otro', password: 'otraClave123' };

  before(async () => {
    t = await startTestServer();
    setAiCompletionForTests(async () => JSON.stringify(sampleAiExercise()));
    ids.daw = await getClassroomId(t.api, 'profe', '1º DAW');
    ids.dam = await getClassroomId(t.api, 'profe', '1º DAM');
    const dawStudents = await t.api('/api/teacher/students', { user: 'profe', classroomId: ids.daw });
    const damStudents = await t.api('/api/teacher/students', { user: 'profe', classroomId: ids.dam });
    ids.dawStudents = dawStudents.data.students.map((s) => s.username);
    ids.damStudents = damStudents.data.students.map((s) => s.username);
  });

  after(async () => {
    setAiCompletionForTests(null);
    await t?.stop();
  });

  // ---------------------------------------------------------------- Juego
  describe('Ranking del modo juego', () => {
    it('valida la puntuación con zod (unitario)', () => {
      assert.deepEqual(gameScoreSchema.parse({ score: '12.9', best: 20 }), { score: 12, best: 20, petals: 0, cycles: 0 });
      assert.equal(gameScoreSchema.safeParse({ score: -1 }).success, false);
      assert.equal(gameScoreSchema.safeParse({ score: 'abc' }).success, false);
    });

    it('solo los alumnos envían puntuaciones y el payload se valida', async () => {
      const ok = await t.api('/api/games/sproutflow/score', {
        method: 'POST', user: 'alumno1', classroomId: ids.daw, body: { score: 500, best: 900, petals: 2, cycles: 1 },
      });
      assert.equal(ok.status, 200);

      const teacher = await t.api('/api/games/sproutflow/score', {
        method: 'POST', user: 'profe', classroomId: ids.daw, body: { score: 1e9 },
      });
      assert.equal(teacher.status, 403);

      const invalid = await t.api('/api/games/sproutflow/score', {
        method: 'POST', user: 'alumno1', classroomId: ids.daw, body: { score: -5 },
      });
      assert.equal(invalid.status, 400);

      const unknown = await t.api('/api/games/otro-juego/score', {
        method: 'POST', user: 'alumno1', classroomId: ids.daw, body: { score: 1 },
      });
      assert.equal(unknown.status, 404);
    });

    it('la clasificación incluye avatarColor y solo alumnos', async () => {
      const board = await t.api('/api/games/sproutflow/leaderboard', { user: 'alumno1', classroomId: ids.daw });
      assert.equal(board.status, 200);
      assert.ok(board.data.entries.length >= 1);
      const me = board.data.me;
      assert.ok(me);
      assert.equal(me.bestScore, 900);
      assert.ok('avatarColor' in me);
      assert.ok(typeof me.avatarColor === 'string' && me.avatarColor.length > 0);
      assert.equal(me.avatarUrl, null); // sin foto subida: el cliente pinta iniciales, no una imagen rota
    });
  });

  // ---------------------------------------------------------------- IDOR
  describe('Un alumno solo accede a retos asignados', () => {
    it('no puede leer, enviar, trazar ni chatear sobre un borrador sin publicar', async () => {
      const gen = await t.api('/api/teacher/exercises/ai', {
        method: 'POST', user: 'profe', classroomId: ids.daw,
        body: { title: 'Borrador privado', description: 'Ejercicio sin publicar', mode: 'learning', difficulty: 'Básico' },
      });
      // La ruta puede responder 201 (creado) según el contrato actual
      assert.ok([200, 201].includes(gen.status), `exercises/ai devolvió ${gen.status}`);
      const draft = gen.data.exercise || gen.data.challenge || gen.data.exercises?.[0];
      assert.ok(draft?.id, 'el borrador debe tener id');
      ids.draft = draft.id;

      const read = await t.api(`/api/challenges/${draft.id}`, { user: 'alumno1' });
      assert.equal(read.status, 404);
      const submit = await t.api('/api/submissions', { method: 'POST', user: 'alumno1', body: { challengeId: draft.id, blocks: [] } });
      assert.equal(submit.status, 404);
      const trace = await t.api('/api/trace', { method: 'POST', user: 'alumno1', body: { challengeId: draft.id, blocks: [] } });
      assert.equal(trace.status, 404);
      const toggle = await t.api('/api/analytics/code-toggle', { method: 'POST', user: 'alumno1', body: { challengeId: draft.id, open: true } });
      assert.equal(toggle.status, 404);
      const chatGet = await t.api(`/api/chat/${draft.id}`, { user: 'alumno1' });
      assert.equal(chatGet.status, 404);
      const chatPost = await t.api('/api/chat', { method: 'POST', user: 'alumno1', body: { challengeId: draft.id, message: 'hola' } });
      assert.equal(chatPost.status, 404);

      const list = await t.api('/api/challenges', { user: 'alumno1' });
      assert.ok(!list.data.challenges.some((c) => c.id === draft.id));

      // El profesor sí puede leerlo
      assert.equal((await t.api(`/api/challenges/${draft.id}`, { user: 'profe' })).status, 200);
    });

    it('un reto publicado solo en 1º DAM no es accesible para un alumno que solo está en 1º DAW', async () => {
      const pub = await t.api('/api/teacher/assignments', {
        method: 'POST', user: 'profe', classroomId: ids.dam, body: { challengeId: ids.draft, audienceType: 'class' },
      });
      assert.equal(pub.status, 201);

      // Alumno nuevo que SOLO está en 1º DAW (alumno1/alumno2 están en las dos clases de la demo)
      const created = await t.api('/api/admin/users', {
        method: 'POST', user: 'admin',
        body: { role: 'student', username: 'solo_daw', name: 'Solo DAW', password: 'soloDaw123', classroomIds: [ids.daw] },
      });
      assert.equal(created.status, 201);
      const dawOnlyToken = await loginToken(t.baseUrl, 'solo_daw', 'soloDaw123');
      const mine = await t.api('/api/classrooms/mine', { token: dawOnlyToken });
      assert.deepEqual(mine.data.classrooms.map((c) => Number(c.id)), [Number(ids.daw)]);

      assert.equal((await t.api(`/api/challenges/${ids.draft}`, { token: dawOnlyToken })).status, 404);
      const submit = await t.api('/api/submissions', { method: 'POST', token: dawOnlyToken, body: { challengeId: ids.draft, blocks: [] } });
      assert.equal(submit.status, 404);

      // alumno1 sí está en 1º DAM: ahora puede abrirlo
      assert.equal((await t.api(`/api/challenges/${ids.draft}`, { user: 'alumno1' })).status, 200);
      // y el alumno solo-DAW sigue viendo los retos de su clase
      const list = await t.api('/api/challenges', { token: dawOnlyToken });
      assert.equal(list.status, 200);
      assert.ok(list.data.challenges.length >= 1);
      assert.ok(!list.data.challenges.some((c) => c.id === ids.draft));
    });

    it('no puede abrir la práctica privada de otro alumno', async () => {
      const topics = await t.api('/api/classroom/topics', { user: 'alumno1', classroomId: ids.daw });
      const topicId = topics.data.topics?.[0]?.id;
      assert.ok(topicId, 'la demo trae un tema visible en 1º DAW');
      const practice = await t.api('/api/classroom/practice', {
        method: 'POST', user: 'alumno1', classroomId: ids.daw, body: { topicId },
      });
      assert.equal(practice.status, 201);
      const other = await t.api(`/api/challenges/${practice.data.challengeId}`, { user: 'alumno2' });
      assert.equal(other.status, 404);
      const own = await t.api(`/api/challenges/${practice.data.challengeId}`, { user: 'alumno1' });
      assert.equal(own.status, 200);
    });
  });

  // ---------------------------------------------------------------- Profesores
  describe('Aislamiento entre profesores', () => {
    before(async () => {
      const created = await t.api('/api/admin/users', {
        method: 'POST', user: 'admin',
        body: { role: 'teacher', username: OTHER_TEACHER.username, name: 'Prof. Otro', password: OTHER_TEACHER.password },
      });
      assert.equal(created.status, 201);
      ids.otherToken = await loginToken(t.baseUrl, OTHER_TEACHER.username, OTHER_TEACHER.password);
    });

    it('otro profesor no ve los ejercicios creados por profe (pero sí el catálogo)', async () => {
      const res = await t.api('/api/teacher/exercises', { token: ids.otherToken });
      assert.equal(res.status, 200);
      assert.ok(!res.data.exercises.some((e) => e.id === ids.draft));
      assert.ok(res.data.exercises.some((e) => e.isCatalog));

      const own = await t.api('/api/teacher/exercises', { user: 'profe' });
      assert.ok(own.data.exercises.some((e) => e.id === ids.draft));
      const admin = await t.api('/api/teacher/exercises', { user: 'admin' });
      assert.ok(admin.data.exercises.some((e) => e.id === ids.draft));
    });

    it('solo admin o la cuenta demo profe pueden reiniciar la demo', async () => {
      const denied = await t.api('/api/dashboard/reset-demo', { method: 'POST', token: ids.otherToken });
      assert.equal(denied.status, 403);
    });
  });

  // ---------------------------------------------------------------- Plan de clase
  describe('Plan para mañana (copiloto)', () => {
    it('genera el plan de la clase en Modo Demo y está protegido por rol', async () => {
      const plan = await t.api('/api/teacher/class-plan', { method: 'POST', user: 'profe', classroomId: ids.daw, body: {} });
      assert.equal(plan.status, 200);
      assert.equal(typeof plan.data, 'object');
      const student = await t.api('/api/teacher/class-plan', { method: 'POST', user: 'alumno1', classroomId: ids.daw, body: {} });
      assert.equal(student.status, 403);
      const noClass = await t.api('/api/teacher/class-plan', { method: 'POST', user: 'profe', body: {} });
      assert.equal(noClass.status, 400);
    });
  });
});
