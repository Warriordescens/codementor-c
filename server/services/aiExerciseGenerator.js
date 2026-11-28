import OpenAI from 'openai';
import { evaluateSubmission } from './evaluator.js';
import { getLanguage } from './languages.js';
import { buildDemoAiExercise } from './aiDemoGenerator.js';
import { uiLanguageName } from './uiLanguages.js';

/**
 * Generación de ejercicios con IA a partir de los apuntes de un tema.
 *
 * La IA devuelve (con salida estructurada JSON Schema estricta) un programa en C, Java o Python
 * troceado en bloques, con campos editables, la solución y pistas. El servidor
 * valida y normaliza la respuesta y la convierte al formato del editor de bloques.
 * La corrección compara la respuesta del alumno con la solución (templateType "ai_blocks").
 */

export const MAX_CONTEXT_CHARS = 24_000;
const CATEGORIES = ['init', 'condition', 'loop', 'action', 'output'];

export class AiGenerationError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

// Permite sustituir la llamada a OpenAI en los tests
let completionOverride = null;
export function setAiCompletionForTests(fn) {
  completionOverride = fn;
}

export function hasOpenAiKey() {
  return Boolean(completionOverride || (process.env.OPENAI_API_KEY || '').trim());
}

export function isAiConfigured() {
  return true;
}

const EXERCISE_SCHEMA = {
  name: 'ejercicio_c_bloques',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['plan', 'title', 'subtitle', 'concept', 'description', 'goalSummary', 'functionSignature', 'blocks', 'initialOrder', 'initialValues'],
    properties: {
      plan: {
        type: 'string',
        description:
          'Antes de nada: qué hace la función, su código completo y correcto, y una traza con un ejemplo concreto (entrada -> salida) que demuestre que es correcto.',
      },
      title: { type: 'string', description: 'Título corto en español (máx. 60 caracteres)' },
      subtitle: { type: 'string', description: 'Subtítulo de una línea' },
      concept: { type: 'string', description: 'Concepto de programación que se practica (p. ej. "Bucles while")' },
      description: { type: 'string', description: 'Enunciado en español: contexto y qué debe hacer el programa' },
      goalSummary: { type: 'string', description: 'Objetivo en una frase, sin revelar la solución' },
      functionSignature: { type: 'string', description: 'Primera línea de la función, tal como se escribe en el lenguaje pedido' },
      blocks: {
        type: 'array',
        description: 'Cuerpo de la función, una instrucción por bloque, en el ORDEN CORRECTO y sin llaves de cierre',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['category', 'indent', 'code', 'label', 'fields'],
          properties: {
            category: { type: 'string', enum: CATEGORIES },
            indent: { type: 'integer', description: 'Anidamiento: 0 = cuerpo de la función, 1 = dentro del primer bloque...' },
            code: { type: 'string', description: 'Una instrucción del lenguaje sin sangría (y sin "}" en C/Java), con {{clave}} donde va cada campo editable' },
            label: { type: 'string', description: 'La misma línea explicada en pseudocódigo español, con los mismos {{clave}}' },
            fields: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['key', 'correct', 'options', 'hint', 'explanation'],
                properties: {
                  key: { type: 'string', description: 'Identificador corto (letras minúsculas), p. ej. "op"' },
                  correct: { type: 'string', description: 'Valor correcto (fragmento de código)' },
                  options: { type: 'array', items: { type: 'string' }, description: '3 o 4 opciones plausibles que incluyen la correcta' },
                  hint: { type: 'string', description: 'Pista socrática si el alumno falla, SIN decir la respuesta' },
                  explanation: { type: 'string', description: 'Por qué el valor correcto es el correcto' },
                },
              },
            },
          },
        },
      },
      initialOrder: {
        type: 'array',
        items: { type: 'integer' },
        description: 'Orden inicial de los bloques que verá el alumno (índices 0..n-1 de blocks)',
      },
      initialValues: {
        type: 'array',
        description: 'Valores iniciales de los campos que NO empiezan con el valor correcto',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['block', 'key', 'value'],
          properties: {
            block: { type: 'integer', description: 'Índice del bloque en blocks' },
            key: { type: 'string' },
            value: { type: 'string', description: 'Debe ser una de las options de ese campo' },
          },
        },
      },
    },
  },
};

