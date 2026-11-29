import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';
import { loginToken } from './helpers.js';
import {
  closeDatabase,
  resetDemoData,
  assertProductionSafety,
} from '../db/database.js';
import {
  CHALLENGES_CATALOG,
  buildMemoryTrace,
  buildCustomChallengeDefinition,
  evaluateSubmission,
} from '../services/evaluator.js';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test';

describe('P0 + P2 Pure Unit Tests: Fail-Closed Guard, Memory Trace & Declarative Custom Challenges', () => {
  it('assertProductionSafety() fails closed in production without DATABASE_URL or SESSION_SECRET', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevSecret = process.env.SESSION_SECRET;

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.DATABASE_URL;
      delete process.env.SESSION_SECRET;

      assert.throws(() => assertProductionSafety(), /DATABASE_URL/i);

      process.env.DATABASE_URL = TEST_DATABASE_URL;
      assert.throws(() => assertProductionSafety(), /SESSION_SECRET/i);

      process.env.SESSION_SECRET = 'test-secret';
      assert.doesNotThrow(() => assertProductionSafety());
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
    }
  });

  it('buildMemoryTrace cubre los 4 retos canónicos y detecta hazards', () => {
    for (const ch of CHALLENGES_CATALOG) {
      const trace = buildMemoryTrace(ch, ch.initialBlocks);
      assert.ok(trace, `memoryTrace missing for ${ch.slug}`);
      assert.ok(Array.isArray(trace.cells) && trace.cells.length > 0);
      assert.ok(Array.isArray(trace.steps) && trace.steps.length > 0);
    }

    const trace1 = buildMemoryTrace('guardia-acceso', CHALLENGES_CATALOG[0].initialBlocks);
    assert.equal(trace1.hasMemoryHazard, true);
    assert.equal(trace1.cells[0].currentValue, '1234');
    assert.equal(trace1.cells[0].status, 'warning');

    const trace3 = buildMemoryTrace('valor-fantasma', CHALLENGES_CATALOG[2].initialBlocks);
    assert.equal(trace3.hasMemoryHazard, true);
    assert.equal(trace3.cells[0].status, 'garbage');
    assert.ok(trace3.cells.some((c) => c.status === 'oob' && c.currentValue === 'ILEGAL'));
  });

  it('buildCustomChallengeDefinition y evaluateSubmission soportan condition_guard y loop_accumulator', () => {
    const condDef = buildCustomChallengeDefinition({
      title: 'Control de Temperatura',
      description: 'Activa alarma >= 100',
      evalSpec: {
        templateType: 'condition_guard',
        varName: 'temp',
        threshold: 100,
        correctOp: '>=',
        initialOp: '=',
        trueReturn: '"ALARMA"',
        falseReturn: '"NORMAL"',
      },
    });
    const evalFail = evaluateSubmission(condDef, condDef.initialBlocks);
    assert.equal(evalFail.passed, false);
    assert.equal(evalFail.errorTag, 'assignment_in_if');
    assert.ok(evalFail.memoryTrace.hasMemoryHazard);

    const fixedBlocks = structuredClone(condDef.initialBlocks);
    fixedBlocks[0].fields.op.value = '>=';
    const evalPass = evaluateSubmission(condDef, fixedBlocks);
    assert.equal(evalPass.passed, true);

    const loopDef = buildCustomChallengeDefinition({
      title: 'Suma Custom',
      description: 'Suma hasta n inclusive',
      evalSpec: {
        templateType: 'loop_accumulator',
        startVal: 1,
        correctCond: '<=',
        initialCond: '<',
        accumOp: '+=',
      },
    });
    assert.equal(evaluateSubmission(loopDef, loopDef.initialBlocks).passed, false);
    const fixedLoop = structuredClone(loopDef.initialBlocks);
    fixedLoop[1].fields.cond.value = '<=';
    assert.equal(evaluateSubmission(loopDef, fixedLoop).passed, true);

    const freeDef = buildCustomChallengeDefinition({
      mode: 'learning',
      language: 'python',
      title: 'Doble de un número',
      concept: 'Funciones en Python',
      difficulty: 'Básico',
      description: 'Devuelve el doble del entero n.',
      cWrapperTop: 'def doble(n):',
      cWrapperBottom: '',
      initialBlocks: [
        {
          id: 'b1',
          category: 'output',
          indent: 0,
          editable: true,
          label: 'Devolver n {{op}} 2',
          cTemplate: '    return n {{op}} 2',
          fields: {
            op: {
              value: '+',
              options: [
                { value: '+', label: '+' },
                { value: '*', label: '*' },
              ],
            },
          },
        },
      ],
      evalSpec: {
        templateType: 'ai_blocks',
        solution: { order: ['b1'], fields: { b1: { op: '*' } } },
        hints: { b1: { op: { hint: 'Piensa en multiplicar.', explanation: 'n * 2 calcula el doble.' } } },
      },
    });
    const freeFail = evaluateSubmission(freeDef, freeDef.initialBlocks);
    assert.equal(freeFail.passed, false);
    assert.ok(freeFail.memoryTrace);
    assert.ok(freeFail.memoryTrace.steps.length === 1);
    assert.equal(freeFail.generatedCCode, 'def doble(n):\n    return n + 2');

    const freeSolved = structuredClone(freeDef.initialBlocks);
    freeSolved[0].fields.op.value = '*';
    const freePass = evaluateSubmission(freeDef, freeSolved);
    assert.equal(freePass.passed, true);
    assert.equal(freePass.score, 100);
    assert.equal(freePass.memoryTrace.steps[0].status, 'ok');
  });
});

