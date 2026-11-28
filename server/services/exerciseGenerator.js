import { z } from 'zod';
import OpenAI from 'openai';
import { buildCustomChallengeDefinition, evaluateSubmission } from './evaluator.js';

/**
 * Generador de ejercicios para los modos de actividad:
 *  - learning (aprendizaje): el alumno construye la lógica desde bloques "en blanco".
 *  - correction (corrección): se muestra un programa con errores que hay que arreglar.
 *
 * Todos los ejercicios usan las plantillas declarativas del evaluador
 * (condition_guard y loop_accumulator), así que se corrigen automáticamente.
 * Con OPENAI_API_KEY la IA inventa el contexto; sin ella se usa el banco local.
 */

const GUARD_BANK = [
  { varName: 'edad', threshold: 18, correctOp: '>=', trueReturn: '"ADULTO"', falseReturn: '"MENOR"',
    title: 'Control de edad', story: 'Una web solo deja registrarse a personas adultas.',
    rule: 'devuelve "ADULTO" si la edad es 18 o más, y "MENOR" en otro caso' },
  { varName: 'nota', threshold: 5, correctOp: '>=', trueReturn: '"APROBADO"', falseReturn: '"SUSPENSO"',
    title: 'Aprobado o suspenso', story: 'El instituto quiere calcular automáticamente si un examen está aprobado.',
    rule: 'devuelve "APROBADO" si la nota es 5 o más, y "SUSPENSO" en otro caso' },
  { varName: 'temperatura', threshold: 30, correctOp: '>', trueReturn: '"CALOR"', falseReturn: '"NORMAL"',
    title: 'Alerta de calor', story: 'Un termómetro inteligente avisa cuando hace demasiado calor.',
    rule: 'devuelve "CALOR" si la temperatura supera los 30 grados, y "NORMAL" en otro caso' },
  { varName: 'pin', threshold: 4321, correctOp: '==', trueReturn: '"ACCESO"', falseReturn: '"DENEGADO"',
    title: 'Cajero automático', story: 'Un cajero solo deja sacar dinero si el PIN es exactamente 4321.',
    rule: 'devuelve "ACCESO" si el pin es 4321, y "DENEGADO" en otro caso' },
  { varName: 'stock', threshold: 0, correctOp: '>', trueReturn: '"DISPONIBLE"', falseReturn: '"AGOTADO"',
    title: 'Tienda online', story: 'La tienda marca un producto como agotado cuando no quedan unidades.',
    rule: 'devuelve "DISPONIBLE" si hay más de 0 unidades, y "AGOTADO" en otro caso' },
  { varName: 'velocidad', threshold: 120, correctOp: '<=', trueReturn: '"OK"', falseReturn: '"MULTA"',
    title: 'Radar de tráfico', story: 'Un radar de autopista multa a quien supera los 120 km/h.',
    rule: 'devuelve "OK" si la velocidad es 120 o menos, y "MULTA" en otro caso' },
  { varName: 'bateria', threshold: 20, correctOp: '<', trueReturn: '"CARGAR"', falseReturn: '"OK"',
    title: 'Batería baja', story: 'El móvil avisa para cargar cuando la batería baja del 20 %.',
    rule: 'devuelve "CARGAR" si la batería es menor que 20, y "OK" en otro caso' },
  { varName: 'invitados', threshold: 50, correctOp: '<=', trueReturn: '"CABE"', falseReturn: '"LLENO"',
    title: 'Aforo de la sala', story: 'Una sala de eventos admite como máximo 50 invitados.',
    rule: 'devuelve "CABE" si hay 50 invitados o menos, y "LLENO" en otro caso' },
  { varName: 'turno', threshold: 7, correctOp: '!=', trueReturn: '"ESPERA"', falseReturn: '"PASA"',
    title: 'Turno de la carnicería', story: 'La pantalla de turnos llama al número 7.',
    rule: 'devuelve "PASA" si el turno es el 7, y "ESPERA" en cualquier otro caso' },
];

const LOOP_BANK = [
  { startVal: 1, correctCond: '<=', accumOp: '+=', title: 'Suma de 1 a n',
    story: 'Queremos sumar todos los números desde 1 hasta n (incluido).',
    rule: 'empieza en 0, recorre i desde 1 hasta n incluido y suma cada i' },
  { startVal: 0, correctCond: '<', accumOp: '+=', title: 'Suma de 0 a n-1',
    story: 'Un contador suma todos los índices de un array de n posiciones (de 0 a n-1).',
    rule: 'empieza en 0, recorre i desde 0 mientras sea menor que n y suma cada i' },
  { startVal: 2, correctCond: '<=', accumOp: '+=', title: 'Suma desde 2',
    story: 'Un juego suma los puntos de cada nivel, empezando en el nivel 2 hasta el nivel n.',
    rule: 'empieza en 0, recorre i desde 2 hasta n incluido y suma cada i' },
  { startVal: 1, correctCond: '<=', accumOp: '-=', title: 'Restar de 1 a n',
    story: 'Un monedero empieza vacío y va restando 1, 2, 3... hasta n.',
    rule: 'empieza en 0, recorre i desde 1 hasta n incluido y resta cada i' },
  { startVal: 1, correctCond: '<', accumOp: '=', title: 'Último valor visitado',
    story: 'Queremos guardar el último número que recorre el bucle antes de llegar a n.',
    rule: 'empieza en 0, recorre i desde 1 mientras sea menor que n y guarda (=) cada i' },
];