function systemPrompt(mode, lang, uiLanguage = 'es') {
  const modeRules =
    mode === 'learning'
      ? `MODO APRENDIZAJE: el alumno construye la lógica. En initialValues pon valores iniciales incorrectos
(pero plausibles) en la mayoría de los campos editables, para que tenga que decidir cada uno. El enunciado
debe explicar con claridad qué debe hacer el programa.`
      : `MODO CORRECCIÓN: el alumno recibe un programa con errores y debe arreglarlo. Introduce entre 1 y 3
errores típicos de principiante relacionados con los apuntes (operador equivocado, límite off-by-one,
inicialización incorrecta, comparación mal escrita, orden de líneas cambiado...) usando initialValues y/o
initialOrder. El enunciado debe decir qué DEBERÍA hacer el programa y que contiene errores, sin decir cuáles.`;

  const structure = lang.braces
    ? `- NO escribas NUNCA llaves de cierre "}": el sistema las añade solo a partir de la sangría.
- "indent" indica el anidamiento: 0 = cuerpo de la función, 1 = dentro del primer for/while/if, etc.
  · Una línea que abre un bloque termina en "{" (p. ej. ${lang.openerExample}).
  · La línea siguiente a una que termina en "{" tiene exactamente un nivel más de sangría.
  · Para un else escribe ${lang.elseExample} con la MISMA sangría que su if.`
    : `- "indent" indica el anidamiento: 0 = cuerpo de la función, 1 = dentro del primer for/while/if, etc.
  · Una línea que abre un bloque termina en ":" (p. ej. ${lang.openerExample}).
  · La línea siguiente a una que termina en ":" tiene exactamente un nivel más de sangría.
  · Para un else escribe ${lang.elseExample} con la MISMA sangría que su if.`;

  const example = lang.braces
    ? `[{"category":"init","indent":0,"code":"int mayor = {{ini}};","label":"Guardar en mayor {{ini}}","fields":[...]},
 {"category":"condition","indent":0,"code":"if (b {{op}} mayor) {","label":"Si b es {{op}} que mayor","fields":[...]},
 {"category":"action","indent":1,"code":"mayor = b;","label":"Guardar b en mayor","fields":[]},
 {"category":"output","indent":0,"code":"return mayor;","label":"Devolver mayor","fields":[]}]`
    : `[{"category":"init","indent":0,"code":"mayor = {{ini}}","label":"Guardar en mayor {{ini}}","fields":[...]},
 {"category":"condition","indent":0,"code":"if b {{op}} mayor:","label":"Si b es {{op}} que mayor","fields":[...]},
 {"category":"action","indent":1,"code":"mayor = b","label":"Guardar b en mayor","fields":[]},
 {"category":"output","indent":0,"code":"return mayor","label":"Devolver mayor","fields":[]}]`;

  return `Eres un profesor de programación en ${lang.name} para alumnos principiantes. Diseñas ejercicios para un
editor de bloques: cada bloque es una línea del cuerpo de una función en ${lang.name} y algunas partes de la
línea son campos con opciones (selectores) que el alumno elige.

Reglas obligatorias:
- El ejercicio es en ${lang.name}. Si los apuntes usan otro lenguaje, aplica los mismos conceptos en ${lang.name}.
- Basa el ejercicio en los conceptos y ejemplos de los APUNTES del tema que te da el profesor. No copies
  ejercicios literalmente: crea uno nuevo, con otro contexto, que practique lo mismo.
- Todos los textos (título, enunciado, etiquetas, pistas y explicaciones) en ${uiLanguageName(uiLanguage)}; el código, en ${lang.name}.
- Entre 3 y 9 bloques. Cada bloque es UNA sola instrucción.
${structure}
- La función devuelve un valor: el ÚLTIMO bloque es su "return ..." con indent 0.
- El valor de un campo sustituye SOLO a su marcador {{clave}}: no repitas en "code" nada que ya incluya
  el valor (si el valor es "==", el código es "i % 2 {{op}} 0", no "i % 2 {{op}} 0 0").
- Campos editables en total: Básico 2-3, Intermedio 3-4, Avanzado 4-5 (respeta la DIFICULTAD pedida). Cada campo con 3 o 4 opciones plausibles que incluyen la correcta.
- Cada {{clave}} de un campo aparece exactamente una vez en "code" y en "label" de su bloque.
- Con los valores correctos, la función debe ser código ${lang.name} válido y correcto.
- ${lang.types}
- functionSignature: ${lang.signatureHint}.
- Comprueba la lógica con la traza del "plan": el valor "correct" de cada campo debe hacer que la
  función cumpla EXACTAMENTE el enunciado (cuidado con contar lo contrario de lo pedido).
- Las pistas ("hint") nunca revelan el valor correcto.
- ${modeRules}
- El estado inicial NUNCA puede ser igual a la solución.

Ejemplo SOLO del formato de "blocks" (no copies su contenido):
${example}`;
}

