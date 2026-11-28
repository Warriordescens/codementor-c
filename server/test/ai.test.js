import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, getClassroomId } from './helpers.js';
import { normalizeAiExercise, setAiCompletionForTests } from '../services/aiExerciseGenerator.js';
import { extractDocumentText } from '../services/documentText.js';
import { evaluateSubmission } from '../services/evaluator.js';
import { sampleAiExercise, samplePythonExercise, aiSolutionBlocks } from './fixtures/aiExercise.js';

describe('Ejercicios de IA: validación y corrección', () => {
  it('normaliza la respuesta: bloques, campos, sangría y estado inicial con errores', () => {
    const def = normalizeAiExercise(sampleAiExercise(), { mode: 'correction', difficulty: 'Básico' });
    assert.equal(def.evalSpec.templateType, 'ai_blocks');
    assert.equal(def.initialBlocks.length, 7);
    assert.equal(def.initialBlocks[1].fields.cond.value, '<');
    assert.equal(def.initialBlocks[2].fields.op.value, '=');
    assert.equal(def.initialBlocks[2].cTemplate, '        if (i % 2 {{op}} 0) {');
    assert.equal(def.initialBlocks[3].editable, false);
    assert.deepEqual(def.evalSpec.solution.fields.b3, { op: '==' });
    assert.ok(def.cWrapperTop.includes('int contar_pares(int n) {'));
  });

  it('el estado inicial falla, la solución aprueba y no se revela el valor correcto', () => {
    const def = normalizeAiExercise(sampleAiExercise(), { mode: 'correction', difficulty: 'Básico' });
    const initial = evaluateSubmission(def, def.initialBlocks);
    assert.equal(initial.passed, false);
    assert.equal(initial.errorTag, 'logic_error');
    const failed = initial.testResults.filter((r) => !r.passed);
    assert.equal(failed.length, 2);
    for (const r of failed) {
      assert.ok(!r.actual.includes('==') || r.id !== 'b3.op');
      assert.ok(!/<=/.test(r.explanation));
    }
    const solved = evaluateSubmission(def, aiSolutionBlocks(def));
    assert.equal(solved.passed, true);
    assert.equal(solved.score, 100);
    assert.ok(solved.generatedCCode.includes('if (i % 2 == 0) {'));
    assert.ok(solved.generatedCCode.includes('for (int i = 1; i <= n; i++) {'));

    // Orden cambiado
    const swapped = aiSolutionBlocks(def);
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    const res = evaluateSubmission(def, swapped);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'block_order');
  });

  it('si la IA deja el estado inicial igual a la solución, se introduce un error', () => {
    const def = normalizeAiExercise(sampleAiExercise({ initialValues: [] }), { mode: 'learning', difficulty: 'Básico' });
    assert.equal(evaluateSubmission(def, def.initialBlocks).passed, false);
  });

  it('rechaza respuestas mal formadas', () => {
    const bad = (o) => () => normalizeAiExercise(sampleAiExercise(o), { mode: 'learning', difficulty: 'Básico' });
    assert.throws(bad({ blocks: [] }), /bloques/);
    const missing = sampleAiExercise();
    missing.blocks[0].code = 'int contador = 0;';
    assert.throws(() => normalizeAiExercise(missing, { mode: 'learning', difficulty: 'Básico' }), /no aparece/);
    const stray = sampleAiExercise();
    stray.blocks[3].code = 'contador += {{paso}};';
    assert.throws(() => normalizeAiExercise(stray, { mode: 'learning', difficulty: 'Básico' }), /marcadores sin campo/);
    const fewOptions = sampleAiExercise();
    fewOptions.blocks[0].fields[0].options = ['0'];
    assert.throws(() => normalizeAiExercise(fewOptions, { mode: 'learning', difficulty: 'Básico' }), /2 opciones/);
  });

  it('valida la estructura del programa resuelto', () => {
    const norm = (ex) => () => normalizeAiExercise(ex, { mode: 'correction', difficulty: 'Básico' });
    const mixed = sampleAiExercise();
    mixed.blocks[5].code = '} return contador;';
    mixed.blocks.pop();
    assert.throws(norm(mixed), /llave de cierre con otra instrucción/);

    // Si faltan las "}" (o la IA no las escribe), el servidor las genera por la sangría
    const noBraces = sampleAiExercise();
    noBraces.blocks = noBraces.blocks.filter((b) => b.code !== '}');
    const fixed = normalizeAiExercise(noBraces, { mode: 'correction', difficulty: 'Básico' });
    assert.deepEqual(fixed.initialBlocks.map((b) => b.cTemplate.trim()).slice(3), ['contador++;', '}', '}', 'return contador;']);

    const returnInside = sampleAiExercise();
    returnInside.blocks[6].indent = 1; // return dentro del for
    assert.throws(norm(returnInside), /return de la función/);

    const badIndent = sampleAiExercise();
    badIndent.blocks[2].indent = 2; // salto de dos niveles tras el for
    assert.throws(norm(badIndent), /indent 1/);

    const dup = sampleAiExercise();
    dup.blocks[2].code = 'if (i % 2 {{op}} 0) {';
    dup.blocks[2].fields[0] = { ...dup.blocks[2].fields[0], correct: '== 0', options: ['== 0', '!= 0', '= 0'] };
    assert.throws(norm(dup), /se repite "0"/);
  });

  it('convierte "else {" en "} else {" y cierra los bloques por sangría', () => {
    const ex = sampleAiExercise();
    ex.blocks = [
      ex.blocks[0],
      ex.blocks[1],
      ex.blocks[2],
      { category: 'action', indent: 2, code: 'contador++;', label: 'Sumar 1', fields: [] },
      { category: 'condition', indent: 1, code: 'else {', label: 'Si no', fields: [] },
      { category: 'action', indent: 2, code: 'contador += 0;', label: 'Nada', fields: [] },
      { category: 'output', indent: 0, code: 'return contador;', label: 'Devolver', fields: [] },
    ];
    ex.initialValues = [{ block: 2, key: 'op', value: '!=' }];
    ex.initialOrder = [0, 1, 2, 3, 4, 5, 6];
    const def = normalizeAiExercise(ex, { mode: 'correction', difficulty: 'Básico' });
    assert.deepEqual(
      def.initialBlocks.map((b) => b.cTemplate),
      [
        '    int contador = {{ini}};',
        '    for (int i = 1; i {{cond}} n; i++) {',
        '        if (i % 2 {{op}} 0) {',
        '            contador++;',
        '        } else {',
        '            contador += 0;',
        '        }',
        '    }',
        '    return contador;',
      ]
    );
    assert.deepEqual(def.initialBlocks.map((b) => b.indent), [0, 0, 1, 2, 1, 2, 1, 0, 0]);
  });

  it('reintenta devolviendo a la IA el error concreto', async () => {
    const { generateAiExercise } = await import('../services/aiExerciseGenerator.js');
    const broken = sampleAiExercise();
    broken.blocks[5].code = '} return contador;';
    broken.blocks.pop();
    const seen = [];
    setAiCompletionForTests(async (messages) => {
      seen.push(messages.map((m) => m.role));
      return JSON.stringify(seen.length === 1 ? broken : sampleAiExercise());
    });
    try {
      const def = await generateAiExercise({ topic: { title: 'T' }, files: [], mode: 'correction' });
      assert.equal(def.title, 'Contar números pares');
      assert.equal(seen.length, 2);
      assert.deepEqual(seen[1], ['system', 'user', 'assistant', 'user']);
    } finally {
      setAiCompletionForTests(null);
    }
  });

  it('Python: sin llaves, else/elif a la misma sangría y firma con def', () => {
    const def = normalizeAiExercise(samplePythonExercise(), { mode: 'correction', difficulty: 'Básico', language: 'python' });
    assert.equal(def.language, 'python');
    assert.equal(def.cWrapperTop, 'def contar_pares(n):');
    assert.deepEqual(def.initialBlocks.map((b) => b.cTemplate), [
      '    contador = {{ini}}',
      '    for i in range(1, {{fin}}):',
      '        if i % 2 {{op}} 0:',
      '            contador += 1',
      '        else:',
      '            contador += 0',
      '    return contador',
    ]);
    assert.equal(evaluateSubmission(def, def.initialBlocks).passed, false);
    const solved = evaluateSubmission(def, aiSolutionBlocks(def));
    assert.equal(solved.passed, true);
    assert.ok(solved.generatedCCode.includes('for i in range(1, n + 1):'));
  });

  it('Java: método static dentro de una clase y llaves generadas', () => {
    const ex = sampleAiExercise({ functionSignature: 'int contarPares(int n)' });
    const def = normalizeAiExercise(ex, { mode: 'correction', difficulty: 'Básico', language: 'java' });
    assert.equal(def.language, 'java');
    assert.equal(def.cWrapperTop, 'public class Ejercicio {\n    public static int contarPares(int n) {');
    assert.equal(def.cWrapperBottom, '    }\n}');
    assert.equal(def.initialBlocks[0].cTemplate, '        int contador = {{ini}};');
    assert.equal(def.initialBlocks.filter((b) => b.cTemplate.trim() === '}').length, 2);
    assert.equal(evaluateSubmission(def, aiSolutionBlocks(def)).passed, true);
  });

  it('el prompt cambia según el lenguaje pedido', async () => {
    const { generateAiExercise } = await import('../services/aiExerciseGenerator.js');
    let prompt;
    setAiCompletionForTests(async (messages) => {
      prompt = messages;
      return JSON.stringify(samplePythonExercise());
    });
    try {
      const def = await generateAiExercise({ topic: { title: 'T' }, files: [], mode: 'learning', language: 'python' });
      assert.equal(def.language, 'python');
      assert.match(prompt[0].content, /programación en Python/);
      assert.match(prompt[0].content, /termina en ":"/);
      assert.match(prompt[1].content, /LENGUAJE: Python/);
    } finally {
      setAiCompletionForTests(null);
    }
  });

  it('exige un mínimo de selectores según la dificultad', () => {
    // El ejemplo tiene 3 campos: vale para Básico e Intermedio, no para Avanzado (mín. 4)
    assert.doesNotThrow(() => normalizeAiExercise(sampleAiExercise(), { mode: 'learning', difficulty: 'Intermedio' }));
    assert.throws(() => normalizeAiExercise(sampleAiExercise(), { mode: 'learning', difficulty: 'Avanzado' }), /al menos 4/);
  });

  it('si la revisión detecta un error en la solución, se reintenta con ese problema', async () => {
    const { generateAiExercise, setAiVerifyForTests } = await import('../services/aiExerciseGenerator.js');
    const prompts = [];
    let reviews = 0;
    setAiCompletionForTests(async (messages) => {
      prompts.push(messages[messages.length - 1].content);
      return JSON.stringify(sampleAiExercise());
    });
    setAiVerifyForTests(async () => {
      reviews += 1;
      return reviews === 1 ? { correct: false, problems: 'cuenta los impares en vez de los pares' } : { correct: true, problems: '' };
    });
    try {
      await generateAiExercise({ topic: { title: 'T' }, files: [], mode: 'learning' });
      assert.equal(reviews, 2);
      assert.match(prompts[1], /cuenta los impares/);
    } finally {
      setAiCompletionForTests(null);
      setAiVerifyForTests(null);
    }
  });

  it('ignora valores iniciales u órdenes inválidos de la IA', () => {
    const def = normalizeAiExercise(
      sampleAiExercise({ initialOrder: [0, 0, 1], initialValues: [{ block: 1, key: 'cond', value: 'inventado' }, { block: 2, key: 'op', value: '!=' }] }),
      { mode: 'correction', difficulty: 'Básico' }
    );
    assert.deepEqual(def.initialBlocks.map((b) => b.id), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']);
    assert.equal(def.initialBlocks[1].fields.cond.value, '<=');
    assert.equal(def.initialBlocks[2].fields.op.value, '!=');
  });

  it('extrae texto de apuntes en texto plano y rechaza formatos no admitidos', async () => {
    const md = await extractDocumentText('tema.md', Buffer.from('# Bucles\nEl bucle for repite instrucciones.'));
    assert.match(md.text, /bucle for/);
    await assert.rejects(() => extractDocumentText('foto.png', Buffer.from('x')), /no admitido/);
    await assert.rejects(() => extractDocumentText('vacio.txt', Buffer.from('  ')), /vacío|texto/);
  });

  it('genera ejercicios válidos en Modo Demo IA sin OPENAI_API_KEY en C, Java y Python', async () => {
    const { generateAiExercise } = await import('../services/aiExerciseGenerator.js');
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    setAiCompletionForTests(null);
    try {
      for (const language of ['c', 'java', 'python']) {
        for (const mode of ['learning', 'correction']) {
          const def = await generateAiExercise({
            topic: { title: 'Arrays en clase', description: 'Recorrer un vector y buscar el máximo' },
            files: [{ filename: 'arrays.md', text_content: 'Un array guarda elementos contiguos en memoria.' }],
            mode,
            difficulty: 'Avanzado',
            language,
            preferTopicTitle: true,
          });
          assert.equal(def.title, 'Arrays en clase');
          assert.equal(def.language, language);
          assert.equal(def.mode, mode);
          assert.equal(def.aiGenerated, true);
          assert.equal(evaluateSubmission(def, def.initialBlocks).passed, false);
          assert.equal(evaluateSubmission(def, aiSolutionBlocks(def)).passed, true);
        }
      }
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
    }
  });
});