const OP_TEXT = { '==': 'igual a', '!=': 'distinto de', '>=': 'mayor o igual que', '<=': 'menor o igual que', '>': 'mayor que', '<': 'menor que' };

function pick(list, rand) {
  return list[Math.floor(rand() * list.length) % list.length];
}

function wrongOp(correctOp, rand) {
  const options = ['=', '==', '!=', '>=', '<=', '>', '<'].filter((op) => op !== correctOp);
  // En corrección, '=' (asignación) es el error clásico: se elige con más frecuencia
  return rand() < 0.4 ? '=' : pick(options.filter((op) => op !== '='), rand);
}

function setBlockField(def, key, value) {
  for (const block of def.initialBlocks) {
    if (block.fields?.[key]) block.fields[key].value = value;
  }
}

/**
 * Garantiza que el estado inicial NO resuelva el ejercicio: prueba valores
 * alternativos para el campo indicado hasta que el evaluador lo marque como fallo.
 */
function ensureInitialFails(def, key, candidates) {
  if (!evaluateSubmission(def, def.initialBlocks).passed) return def;
  for (const value of candidates) {
    setBlockField(def, key, value);
    if (!evaluateSubmission(def, def.initialBlocks).passed) {
      if (key === 'op') def.evalSpec.initialOp = value;
      if (key === 'cond') def.evalSpec.initialCond = value;
      return def;
    }
  }
  throw new Error(`No se pudo generar un estado inicial con errores para "${def.title}".`);
}

function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function guardDefinition(item, mode, difficulty, rand) {
  const evalSpec = {
    templateType: 'condition_guard',
    varName: item.varName,
    threshold: item.threshold,
    correctOp: item.correctOp,
    initialOp: mode === 'learning' ? pick(['==', '!=', '>=', '<=', '>', '<'].filter((o) => o !== item.correctOp), rand) : wrongOp(item.correctOp, rand),
    trueReturn: item.trueReturn,
    falseReturn: item.falseReturn,
  };

  const description =
    mode === 'learning'
      ? `${item.story} Construye con los bloques una función que ${item.rule}. Elige el operador de comparación y qué valor devuelve cada rama.`
      : `${item.story} Este programa debería hacer que ${item.rule}, pero tiene errores. Encuéntralos y corrígelos.`;

  const def = buildCustomChallengeDefinition({
    title: `${mode === 'learning' ? 'Aprende' : 'Corrige'}: ${item.title}`,
    subtitle: mode === 'learning' ? 'Construye la condición' : 'Encuentra el error en el if',
    concept: 'Condicionales if / else',
    difficulty,
    description,
    goalSummary: `Compara ${item.varName} con ${item.threshold} usando "${OP_TEXT[item.correctOp]}".`,
    evalSpec,
  });

  // Aprendizaje (o corrección avanzada): las ramas empiezan intercambiadas
  if (mode === 'learning' || difficulty === 'Avanzado') {
    for (const block of def.initialBlocks) {
      if (block.fields?.trueMsg) block.fields.trueMsg.value = item.falseReturn;
      if (block.fields?.falseMsg) block.fields.falseMsg.value = item.trueReturn;
    }
  }
  return ensureInitialFails(def, 'op', ['=', '==', '!=', '>=', '<=', '>', '<'].filter((o) => o !== item.correctOp));
}

function loopDefinition(item, mode, difficulty, rand) {
  const evalSpec = {
    templateType: 'loop_accumulator',
    startVal: item.startVal,
    correctCond: item.correctCond,
    initialCond: pick(['<=', '<', '!=', '>'].filter((c) => c !== item.correctCond), rand),
    accumOp: item.accumOp,
  };

  const description =
    mode === 'learning'
      ? `${item.story} Configura los bloques del bucle for: ${item.rule}.`
      : `${item.story} El bucle debería ${item.rule}, pero el resultado no es correcto. Corrige los errores.`;

  const def = buildCustomChallengeDefinition({
    title: `${mode === 'learning' ? 'Aprende' : 'Corrige'}: ${item.title}`,
    subtitle: mode === 'learning' ? 'Construye el bucle for' : 'Encuentra el error en el bucle',
    concept: 'Bucles for y acumuladores',
    difficulty,
    description,
    goalSummary: `Recorre desde ${item.startVal} ${item.correctCond === '<=' ? 'hasta n incluido' : 'mientras i < n'} y acumula con "${item.accumOp}".`,
    evalSpec,
  });

  const setField = (key, value) => setBlockField(def, key, value);

  if (mode === 'learning') {
    setField('initSuma', '1');
    setField('start', String(item.startVal === 0 ? 1 : 0));
    setField('step', 'i += 2');
    setField('accum', item.accumOp === '=' ? '+=' : '=');
  } else if (difficulty === 'Avanzado') {
    setField('initSuma', '1');
  }
  return ensureInitialFails(def, 'cond', ['>', '<=', '<', '!='].filter((c) => c !== item.correctCond));
}