const CONTEXTS = [
  'una tienda online', 'un videojuego', 'una app de deporte', 'una biblioteca', 'un control de temperatura',
  'una cafetería', 'un parking', 'notas de clase', 'un cine', 'una estación meteorológica', 'un banco',
  'un supermercado', 'una carrera de atletismo', 'un hospital', 'una red social', 'un huerto',
];

/** Apartados de los apuntes (títulos markdown o líneas cortas en mayúsculas/numeradas). */
function extractSections(files) {
  const sections = [];
  for (const f of files) {
    for (const line of String(f.text_content || f.text || '').split('\n')) {
      const m = line.match(/^\s{0,3}#{1,4}\s+(.{3,80})$/) || line.match(/^\s*(\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÑa-záéíóúñ].{2,70})$/);
      if (m) sections.push(m[1].trim());
    }
  }
  return [...new Set(sections)].slice(0, 40);
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function buildUserPrompt({ topic, files, mode, difficulty, instructions, avoidTitles, lang }) {
  const perFile = Math.max(2000, Math.floor(MAX_CONTEXT_CHARS / Math.max(1, files.length)));
  const notes = files.length
    ? files.map((f) => `### Archivo: ${f.filename}\n${String(f.text_content || f.text || '').slice(0, perFile)}`).join('\n\n')
    : '(El tema no tiene apuntes subidos: usa el título y la descripción del tema.)';

  const sections = extractSections(files).filter((x) => !/^tema\b/i.test(x));
  const focus = sections.length ? pickRandom(sections) : null;

  return [
    `TEMA: ${topic.title}`,
    topic.description ? `DESCRIPCIÓN DEL TEMA: ${topic.description}` : '',
    `LENGUAJE: ${lang.name}`,
    `MODO: ${mode === 'learning' ? 'aprendizaje' : 'corrección'}`,
    `DIFICULTAD: ${difficulty}`,
    instructions ? `INDICACIONES DEL PROFESOR (prioritarias): ${instructions}` : '',
    focus && !instructions ? `ENFOQUE: céntrate sobre todo en el apartado «${focus}» de los apuntes.` : '',
    `CONTEXTO DEL ENUNCIADO: ambiéntalo en ${pickRandom(CONTEXTS)} (si encaja con el concepto).`,
    avoidTitles?.length ? `NO repitas estos ejercicios ya creados: ${avoidTitles.join(' | ')}` : '',
    '',
    'APUNTES DEL TEMA:',
    notes,
  ]
    .filter(Boolean)
    .join('\n');
}

async function requestCompletion(messages) {
  if (completionOverride) return completionOverride(messages);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create(
    {
      model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
      temperature: 0.8,
      response_format: { type: 'json_schema', json_schema: EXERCISE_SCHEMA },
      messages,
    },
    { timeout: 60_000 }
  );
  const msg = completion.choices[0]?.message;
  if (msg?.refusal) throw new AiGenerationError('La IA rechazó generar el ejercicio con estos apuntes.');
  return msg?.content || '';
}

let verifyOverride = null;
export function setAiVerifyForTests(fn) {
  verifyOverride = fn;
}

const VERIFY_SCHEMA = {
  name: 'verificacion_ejercicio',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['analysis', 'correct', 'problems'],
    properties: {
      analysis: { type: 'string', description: 'Traza de la función con 2 ejemplos y comparación con el enunciado' },
      correct: { type: 'boolean', description: 'true solo si es código válido y cumple exactamente el enunciado' },
      problems: { type: 'string', description: 'Si no es correcta: qué falla y cómo arreglarlo. Si es correcta: cadena vacía' },
    },
  },
};

/** Segunda opinión: ¿la solución es código válido y cumple el enunciado? */
async function verifyExercise(definition) {
  if (verifyOverride) return verifyOverride(definition);
  if (completionOverride) return { correct: true, problems: '' }; // tests sin verificador explícito
  const solved = definition.evalSpec.solution.order.map((id) => {
    const block = definition.initialBlocks.find((b) => b.id === id);
    return block.cTemplate.replace(/\{\{(\w+)\}\}/g, (_, k) => definition.evalSpec.solution.fields[id]?.[k] ?? '');
  });
  const code = [definition.cWrapperTop, ...solved, definition.cWrapperBottom].join('\n');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create(
    {
      model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
      temperature: 0,
      response_format: { type: 'json_schema', json_schema: VERIFY_SCHEMA },
      messages: [
        {
          role: 'system',
          content:
            `Eres un revisor estricto de ejercicios de ${getLanguage(definition.language).name} para principiantes. Traza la función con dos ejemplos concretos y decide si es código ${getLanguage(definition.language).name} válido y si hace EXACTAMENTE lo que pide el enunciado. Sé exigente con condiciones invertidas, límites off-by-one y comparaciones mal planteadas.`,
        },
        { role: 'user', content: `ENUNCIADO:\n${definition.description}\n\nOBJETIVO: ${definition.goalSummary}\n\nSOLUCIÓN PROPUESTA:\n${code}` },
      ],
    },
    { timeout: 45_000 }
  );
  return JSON.parse(completion.choices[0]?.message?.content || '{"correct":true,"problems":""}');
}

const KEY_RE = /^[a-z][a-zA-Z0-9_]{0,23}$/;

/** Valida la respuesta de la IA y la convierte en una definición de reto lista para guardar. */
/** La firma debe terminar como abre un bloque en ese lenguaje ("{" o ":"). */
function normalizeSignature(sig, lang) {
  let clean = String(sig || '').trim();
  if (!clean) return lang.defaultSignature;
  if (lang.braces) {
    clean = clean.replace(/\s*\{?\s*$/, '');
    if (lang.id === 'java' && !/\bstatic\b/.test(clean)) clean = `public static ${clean.replace(/^(public|private)\s+/, '')}`;
    return `${clean} {`;
  }
  clean = clean.replace(/\s*:?\s*$/, '');
  if (!/^def\s/.test(clean)) clean = `def ${clean}`;
  return `${clean}:`;
}

const MIN_FIELDS = { Básico: 2, Intermedio: 3, Avanzado: 4 };

export function normalizeAiExercise(raw, { mode, difficulty, language = 'c' }) {
  const lang = getLanguage(language);
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const fail = (why) => {
    throw new AiGenerationError(`Ejercicio de la IA no válido: ${why}`);
  };

  const text = (v, max) => String(v || '').trim().slice(0, max);
  const title = text(data.title, 80);
  const description = text(data.description, 1500);
  if (title.length < 3) fail('falta el título');
  if (description.length < 10) fail('falta el enunciado');
  if (!Array.isArray(data.blocks) || data.blocks.length < 3 || data.blocks.length > 14) fail('número de bloques fuera de rango');

  const solutionFields = {};
  const hints = {};
  let editableCount = 0;
  const isVoid = lang.braces && /\bvoid\b/.test(String(data.functionSignature || '').split('(')[0]);
  const opens = (code) => code.endsWith(lang.opener);

  // 1) Líneas de la IA. Las "}" sueltas se ignoran: el servidor genera los cierres por sangría.
  const lines = [];
  data.blocks.forEach((b, i) => {
    let code = text(b.code, 200);
    if (!code) fail(`el bloque ${i + 1} está vacío`);
    let isElse = false;
    if (lang.braces) {
      if (/^\}\s*;?\s*$/.test(code)) return;
      const elseMatch = code.match(/^\}?\s*(else\b.*\{)\s*$/);
      if (elseMatch) {
        code = elseMatch[1];
        isElse = true;
      }
      if (code.startsWith('}')) fail(`el bloque ${i + 1} mezcla una llave de cierre con otra instrucción ("${code}"); no escribas "}"`);
      if ((code.match(/\}/g) || []).length > (code.match(/\{/g) || []).length - (code.endsWith('{') ? 1 : 0)) {
        fail(`el bloque ${i + 1} contiene una llave de cierre ("${code}"); no escribas "}"`);
      }
    } else {
      code = code.replace(/;\s*$/, '');
      isElse = /^(else\s*:|elif\b.*:)$/.test(code);
    }
    lines.push({
      src: i,
      code,
      isElse,
      indent: Math.max(0, Number.parseInt(b.indent, 10) || 0),
      category: CATEGORIES.includes(b.category) ? b.category : 'action',
      label: text(b.label, 200) || code,
      rawFields: Array.isArray(b.fields) ? b.fields : [],
    });
  });
  if (lines.length < 2) fail('hay muy pocas instrucciones');

  // 2) Validar la sangría y construir el programa con las llaves de cierre
  const sequence = [];
  const stack = [];
  const closer = (opener) => ({
    kind: 'close',
    indent: opener.indent,
    category: opener.category,
    label: opener.category === 'loop' ? 'Fin del bucle' : opener.category === 'condition' ? 'Fin del si' : 'Fin del bloque',
  });
  // En C/Java cada bloque cerrado genera su "}"; en Python basta con la sangría
  const closeTop = () => {
    const opener = stack.pop();
    if (lang.braces) sequence.push(closer(opener));
  };
  lines.forEach((line, k) => {
    const prev = lines[k - 1];
    if (!prev && line.indent !== 0) fail('la primera instrucción debe tener indent 0');
    if (prev && opens(prev.code) && line.indent !== prev.indent + 1) {
      fail(`tras "${prev.code}" la instrucción siguiente debe tener indent ${prev.indent + 1}`);
    }
    if (prev && !opens(prev.code) && line.indent > prev.indent) {
      fail(`sangría incorrecta en "${line.code}": solo se aumenta tras una línea que termina en "${lang.opener}"`);
    }
    if (line.isElse) {
      while (stack.length && stack[stack.length - 1].indent > line.indent) closeTop();
      const top = stack[stack.length - 1];
      const ifLike = lang.braces ? /^(\}\s*)?(if|else)\b/ : /^(if|elif)\b/;
      if (!top || top.indent !== line.indent || !ifLike.test(top.code)) fail(`"${line.code}" no tiene un if delante con la misma sangría`);
      stack.pop();
      if (lang.braces) line.code = `} ${line.code}`;
    } else {
      while (stack.length && stack[stack.length - 1].indent >= line.indent) closeTop();
    }
    sequence.push({ kind: 'line', ...line });
    if (opens(line.code)) stack.push(line);
  });
  const lastLine = lines[lines.length - 1];
  if (opens(lastLine.code)) fail('la última instrucción no puede abrir un bloque');
  while (stack.length) closeTop();
  if (!isVoid && !(/^return\b/.test(lastLine.code) && lastLine.indent === 0)) {
    fail('el último bloque debe ser el return de la función, con indent 0 (fuera de bucles e if)');
  }

  // 3) Bloques finales del editor
  const idBySrc = new Map();
  const blocks = sequence.map((item, i) => {
    const id = `b${i + 1}`;
    const pad = '    '.repeat(item.indent + lang.bodyIndent);
    if (item.kind === 'close') {
      return { id, category: item.category, indent: item.indent, editable: false, label: '}', cTemplate: `${pad}}`, fields: {} };
    }
    idBySrc.set(item.src, id);
    const fields = {};
    const seen = new Set();
    for (const f of item.rawFields) {
      const key = String(f.key || '').trim();
      if (!KEY_RE.test(key) || seen.has(key)) fail(`clave de campo inválida en "${item.code}"`);
      seen.add(key);
      const correct = String(f.correct ?? '').trim();
      const options = [...new Set([correct, ...(Array.isArray(f.options) ? f.options : []).map((o) => String(o).trim())])]
        .filter((o) => o.length > 0 && o.length <= 60)
        .slice(0, 6);
      if (!correct || options.length < 2) fail(`el campo "${key}" necesita al menos 2 opciones`);
      if (!item.code.includes(`{{${key}}}`)) fail(`el campo "${key}" no aparece en el código "${item.code}"`);
      options.sort((a, c) => a.localeCompare(c)); // orden que no delata la respuesta
      fields[key] = { value: correct, options: options.map((o) => ({ value: o, label: o })) };
      solutionFields[id] = { ...(solutionFields[id] || {}), [key]: correct };
      hints[id] = { ...(hints[id] || {}), [key]: { hint: text(f.hint, 300), explanation: text(f.explanation, 400) } };
      editableCount += 1;
    }
    const unknown = (item.code.match(/\{\{(\w+)\}\}/g) || []).map((m) => m.slice(2, -2)).filter((k) => !fields[k]);
    if (unknown.length) fail(`marcadores sin campo (${unknown.join(', ')}) en "${item.code}"`);
    let label = item.label;
    if (item.isElse) label = label.replace(/^\}?\s*/, '');
    if (Object.keys(fields).some((k) => !label.includes(`{{${k}}}`))) label = item.code;

    const rendered = item.code.replace(/\{\{(\w+)\}\}/g, (_, k) => solutionFields[id]?.[k] ?? '');
    const repeated = rendered.match(/(?:^|[\s(])([A-Za-z_]\w*|\d+)\s+\1(?=[\s);]|$)/);
    if (repeated) fail(`en "${rendered}" se repite "${repeated[1]}": el valor del campo ya lo incluye`);

    return { id, category: item.category, indent: item.indent, editable: Object.keys(fields).length > 0, label, cTemplate: `${pad}${item.code}`, fields };
  });

  const minFields = MIN_FIELDS[difficulty] || 2;
  if (editableCount < minFields) {
    fail(`solo hay ${editableCount} campo(s) editable(s); para dificultad ${difficulty} hacen falta al menos ${minFields}`);
  }

  const solutionOrder = blocks.map((b) => b.id);

  // Estado inicial: valores y orden propuestos por la IA (solo si son válidos)
  const initialBlocksById = new Map(blocks.map((b) => [b.id, structuredClone(b)]));
  for (const iv of Array.isArray(data.initialValues) ? data.initialValues : []) {
    const block = initialBlocksById.get(idBySrc.get(Number(iv.block)));
    const field = block?.fields?.[iv.key];
    const value = String(iv.value ?? '').trim();
    if (field && field.options.some((o) => o.value === value)) field.value = value;
  }
  // Las instrucciones de la IA se reordenan según initialOrder; las llaves generadas no se mueven
  const keptSrc = [...idBySrc.keys()];
  const proposed = (Array.isArray(data.initialOrder) ? data.initialOrder.map(Number) : []).filter((n) => idBySrc.has(n));
  const validOrder = proposed.length === keptSrc.length && new Set(proposed).size === keptSrc.length;
  const lineQueue = (validOrder ? proposed : keptSrc).map((n) => idBySrc.get(n));
  const lineIds = new Set(idBySrc.values());
  const initialBlocks = solutionOrder.map((id) => initialBlocksById.get(lineIds.has(id) ? lineQueue.shift() : id));

  const definition = {
    slug: `ia-${title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)}-${Date.now().toString(36).slice(-5)}`,
    title,
    subtitle: text(data.subtitle, 120) || (mode === 'learning' ? 'Construye el programa' : 'Encuentra los errores'),
    concept: text(data.concept, 60) || `Programación en ${lang.name}`,
    difficulty,
    description,
    goalSummary: text(data.goalSummary, 300) || 'Completa la función para que sea correcta.',
    cWrapperTop: lang.wrapTop(normalizeSignature(text(data.functionSignature, 160), lang)),
    cWrapperBottom: lang.wrapBottom,
    language: lang.id,
    initialBlocks,
    testCases: [],
    evalSpec: { templateType: 'ai_blocks', solution: { order: solutionOrder, fields: solutionFields }, hints },
    mode,
    aiGenerated: true,
  };

  // Garantía: el estado inicial no puede resolver el ejercicio
  if (evaluateSubmission(definition, definition.initialBlocks).passed) {
    const target = definition.initialBlocks.find((b) => b.editable);
    const key = Object.keys(target.fields)[0];
    const wrong = target.fields[key].options.find((o) => o.value !== definition.evalSpec.solution.fields[target.id][key]);
    target.fields[key].value = wrong.value;
  }

  return definition;
}

