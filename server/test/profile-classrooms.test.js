import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, getClassroomId } from './helpers.js';
import { avatarUrlFor, isValidAvatarSignature, parseAvatarDataUrl, MAX_AVATAR_BYTES } from '../services/avatars.js';
import { customChallengeSchema } from '../middleware/validate.js';
import { buildCustomChallengeDefinition, evaluateSubmission } from '../services/evaluator.js';
import { aiSolutionBlocks } from './fixtures/aiExercise.js';

// 1x1 PNG transparente válido
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
// 1x1 WebP válido
const TINY_WEBP_DATA_URL =
  'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

function sampleFreeExercisePayload(overrides = {}) {
  return {
    mode: 'correction',
    language: 'c',
    title: 'Par o Impar Libre',
    subtitle: 'Operador módulo en C',
    concept: 'Condicionales y módulo',
    difficulty: 'Básico',
    description: 'Corrige la condición para devolver 1 si n es par y 0 si es impar.',
    goalSummary: 'Ajusta el operador relacional de la comprobación.',
    cWrapperTop: '#include <stdio.h>\n\nint es_par(int n) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'condition',
        indent: 0,
        editable: true,
        label: 'Si n % 2 {{op}} 0 entonces {',
        cTemplate: '    if (n % 2 {{op}} 0) {',
        fields: {
          op: {
            value: '=',
            options: [
              { value: '=', label: '=' },
              { value: '==', label: '==' },
              { value: '!=', label: '!=' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'output',
        indent: 1,
        editable: false,
        label: 'Devolver 1',
        cTemplate: '        return 1;',
        fields: {},
      },
      {
        id: 'b3',
        category: 'condition',
        indent: 0,
        editable: false,
        label: '}',
        cTemplate: '    }',
        fields: {},
      },
      {
        id: 'b4',
        category: 'output',
        indent: 0,
        editable: false,
        label: 'Devolver 0',
        cTemplate: '    return 0;',
        fields: {},
      },
    ],
    evalSpec: {
      templateType: 'ai_blocks',
      solution: {
        order: ['b1', 'b2', 'b3', 'b4'],
        fields: { b1: { op: '==' } },
      },
      hints: {
        b1: {
          op: {
            hint: 'Recuerda la diferencia entre asignar y comparar en C.',
            explanation: '== compara igualdad sin modificar el resultado.',
          },
        },
      },
    },
    ...overrides,
  };
}

describe('Perfil, avatares y validación de ejercicios libres (Unit)', () => {
  it('firma y valida URLs de avatar y parsea PNG/WebP rechazando formatos inválidos o enormes', () => {
    assert.equal(avatarUrlFor(3, 0), null);
    const url = avatarUrlFor(3, 2);
    assert.ok(url);
    const parsedUrl = new URL(`http://localhost${url}`);
    const sig = parsedUrl.searchParams.get('s');
    assert.equal(isValidAvatarSignature(3, 2, sig), true);
    assert.equal(isValidAvatarSignature(3, 1, sig), false);
    assert.equal(isValidAvatarSignature(4, 2, sig), false);
    assert.equal(isValidAvatarSignature(3, 2, 'tampered'), false);

    const png = parseAvatarDataUrl(TINY_PNG_DATA_URL);
    assert.equal(png.mime, 'image/png');
    assert.ok(png.buffer.length > 0);

    const webp = parseAvatarDataUrl(TINY_WEBP_DATA_URL);
    assert.equal(webp.mime, 'image/webp');

    assert.throws(() => parseAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), /Formato/);
    const huge = `data:image/png;base64,${Buffer.alloc(MAX_AVATAR_BYTES + 100).toString('base64')}`;
    assert.throws(() => parseAvatarDataUrl(huge), /demasiado grande/);
  });

  it('valida esquemas ai_blocks (válidos e inválidos) y evalúa sin revelar la solución', () => {
    const valid = customChallengeSchema.safeParse(sampleFreeExercisePayload());
    assert.equal(valid.success, true);

    // También acepta opciones como strings simples
    const stringOpts = sampleFreeExercisePayload();
    stringOpts.initialBlocks[0].fields.op.options = ['=', '==', '!='];
    const parsedStr = customChallengeSchema.safeParse(stringOpts);
    assert.equal(parsedStr.success, true);
    assert.deepEqual(parsedStr.data.initialBlocks[0].fields.op.options[1], { value: '==', label: '==' });

    // 0 bloques -> error
    assert.equal(customChallengeSchema.safeParse(sampleFreeExercisePayload({ initialBlocks: [] })).success, false);

    // solution.order distinto a los IDs -> error
    const badOrder = sampleFreeExercisePayload();
    badOrder.evalSpec.solution.order = ['b1', 'b2', 'b3'];
    assert.equal(customChallengeSchema.safeParse(badOrder).success, false);

    // Menos de 2 opciones -> error
    const oneOpt = sampleFreeExercisePayload();
    oneOpt.initialBlocks[0].fields.op.options = [{ value: '=', label: '=' }];
    assert.equal(customChallengeSchema.safeParse(oneOpt).success, false);

    // Solución fuera de las opciones -> error
    const badSol = sampleFreeExercisePayload();
    badSol.evalSpec.solution.fields.b1.op = '>=';
    assert.equal(customChallengeSchema.safeParse(badSol).success, false);

    // Hueco {{x}} sin campo definido -> error
    const missingField = sampleFreeExercisePayload();
    missingField.initialBlocks[1].cTemplate = '        return {{valor}};';
    assert.equal(customChallengeSchema.safeParse(missingField).success, false);

    // Evaluación y memoryTrace
    const def = buildCustomChallengeDefinition(valid.data);
    assert.equal(def.aiGenerated, false);
    const fail = evaluateSubmission(def, def.initialBlocks);
    assert.equal(fail.passed, false);
    assert.equal(fail.errorTag, 'logic_error');
    assert.ok(fail.memoryTrace && fail.memoryTrace.steps.length === 4);
    assert.ok(!JSON.stringify(fail.memoryTrace).includes('"=="'));

    const pass = evaluateSubmission(def, aiSolutionBlocks(def));
    assert.equal(pass.passed, true);
    assert.equal(pass.score, 100);
    assert.ok(pass.memoryTrace.steps.every((s) => s.status === 'ok'));
  });
});

describe('Perfil, Avatares, Multi-Clase y Editor Libre (HTTP)', () => {
  let t;
  let dawId;
  let damId;

  before(async () => {
    t = await startTestServer();
    dawId = await getClassroomId(t.api, 'profe', '1º DAW');
    damId = await getClassroomId(t.api, 'profe', '1º DAM');
  });

  after(async () => {
    await t?.stop();
  });

  it('perfil: editar datos, subir avatar PNG/WebP firmado, rechazar inválidos, borrar foto y cambiar contraseña', async () => {
    const patch = await t.api('/api/me/profile', {
      method: 'PATCH',
      user: 'alumno1',
      body: { name: 'Alex Rivera Actualizado', email: 'alex.nuevo@codementor.local', avatarColor: '#10b981' },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.data.user.name, 'Alex Rivera Actualizado');
    assert.equal(patch.data.user.email, 'alex.nuevo@codementor.local');
    assert.equal(patch.data.user.avatarColor, '#10b981');

    // Email duplicado -> 409
    const dupEmail = await t.api('/api/me/profile', {
      method: 'PATCH',
      user: 'alumno1',
      body: { email: 'alumno2@codementor.local' },
    });
    assert.equal(dupEmail.status, 409);

    // Subir PNG válido
    const upPng = await t.api('/api/me/avatar', {
      method: 'PUT',
      user: 'alumno1',
      body: { dataUrl: TINY_PNG_DATA_URL },
    });
    assert.equal(upPng.status, 200);
    const pngUrl = upPng.data.user.avatarUrl;
    assert.ok(pngUrl && pngUrl.startsWith('/api/avatars/'));

    // Descargar con firma válida -> 200 image/png
    const imgOk = await t.api(pngUrl, { raw: true });
    assert.equal(imgOk.status, 200);
    assert.equal(imgOk.contentType, 'image/png');
    assert.ok(imgOk.buffer.length > 0);

    // Firma manipulada -> 404
    const badSig = await t.api(pngUrl.replace(/s=[^&]+/, 's=invalida'), { raw: true });
    assert.equal(badSig.status, 404);

    // Subir WebP válido -> cambia versión e invalida URL anterior
    const upWebp = await t.api('/api/me/avatar', {
      method: 'PUT',
      user: 'alumno1',
      body: { dataUrl: TINY_WEBP_DATA_URL },
    });
    assert.equal(upWebp.status, 200);
    const webpUrl = upWebp.data.user.avatarUrl;
    assert.notEqual(webpUrl, pngUrl);
    const webpOk = await t.api(webpUrl, { raw: true });
    assert.equal(webpOk.status, 200);
    assert.equal(webpOk.contentType, 'image/webp');
    assert.equal((await t.api(pngUrl, { raw: true })).status, 404);

    // Formato inválido -> 400
    const badMime = await t.api('/api/me/avatar', {
      method: 'PUT',
      user: 'alumno1',
      body: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' },
    });
    assert.equal(badMime.status, 400);

    // Oversized -> 400
    const tooBig = await t.api('/api/me/avatar', {
      method: 'PUT',
      user: 'alumno1',
      body: { dataUrl: `data:image/png;base64,${Buffer.alloc(MAX_AVATAR_BYTES + 200).toString('base64')}` },
    });
    assert.equal(tooBig.status, 400);

    // El avatarUrl aparece en vistas del profesor (students y dashboard overview)
    const st = await t.api('/api/teacher/students', { user: 'profe', classroomId: dawId });
    const alexRow = st.data.students.find((s) => s.username === 'alumno1');
    assert.equal(alexRow.avatarUrl, webpUrl);

    // Borrar foto -> avatarUrl = null y la URL firmada devuelve 404
    const delAv = await t.api('/api/me/avatar', { method: 'DELETE', user: 'alumno1' });
    assert.equal(delAv.status, 200);
    assert.equal(delAv.data.user.avatarUrl, null);
    assert.equal((await t.api(webpUrl, { raw: true })).status, 404);

    // Cambiar contraseña
    const badPw = await t.api('/api/me/password', {
      method: 'POST',
      user: 'alumno2',
      body: { currentPassword: 'incorrecta', newPassword: 'nuevaClave99' },
    });
    assert.equal(badPw.status, 400);

    const okPw = await t.api('/api/me/password', {
      method: 'POST',
      user: 'alumno2',
      body: { currentPassword: 'demo1234', newPassword: 'nuevaClave99' },
    });
    assert.equal(okPw.status, 200);

    const loginNew = await t.api('/api/auth/login', {
      method: 'POST',
      body: { username: 'alumno2', password: 'nuevaClave99' },
    });
    assert.equal(loginNew.status, 200);

    // Restaurar contraseña de demo para siguientes tests
    await t.api('/api/me/password', {
      method: 'POST',
      token: loginNew.data.token,
      body: { currentPassword: 'nuevaClave99', newPassword: 'demo1234' },
    });
  });

  it('CRUD de clases, códigos de invitación, unirse/salir y gestión de miembros', async () => {
    const profeClasses = await t.api('/api/classrooms/mine', { user: 'profe' });
    assert.equal(profeClasses.status, 200);
    assert.equal(profeClasses.data.classrooms.length, 2);
    assert.equal(profeClasses.data.classrooms[0].joinCode, 'DAW2026');
    assert.equal(profeClasses.data.classrooms[1].joinCode, 'DAM2026');

    // Alumnos no ven joinCode en /mine
    const studentClasses = await t.api('/api/classrooms/mine', { user: 'alumno1' });
    assert.equal(studentClasses.data.classrooms.length, 2);
    assert.equal(studentClasses.data.classrooms[0].joinCode, undefined);

    // Alumno no puede crear clase
    assert.equal(
      (await t.api('/api/classrooms', { method: 'POST', user: 'alumno1', body: { name: 'Hack' } })).status,
      403
    );

    // Crear nueva clase como profesor
    const created = await t.api('/api/classrooms', {
      method: 'POST',
      user: 'profe',
      body: { name: '2º DAW Tardes', description: 'Grupo vespertino' },
    });
    assert.equal(created.status, 201);
    const cls = created.data.classroom;
    assert.ok(cls.id && cls.joinCode && cls.joinCode.length === 6);

    // Editar nombre, descripción y regenerar código
    const patched = await t.api(`/api/classrooms/${cls.id}`, {
      method: 'PATCH',
      user: 'profe',
      body: { name: '2º DAW Noche', description: 'Actualizada', regenerateCode: true },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.classroom.name, '2º DAW Noche');
    const newCode = patched.data.classroom.joinCode;
    assert.notEqual(newCode, cls.joinCode);

    // Código antiguo ya no sirve -> 404
    assert.equal(
      (await t.api('/api/classrooms/join', { method: 'POST', user: 'alumno1', body: { code: cls.joinCode } })).status,
      404
    );

    // Unirse con el nuevo código -> 201, repetir -> 200 alreadyMember
    const joined = await t.api('/api/classrooms/join', {
      method: 'POST',
      user: 'alumno1',
      body: { code: newCode.toLowerCase() },
    });
    assert.equal(joined.status, 201);
    assert.equal(joined.data.alreadyMember, false);

    const joinedAgain = await t.api('/api/classrooms/join', {
      method: 'POST',
      user: 'alumno1',
      body: { code: newCode },
    });
    assert.equal(joinedAgain.status, 200);
    assert.equal(joinedAgain.data.alreadyMember, true);

    // Miembros: listar, añadir por username y quitar
    const members1 = await t.api(`/api/classrooms/${cls.id}/members`, { user: 'profe' });
    assert.equal(members1.status, 200);
    assert.equal(members1.data.members.length, 1);

    const added = await t.api(`/api/classrooms/${cls.id}/members`, {
      method: 'POST',
      user: 'profe',
      body: { username: 'alumno2' },
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.members.length, 2);
    const alumno2Id = added.data.members.find((m) => m.username === 'alumno2').id;

    const removed = await t.api(`/api/classrooms/${cls.id}/members/${alumno2Id}`, {
      method: 'DELETE',
      user: 'profe',
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.members.length, 1);

    // Salir de la clase
    const left = await t.api(`/api/classrooms/${cls.id}/leave`, { method: 'POST', user: 'alumno1' });
    assert.equal(left.status, 200);
    assert.equal((await t.api(`/api/classrooms/${cls.id}/leave`, { method: 'POST', user: 'alumno1' })).status, 404);

    // Borrar clase
    const deleted = await t.api(`/api/classrooms/${cls.id}`, { method: 'DELETE', user: 'profe' });
    assert.equal(deleted.status, 200);
    assert.equal((await t.api(`/api/classrooms/${cls.id}`, { user: 'profe' })).status, 404);
  });

  it('aislamiento multi-clase (1º DAW vs 1º DAM) en actividades, tareas, dashboard y mensajes shareClassroom', async () => {
    // Dashboard overview muestra distintos totales y estados en DAW (8 alumnos) vs DAM (4 alumnos)
    const ovDaw = await t.api('/api/dashboard/overview', { user: 'profe', classroomId: dawId });
    const ovDam = await t.api('/api/dashboard/overview', { user: 'profe', classroomId: damId });
    assert.equal(ovDaw.data.summary.totalStudents, 8);
    assert.equal(ovDam.data.summary.totalStudents, 4);
    assert.ok(ovDaw.data.summary.stuck >= 2);
    assert.equal(ovDam.data.summary.stuck, 0);

    // Un alumno matriculado solo en 1º DAW accede a DAW (200) pero no a DAM (403)
    const regDawOnly = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'alumno_solo_daw', name: 'Solo DAW', password: 'clave123', joinCode: 'DAW2026' },
    });
    assert.equal(regDawOnly.status, 201);
    const dawOnlyToken = regDawOnly.data.token;
    const dawOnlyOk = await t.api('/api/classroom/activities', { token: dawOnlyToken, classroomId: dawId });
    assert.equal(dawOnlyOk.status, 200);
    const dawOnlyDenied = await t.api('/api/classroom/activities', { token: dawOnlyToken, classroomId: damId });
    assert.equal(dawOnlyDenied.status, 403);

    // Asignar a sim_carlos (miembro de DAW, no de DAM) en 1º DAM -> 400
    const carlosId = ovDaw.data.students.find((s) => s.username === 'sim_carlos').id;
    const badAssign = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: damId,
      body: { challengeId: 3, audienceType: 'students', studentIds: [carlosId] },
    });
    assert.equal(badAssign.status, 400);

    // Publicar reto 3 en 1º DAM no aparece en tareas de 1º DAW, ni puede borrarse desde 1º DAW
    const damPub = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: damId,
      body: { challengeId: 3, audienceType: 'class' },
    });
    assert.equal(damPub.status, 201);
    const damAssignId = damPub.data.assignment.id;
    assert.equal(
      (await t.api(`/api/teacher/assignments/${damAssignId}`, { method: 'DELETE', user: 'profe', classroomId: dawId })).status,
      404
    );
    assert.equal(
      (await t.api(`/api/teacher/assignments/${damAssignId}`, { method: 'DELETE', user: 'profe', classroomId: damId })).status,
      200
    );

    // Alumno recién registrado sin clases: 0 contactos, no puede mensajear a profe, ni profe inspeccionarlo
    const regSolo = await t.api('/api/auth/register', {
      method: 'POST',
      body: { role: 'student', username: 'alumno_libre', name: 'Alumno Libre', password: 'clave123' },
    });
    assert.equal(regSolo.status, 201);
    const soloToken = regSolo.data.token;
    const soloId = regSolo.data.user.id;

    const soloContacts = await t.api('/api/messages/contacts', { token: soloToken });
    assert.deepEqual(soloContacts.data.contacts, []);

    const profeContacts = await t.api('/api/messages/contacts', { user: 'profe' });
    assert.ok(!profeContacts.data.contacts.some((c) => c.id === soloId));

    const profeRow = (await t.api('/api/messages/contacts', { user: 'alumno1' })).data.contacts[0];
    assert.equal(
      (await t.api('/api/messages', { method: 'POST', token: soloToken, body: { to: profeRow.id, body: 'Hola' } })).status,
      403
    );
    assert.equal(
      (await t.api(`/api/messages/thread/${profeRow.id}`, { token: soloToken })).status,
      404
    );
    assert.equal(
      (await t.api(`/api/dashboard/student/${soloId}`, { user: 'profe' })).status,
      403
    );
    assert.equal(
      (await t.api('/api/dashboard/hint', { method: 'POST', user: 'profe', body: { userId: soloId, message: 'Pista' } })).status,
      403
    );

    // Cuando el alumno se une a 1º DAM, inmediatamente comparte clase con profe y puede escribirle
    await t.api('/api/classrooms/join', { method: 'POST', token: soloToken, body: { code: 'DAM2026' } });
    const afterJoinContacts = await t.api('/api/messages/contacts', { token: soloToken });
    assert.equal(afterJoinContacts.data.contacts.length, 1);
    assert.equal(afterJoinContacts.data.contacts[0].id, profeRow.id);
    assert.equal(
      (await t.api('/api/messages', { method: 'POST', token: soloToken, body: { to: profeRow.id, body: '¡Ya estoy en DAM!' } })).status,
      201
    );
    assert.equal((await t.api(`/api/dashboard/student/${soloId}`, { user: 'profe' })).status, 200);
  });

  it('editor libre (ai_blocks): crear, editar, publicar en 1º DAM, traza y evaluación completa', async () => {
    // Payload inválido -> 400
    const bad = await t.api('/api/teacher/exercises', {
      method: 'POST',
      user: 'profe',
      body: sampleFreeExercisePayload({ initialBlocks: [] }),
    });
    assert.equal(bad.status, 400);

    // Crear ejercicio libre en C
    const created = await t.api('/api/teacher/exercises', {
      method: 'POST',
      user: 'profe',
      body: sampleFreeExercisePayload(),
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const ex = created.data.challenge;
    assert.equal(ex.aiGenerated, false);
    assert.equal(ex.language, 'c');
    assert.equal(ex.evalSpec.templateType, 'ai_blocks');

    // Editar bloques, lenguaje y wrapper a Python con cWrapperBottom vacío
    const editedPayload = {
      title: 'Par o Impar en Python',
      language: 'python',
      mode: 'learning',
      cWrapperTop: 'def es_par(n):',
      cWrapperBottom: '',
      initialBlocks: [
        {
          id: 'p1',
          category: 'condition',
          indent: 0,
          editable: true,
          label: 'Si n % 2 {{op}} 0:',
          cTemplate: '    if n % 2 {{op}} 0:',
          fields: {
            op: {
              value: '!=',
              options: [
                { value: '==', label: '==' },
                { value: '!=', label: '!=' },
              ],
            },
          },
        },
        {
          id: 'p2',
          category: 'output',
          indent: 1,
          editable: false,
          label: 'Devolver True',
          cTemplate: '        return True',
          fields: {},
        },
        {
          id: 'p3',
          category: 'output',
          indent: 0,
          editable: false,
          label: 'Devolver False',
          cTemplate: '    return False',
          fields: {},
        },
      ],
      evalSpec: {
        templateType: 'ai_blocks',
        solution: { order: ['p1', 'p2', 'p3'], fields: { p1: { op: '==' } } },
        hints: { p1: { op: { hint: 'Comprueba resto igual a cero.' } } },
      },
    };

    const edited = await t.api(`/api/teacher/exercises/${ex.id}`, {
      method: 'PATCH',
      user: 'profe',
      body: editedPayload,
    });
    assert.equal(edited.status, 200, JSON.stringify(edited.data));
    const updatedEx = edited.data.challenge;
    assert.equal(updatedEx.title, 'Par o Impar en Python');
    assert.equal(updatedEx.language, 'python');
    assert.equal(updatedEx.mode, 'learning');
    assert.equal(updatedEx.cWrapperBottom, '');
    assert.equal(updatedEx.initialBlocks.length, 3);

    // Publicar solo en 1º DAM
    const pub = await t.api('/api/teacher/assignments', {
      method: 'POST',
      user: 'profe',
      classroomId: damId,
      body: { challengeId: updatedEx.id, audienceType: 'class' },
    });
    assert.equal(pub.status, 201);

    // Visible en 1º DAM para alumno1, NO en 1º DAW
    const damActs = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: damId });
    const dawActs = await t.api('/api/classroom/activities', { user: 'alumno1', classroomId: dawId });
    assert.ok(damActs.data.activities.some((a) => a.challengeId === updatedEx.id));
    assert.ok(!dawActs.data.activities.some((a) => a.challengeId === updatedEx.id));

    // El alumno no ve evalSpec
    const studentView = await t.api(`/api/challenges/${updatedEx.id}`, { user: 'alumno1' });
    assert.equal(studentView.status, 200);
    assert.equal(studentView.data.challenge.evalSpec, undefined);

    // POST /api/trace devuelve memoryTrace sin fallar
    const trace = await t.api('/api/trace', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: updatedEx.id, blocks: studentView.data.challenge.initialBlocks },
    });
    assert.equal(trace.status, 200);
    assert.equal(trace.data.previewPassed, false);
    assert.ok(trace.data.memoryTrace && trace.data.memoryTrace.steps.length === 3);

    // Envío inicial falla, envío con solución aprueba 100%
    const subFail = await t.api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: updatedEx.id, blocks: studentView.data.challenge.initialBlocks },
    });
    assert.equal(subFail.status, 201);
    assert.equal(subFail.data.evaluation.passed, false);

    const subPass = await t.api('/api/submissions', {
      method: 'POST',
      user: 'alumno1',
      body: { challengeId: updatedEx.id, blocks: aiSolutionBlocks(updatedEx) },
    });
    assert.equal(subPass.status, 201);
    assert.equal(subPass.data.evaluation.passed, true);
    assert.equal(subPass.data.evaluation.score, 100);
  });
});