const openAiContextSchema = z.object({
  title: z.string().min(3).max(60),
  story: z.string().min(10).max(300),
  varName: z.string().regex(/^[a-z_][a-z0-9_]{1,20}$/),
  threshold: z.number().int().min(-1000).max(100000),
  correctOp: z.enum(['==', '!=', '>=', '<=', '>', '<']),
  trueReturn: z.string().regex(/^"[A-Z_ ]{2,16}"$/),
  falseReturn: z.string().regex(/^"[A-Z_ ]{2,16}"$/),
});

async function guardContextFromOpenAI(topic) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;
  try {
    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.create(
      {
        model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
        temperature: 0.9,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Eres un profesor de programación en C para principiantes. Inventa un contexto cotidiano para un ejercicio de if/else que compara una variable entera con un umbral. Responde SOLO JSON con: title (máx 40 caracteres), story (1 frase en español), varName (minúsculas, sin tildes), threshold (entero), correctOp (uno de == != >= <= > <), trueReturn y falseReturn (palabras en MAYÚSCULAS entre comillas dobles, p.ej. "\\"APROBADO\\"").',
          },
          { role: 'user', content: topic ? `Tema: ${topic}` : 'Tema libre.' },
        ],
      },
      { timeout: 15000 }
    );
    const parsed = openAiContextSchema.parse(JSON.parse(completion.choices[0].message.content));
    if (parsed.trueReturn === parsed.falseReturn) return null;
    return {
      ...parsed,
      rule: `devuelve ${parsed.trueReturn} si ${parsed.varName} es ${OP_TEXT[parsed.correctOp]} ${parsed.threshold}, y ${parsed.falseReturn} en otro caso`,
    };
  } catch (err) {
    console.warn('[Generador] OpenAI no disponible, usando banco local:', err.message);
    return null;
  }
}

/**
 * Genera la definición completa de un ejercicio listo para guardar.
 * @param {{ mode?: 'learning'|'correction', templateType?: 'condition_guard'|'loop_accumulator',
 *           difficulty?: string, topic?: string, seed?: number, useAi?: boolean }} opts
 */
export async function generateExercise(opts = {}) {
  const mode = opts.mode === 'learning' ? 'learning' : 'correction';
  const difficulty = ['Básico', 'Intermedio', 'Avanzado'].includes(opts.difficulty) ? opts.difficulty : 'Básico';
  const rand = opts.seed !== undefined ? seededRandom(opts.seed) : Math.random;
  const templateType = opts.templateType || (rand() < 0.6 ? 'condition_guard' : 'loop_accumulator');

  let aiGenerated = false;
  let def;
  if (templateType === 'condition_guard') {
    let item = opts.useAi === false ? null : await guardContextFromOpenAI(opts.topic);
    if (item) aiGenerated = true;
    else item = pick(GUARD_BANK, rand);
    def = guardDefinition(item, mode, difficulty, rand);
  } else {
    def = loopDefinition(pick(LOOP_BANK, rand), mode, difficulty, rand);
  }

  return { ...def, mode, aiGenerated, generatedBy: aiGenerated ? 'openai' : 'banco' };
}

/** Bloques de la solución correcta (para tests y para verificar ejercicios generados). */
export function buildSolutionBlocks(def) {
  const spec = def.evalSpec;
  return def.initialBlocks.map((block) => {
    const b = structuredClone(block);
    const set = (key, value) => {
      if (b.fields?.[key]) b.fields[key].value = value;
    };
    if (spec.templateType === 'condition_guard') {
      set('op', spec.correctOp);
      set('trueMsg', spec.trueReturn);
      set('falseMsg', spec.falseReturn);
    } else {
      set('initSuma', '0');
      set('start', String(spec.startVal));
      set('cond', spec.correctCond);
      set('step', 'i++');
      set('accum', spec.accumOp);
    }
    return b;
  });
}

export const EXERCISE_BANK_SIZE = { condition_guard: GUARD_BANK.length, loop_accumulator: LOOP_BANK.length };