describe('P0 + P1 + P2: HTTP Integration (PostgreSQL)', () => {
  let server;
  let baseUrl;

  before(async () => {
    delete process.env.OPENAI_API_KEY;

    const appBundle = await createApp({
      databaseUrl: TEST_DATABASE_URL,
      rateLimitMaxChat: 2,
      rateLimitMaxSubmissions: 20,
      rateLimitMaxAiGeneration: 1,
    });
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

  async function api(urlPath, { method = 'GET', user = null, body = null, classroomId = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${await loginToken(baseUrl, user)}`;
    if (classroomId) headers['X-Classroom-Id'] = String(classroomId);
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data, headers: res.headers };
  }

  it('assertProductionSafety() fails closed in production without DATABASE_URL or SESSION_SECRET', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDbUrl = process.env.DATABASE_URL;
    const prevSecret = process.env.SESSION_SECRET;

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.DATABASE_URL;
      delete process.env.SESSION_SECRET;

      assert.throws(() => assertProductionSafety(), /DATABASE_URL/i);

      process.env.DATABASE_URL = TEST_DATABASE_URL;
      assert.throws(() => assertProductionSafety(), /SESSION_SECRET/i);

      process.env.SESSION_SECRET = 'test-secret';
      assert.doesNotThrow(() => assertProductionSafety());
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
    }
  });

  it('GET /api/health/live y /api/health/ready responden 200 con X-Request-Id', async () => {
    const live = await api('/api/health/live');
    assert.equal(live.status, 200);
    assert.equal(live.data.status, 'live');
    assert.ok(live.headers.get('x-request-id'));

    const ready = await api('/api/health/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.data.status, 'ready');
    assert.ok(ready.data.dbEngine);
  });

  it('Zod validation devuelve 400 con details y requestId en payload inválido', async () => {
    const badSub = await api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { blocks: 'not-an-array' },
    });
    assert.equal(badSub.status, 400);
    assert.ok(Array.isArray(badSub.data.details));
    assert.ok(badSub.data.requestId);

    const badChat = await api('/api/chat', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: 1, message: '   ' },
    });
    assert.equal(badChat.status, 400);
    assert.ok(badChat.data.details.length > 0);
  });

  it('Rate limiter devuelve 429 al superar rateLimitMaxChat en POST /api/chat', async () => {
    const payload = { challengeId: 1, message: '¿Por qué falla?' };
    const r1 = await api('/api/chat', { method: 'POST', user: 'alumno2', body: payload });
    const r2 = await api('/api/chat', { method: 'POST', user: 'alumno2', body: payload });
    const r3 = await api('/api/chat', { method: 'POST', user: 'alumno2', body: payload });
    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    assert.equal(r3.status, 429);
    assert.ok(r3.data.error);
  });

  it('Rate limiter de generación con IA devuelve 429 al superar rateLimitMaxAiGeneration', async () => {
    // El limitador actúa antes de la ruta, así que basta un tema inexistente.
    const first = await api('/api/topics/999999/generate', { method: 'POST', user: 'profe', body: {} });
    const second = await api('/api/topics/999999/generate', { method: 'POST', user: 'profe', body: {} });
    assert.notEqual(first.status, 429);
    assert.equal(second.status, 429);
    assert.ok(second.data.error);
  });

  it('buildMemoryTrace cubre los 4 retos canónicos y POST /api/trace funciona sin escribir en BD', async () => {
    for (const ch of CHALLENGES_CATALOG) {
      const trace = buildMemoryTrace(ch, ch.initialBlocks);
      assert.ok(trace, `memoryTrace missing for ${ch.slug}`);
      assert.ok(Array.isArray(trace.cells) && trace.cells.length > 0);
      assert.ok(Array.isArray(trace.steps) && trace.steps.length > 0);
    }

    const trace1 = buildMemoryTrace('guardia-acceso', CHALLENGES_CATALOG[0].initialBlocks);
    assert.equal(trace1.hasMemoryHazard, true);
    assert.equal(trace1.cells[0].currentValue, '1234');
    assert.equal(trace1.cells[0].status, 'warning');

    const trace3 = buildMemoryTrace('valor-fantasma', CHALLENGES_CATALOG[2].initialBlocks);
    assert.equal(trace3.hasMemoryHazard, true);
    assert.equal(trace3.cells[0].status, 'garbage');
    assert.ok(trace3.cells.some((c) => c.status === 'oob' && c.currentValue === 'ILEGAL'));

    const res = await api('/api/trace', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: 'intercambio-fallido', blocks: CHALLENGES_CATALOG[3].initialBlocks },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.previewPassed, false);
    assert.equal(res.data.errorTag, 'pointer_no_deref');
    assert.ok(res.data.memoryTrace.cells.some((c) => c.type === 'int*'));
  });

  it('POST /api/dashboard/challenges crea reto declarativo, evalúa envíos y resetDemoData vuelve al estado inicial (4)', async () => {
    const createRes = await api('/api/dashboard/challenges', {
      method: 'POST',
      user: 'profe',
      body: {
        title: 'Control de Temperatura',
        subtitle: 'Condicional personalizado',
        concept: 'Operadores relacionales',
        difficulty: 'Básico',
        description: 'Activa la alarma cuando la temperatura es mayor o igual a 100.',
        evalSpec: {
          templateType: 'condition_guard',
          varName: 'temp',
          threshold: 100,
          correctOp: '>=',
          initialOp: '=',
          trueReturn: '"ALARMA"',
          falseReturn: '"NORMAL"',
        },
      },
    });
    assert.equal(createRes.status, 201);
    const customCh = createRes.data.challenge;
    assert.ok(customCh.id);
    assert.equal(customCh.orderIndex, 5);
    assert.equal(customCh.evalSpec.templateType, 'condition_guard');

    // Evaluar con bug inicial (=)
    const evalFail = evaluateSubmission(customCh, customCh.initialBlocks);
    assert.equal(evalFail.passed, false);
    assert.equal(evalFail.errorTag, 'assignment_in_if');
    assert.ok(evalFail.memoryTrace.hasMemoryHazard);

    // Sin publicar, el alumno no puede enviar soluciones a un reto ajeno (IDOR cerrado)
    const fixedBlocks = structuredClone(customCh.initialBlocks);
    fixedBlocks[0].fields.op.value = '>=';
    const blocked = await api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: customCh.id, blocks: fixedBlocks },
    });
    assert.equal(blocked.status, 404);

    // El profesor lo publica en su clase (1º DAW) y entonces sí puede enviarlo
    const mine = await api('/api/classrooms/mine', { user: 'profe' });
    const daw = mine.data.classrooms.find((c) => c.name === '1º DAW');
    assert.ok(daw);
    const published = await api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: daw.id,
      body: { challengeId: customCh.id, audienceType: 'class' },
    });
    assert.equal(published.status, 201);

    // Corregir bloque b1 a '>=' y enviar vía API
    const subPass = await api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: customCh.id, blocks: fixedBlocks },
    });
    assert.equal(subPass.status, 201);
    assert.equal(subPass.data.evaluation.passed, true);

    // Reset demo elimina retos custom y vuelve a los 4 del catálogo
    await resetDemoData();
    const listAfter = await api('/api/challenges', { user: 'alumno1' });
    assert.equal(listAfter.status, 200);
    assert.equal(listAfter.data.challenges.length, 4);
  });
});