/**
 * Genera un ejercicio nuevo con IA a partir de un tema y sus apuntes.
 * Reintenta una vez si la respuesta no pasa la validación.
 */
export async function generateAiExercise({
  topic,
  files = [],
  mode = 'learning',
  difficulty = 'Básico',
  instructions = '',
  avoidTitles = [],
  language = 'c',
  uiLanguage = 'es',
  preferTopicTitle = false,
}) {
  const lang = getLanguage(language);
  const cleanMode = mode === 'correction' ? 'correction' : 'learning';

  // Si no hay clave de OpenAI configurada (ni override de test), usamos el motor Demo IA local
  if (!hasOpenAiKey()) {
    const demoRaw = buildDemoAiExercise({
      topic,
      files,
      mode: cleanMode,
      difficulty,
      instructions,
      avoidTitles,
      language: lang.id,
      preferTopicTitle,
    });
    return normalizeAiExercise(demoRaw, { mode: cleanMode, difficulty, language: lang.id });
  }

  const messages = [
    { role: 'system', content: systemPrompt(cleanMode, lang, uiLanguage) },
    { role: 'user', content: buildUserPrompt({ topic, files, mode: cleanMode, difficulty, instructions, avoidTitles, lang }) },
  ];

  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    let content = '';
    try {
      content = await requestCompletion(messages);
      const definition = normalizeAiExercise(content, { mode: cleanMode, difficulty, language: lang.id });
      const review = await verifyExercise(definition);
      if (!review.correct) {
        throw new AiGenerationError(`La revisión ha encontrado un error en la solución: ${review.problems || 'no cumple el enunciado'}`);
      }
      return definition;
    } catch (err) {
      lastError = err;
      if (err.status === 401 || err.status === 429 || err.code === 'insufficient_quota') break;
      // Se devuelve el error concreto a la IA para que lo corrija en el siguiente intento
      if (content && err instanceof AiGenerationError) {
        messages.push({ role: 'assistant', content });
        messages.push({ role: 'user', content: `${err.message}. Corrige ese problema y devuelve el ejercicio completo de nuevo.` });
      }
    }
  }
  if (lastError?.status === 401) throw new AiGenerationError('La API key de OpenAI no es válida.', 502);
  if (lastError?.status === 429) throw new AiGenerationError('OpenAI ha rechazado la petición por límite de uso o saldo. Inténtalo más tarde.', 502);
  throw lastError instanceof AiGenerationError ? lastError : new AiGenerationError(`No se pudo generar el ejercicio: ${lastError?.message || 'error desconocido'}`);
}