describe('Temas, apuntes y generación con IA (HTTP)', () => {
  let t;
  let dawId;
  let topicId;
  let calls = [];
  before(async () => {
    t = await startTestServer();
    setAiCompletionForTests(async (messages) => {
      calls.push(messages);
      return JSON.stringify(sampleAiExercise());
    });
    dawId = await getClassroomId(t.api, 'profe', '1º DAW');
  });
  after(async () => {
    setAiCompletionForTests(null);
    await t?.stop();
  });

  it('el tema de demo existe con sus apuntes', async () => {
    const res = await t.api('/api/topics', { user: 'profe', classroomId: dawId });
    assert.equal(res.status, 200);
    assert.equal(res.data.aiConfigured, true);
    const demo = res.data.topics.find((x) => x.title === 'Condicionales y bucles en C');
    assert.ok(demo);
    assert.equal(demo.fileCount, 1);
    assert.equal((await t.api('/api/topics', { user: 'alumno1', classroomId: dawId })).status, 403);
  });

  it('crea un tema, sube apuntes y los usa como contexto para la IA', async () => {
    const created = await t.api('/api/topics', {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { title: 'Arrays en C', description: 'Recorridos y máximos' },
    });
    assert.equal(created.status, 201);
    topicId = created.data.topic.id;

    const notes = '# Arrays\nUn array int v[5] guarda 5 enteros. Se recorre con for (int i = 0; i < 5; i++). CLAVE_APUNTES_42';
    const up = await t.api(`/api/topics/${topicId}/files`, {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { filename: 'arrays.md', contentBase64: Buffer.from(notes).toString('base64') },
    });
    assert.equal(up.status, 201);
    assert.equal(up.data.file.filename, 'arrays.md');

    const badFile = await t.api(`/api/topics/${topicId}/files`, {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { filename: 'foto.jpg', contentBase64: Buffer.from('xxx').toString('base64') },
    });
    assert.equal(badFile.status, 400);

    calls = [];
    const gen = await t.api(`/api/topics/${topicId}/generate`, {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { mode: 'learning', difficulty: 'Intermedio', count: 2, instructions: 'Usa arrays' },
    });
    assert.equal(gen.status, 201);
    assert.equal(gen.data.exercises.length, 2);
    assert.equal(calls.length, 2);
    const userPrompt = calls[0][1].content;
    assert.match(userPrompt, /CLAVE_APUNTES_42/);
    assert.match(userPrompt, /Usa arrays/);
    assert.match(calls[0][0].content, /MODO APRENDIZAJE/);
    // El segundo ejercicio pide no repetir el primero
    assert.match(calls[1][1].content, /NO repitas/);

    const detail = await t.api(`/api/topics/${topicId}`, { user: 'profe', classroomId: dawId });
    assert.equal(detail.data.files.length, 1);
    assert.equal(detail.data.exercises.length, 2);
    assert.equal(detail.data.topic.exerciseCount, 2);
  });

  it('el alumno no recibe la solución (evalSpec) al abrir un ejercicio publicado', async () => {
    const detail = await t.api(`/api/topics/${topicId}`, { user: 'profe', classroomId: dawId });
    const ex = detail.data.exercises[0];
    await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { challengeId: ex.id, audienceType: 'all' },
    });
    const asStudent = await t.api(`/api/challenges/${ex.id}`, { user: 'alumno1' });
    assert.equal(asStudent.status, 200);
    assert.equal(asStudent.data.challenge.evalSpec, undefined);
    const asTeacher = await t.api(`/api/challenges/${ex.id}`, { user: 'profe' });
    assert.equal(asTeacher.data.challenge.evalSpec.templateType, 'ai_blocks');
  });

  it('el alumno genera una práctica personal sobre un tema visible', async () => {
    const topics = await t.api('/api/classroom/topics', { user: 'alumno2', classroomId: dawId });
    assert.equal(topics.status, 200);
    assert.ok(topics.data.topics.some((x) => x.id === topicId));

    const practice = await t.api('/api/classroom/practice', {
      method: 'POST',
      user: 'alumno2',
      classroomId: dawId,
      body: { topicId, language: 'java' },
    });
    assert.equal(practice.status, 201);
    const ch = await t.api(`/api/challenges/${practice.data.challengeId}`, { user: 'alumno2' });
    assert.equal(ch.data.challenge.language, 'java');
    assert.match(ch.data.challenge.cWrapperTop, /public class Ejercicio/);
    const acts = await t.api('/api/classroom/activities', { user: 'alumno2', classroomId: dawId });
    const mine = acts.data.activities.find((a) => a.assignmentId === practice.data.assignmentId);
    assert.ok(mine && mine.isPractice && mine.mode === 'learning');

    // No aparece para otros alumnos ni en las listas del profesor
    const other = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: dawId });
    assert.ok(!other.data.activities.some((a) => a.assignmentId === practice.data.assignmentId));
    const teacherList = await t.api('/api/teacher/assignments', { user: 'profe', classroomId: dawId });
    assert.ok(!teacherList.data.assignments.some((a) => a.id === practice.data.assignmentId));
    const bank = await t.api('/api/teacher/exercises', { user: 'profe' });
    assert.ok(!bank.data.exercises.some((e) => e.id === practice.data.challengeId));
  });

  it('temas ocultos no se pueden practicar y los errores de la IA se informan', async () => {
    await t.api(`/api/topics/${topicId}`, { method: 'PATCH', user: 'profe', classroomId: dawId, body: { visibleToStudents: false } });
    const hidden = await t.api('/api/classroom/practice', { method: 'POST', user: 'alumno2', classroomId: dawId, body: { topicId } });
    assert.equal(hidden.status, 404);

    setAiCompletionForTests(async () => '{"title": "x"}');
    const gen = await t.api(`/api/topics/${topicId}/generate`, {
      method: 'POST',
      user: 'profe',
      classroomId: dawId,
      body: { mode: 'correction' },
    });
    assert.equal(gen.status, 502);
    assert.match(gen.data.error, /no válido/);
    setAiCompletionForTests(async () => JSON.stringify(sampleAiExercise()));
  });

  it('borrar un tema elimina sus apuntes pero conserva los ejercicios', async () => {
    const before = await t.api('/api/teacher/exercises', { user: 'profe' });
    const del = await t.api(`/api/topics/${topicId}`, { method: 'DELETE', user: 'profe', classroomId: dawId });
    assert.equal(del.status, 200);
    const after = await t.api('/api/teacher/exercises', { user: 'profe' });
    assert.equal(after.data.exercises.length, before.data.exercises.length);
  });
});
