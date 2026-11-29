import OpenAI from 'openai';
import { ERROR_CONCEPTS, ERROR_LABELS } from './evaluator.js';
import { uiLanguageName } from './uiLanguages.js';

let openaiClient = null;
let cachedApiKey = null;

function getOpenAIClient() {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!openaiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

const DRILL_TOPICS_BY_ERROR = {
  assignment_in_if: {
    title: 'Refuerzo: == frente a = en condiciones',
    concept: 'Comparación lógica vs asignación',
    difficulty: 'Básico',
    description:
      'Micro-reto de 5 minutos para distinguir asignación (=) de comparación (==) dentro de un condicional if.',
  },
  off_by_one: {
    title: 'Refuerzo: Límites exactos en bucles for',
    concept: 'Límites de bucles (off-by-one)',
    difficulty: 'Básico',
    description:
      'Micro-reto guiado para verificar cuándo usar < frente a <= sin perder la última iteración.',
  },
  wrong_init: {
    title: 'Refuerzo: Inicialización limpia de acumuladores',
    concept: 'Inicialización de variables en C',
    difficulty: 'Básico',
    description:
      'Micro-reto enfocado en inicializar correctamente acumuladores y máximos antes de entrar al bucle.',
  },
  uninitialized_var: {
    title: 'Refuerzo: Memoria sin inicializar en C',
    concept: 'Inicialización de variables en C',
    difficulty: 'Básico',
    description:
      'Micro-reto para detectar valores basura en la pila e inicializar variables con un valor seguro.',
  },
  array_oob: {
    title: 'Refuerzo: Índices válidos en arrays',
    concept: 'Límites de arrays en memoria',
    difficulty: 'Intermedio',
    description:
      'Micro-reto para recorrer un array desde 0 hasta N - 1 sin invadir memoria adyacente.',
  },
  pointer_deref: {
    title: 'Refuerzo: Punteros * y direcciones &',
    concept: 'Desreferenciación de punteros en C',
    difficulty: 'Intermedio',
    description:
      'Micro-reto paso a paso sobre intercambio de valores mediante punteros y variable temporal.',
  },
  infinite_loop: {
    title: 'Refuerzo: Condición de parada en bucles',
    concept: 'Control de flujo en bucles',
    difficulty: 'Básico',
    description:
      'Micro-reto para alinear valor inicial, condición de salida e incremento del contador.',
  },
  wrong_comparator: {
    title: 'Refuerzo: Operadores relacionales',
    concept: 'Operadores de comparación',
    difficulty: 'Básico',
    description:
      'Micro-reto para elegir el operador relacional adecuado en casos límite.',
  },
};

function defaultDrillForError(topErrorTag) {
  if (topErrorTag && DRILL_TOPICS_BY_ERROR[topErrorTag]) {
    return { ...DRILL_TOPICS_BY_ERROR[topErrorTag], language: 'c', mode: 'correction' };
  }
  return {
    title: 'Refuerzo de lógica y traza en C',
    concept: 'Traza paso a paso',
    difficulty: 'Básico',
    language: 'c',
    mode: 'learning',
    description:
      'Micro-reto de consolidación para practicar lectura de condiciones, bucles y estado de variables.',
  };
}

function buildBoardExample(errorTag) {
  switch (errorTag) {
    case 'assignment_in_if':
      return 'if (codigo = 1234)  // asigna 1234 (siempre verdadero) vs if (codigo == 1234)';
    case 'off_by_one':
      return 'for (int i = 1; i < n; i++)  // con n=5 llega a 4 vs i <= n';
    case 'array_oob':
      return 'int notas[5]; notas[5] = 10; // índice válido: 0..4';
    case 'pointer_deref':
      return 'int temp = *a; *a = *b; *b = temp; // sin * solo copias direcciones';
    case 'wrong_init':
    case 'uninitialized_var':
      return 'int maximo = notas[0]; // nunca int maximo; sin valor seguro';
    default:
      return 'Traza en pizarra con n = 0, n = 1 y n = 5 antes de tocar código.';
  }
}

export function buildLocalClassPlan({ classroom, students = [], errorRadar = [], challenges = [] }) {
  const totalStudents = students.length;
  const reasoningStudents = students.filter((s) => s.behaviorStatus === 'reasoning');
  const stuckStudents = students.filter((s) => s.behaviorStatus === 'stuck');
  const guessingStudents = students.filter((s) => s.behaviorStatus === 'guessing');

  const needsSupport = [...guessingStudents, ...stuckStudents].map((s) => ({
    id: s.id,
    name: s.name,
    status: s.behaviorStatus,
    errorTag: s.lastErrorTag || null,
    errorLabel: s.lastErrorTag ? ERROR_LABELS[s.lastErrorTag] || s.lastErrorTag : 'Bloqueo general',
  }));

  const readyForExtension = reasoningStudents
    .filter((s) => Number(s.completedChallenges || 0) >= Math.max(1, Math.floor((challenges.length || 4) / 2)))
    .slice(0, 6)
    .map((s) => ({
      id: s.id,
      name: s.name,
      completedChallenges: Number(s.completedChallenges || 0),
    }));

  const topBlockers = errorRadar.slice(0, 3).map((item) => {
    const affectedStudents = Number(item.affectedStudents || 0);
    const pct = totalStudents > 0 ? Math.min(100, Math.round((affectedStudents / totalStudents) * 100)) : 0;
    return {
      errorTag: item.errorTag,
      label: item.label || ERROR_LABELS[item.errorTag] || item.errorTag,
      concept: item.concept || ERROR_CONCEPTS[item.errorTag] || 'Lógica de programación',
      affectedStudents,
      affectedPercent: pct,
      occurrences: Number(item.count || 0),
      boardExample: buildBoardExample(item.errorTag),
    };
  });

  const primaryBlocker = topBlockers[0] || null;
  const drillBase = defaultDrillForError(primaryBlocker?.errorTag);

  const avgCompletion =
    totalStudents > 0
      ? Math.round(
          (students.reduce((acc, s) => acc + Number(s.completedChallenges || 0), 0) /
            (totalStudents * Math.max(1, challenges.length || 1))) *
            100
        )
      : 0;

  const summary = primaryBlocker
    ? `En ${classroom?.name || 'tu clase'} (${totalStudents} alumnos, ${avgCompletion}% de avance), el principal freno es "${primaryBlocker.label}" (${primaryBlocker.affectedPercent}% afectados). Hay ${needsSupport.length} alumno(s) que requieren intervención al inicio de la sesión.`
    : `En ${classroom?.name || 'tu clase'} (${totalStudents} alumnos, ${avgCompletion}% de avance) no hay bloqueos críticos acumulados. Conviene consolidar casos límite y lanzar un reto de extensión.`;

  const tenMinuteWarmup = primaryBlocker
    ? [
        {
          minutes: '0–3 min',
          title: 'Diagnóstico visual sin código',
          action: `Proyecta en pizarra el patrón "${primaryBlocker.label}" (${primaryBlocker.boardExample}) y pide a la clase predecir la salida antes de ejecutar nada.`,
        },
        {
          minutes: '3–7 min',
          title: 'Traza guiada en memoria',
          action: `Haz una tabla de variables paso a paso con un caso límite para desmontar el error conceptual en "${primaryBlocker.concept}".`,
        },
        {
          minutes: '7–10 min',
          title: 'Micro-práctica focalizada',
          action: `Mientras ${needsSupport.length || 'los'} alumno(s) con bloqueo resuelven el micro-reto de refuerzo contigo, el grupo en verde inicia la variante de extensión.`,
        },
      ]
    : [
        {
          minutes: '0–3 min',
          title: 'Recapitulación rápida',
          action: 'Repasa en 3 minutos los conceptos ya superados por el grupo y recoge dudas puntuales.',
        },
        {
          minutes: '3–7 min',
          title: 'Caso límite en pizarra',
          action: 'Plantea una entrada extrema (n = 0 o array de 1 elemento) para validar robustez.',
        },
        {
          minutes: '7–10 min',
          title: 'Arranque autónomo',
          action: 'Lanza el siguiente ejercicio práctico con el tutor en modo socrático.',
        },
      ];

  return {
    summary,
    metrics: {
      totalStudents,
      avgCompletion,
      reasoning: reasoningStudents.length,
      stuck: stuckStudents.length,
      guessing: guessingStudents.length,
    },
    topBlockers,
    tenMinuteWarmup,
    interventionGroups: {
      needsSupport,
      readyForExtension,
    },
    suggestedDrill: {
      ...drillBase,
      targetStudentIds: needsSupport.map((s) => s.id),
    },
  };
}

export async function generateTomorrowClassPlan({
  classroom,
  students = [],
  errorRadar = [],
  challenges = [],
  uiLanguage = 'es',
}) {
  const localPlan = buildLocalClassPlan({ classroom, students, errorRadar, challenges });
  const client = getOpenAIClient();
  if (!client) {
    return { plan: localPlan, aiMode: 'demo' };
  }

  try {
    const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
    const systemPrompt = [
      'Eres un copiloto pedagógico para profesores de programación (C, Java, Python).',
      `Responde SIEMPRE en ${uiLanguageName(uiLanguage)} y en JSON válido con esta estructura exacta:`,
      '{ "summary": string, "tenMinuteWarmup": [{ "minutes": string, "title": string, "action": string }], "suggestedDrillTitle": string, "suggestedDrillDescription": string }',
      'Sé concreto, práctico y accionable para los primeros 10 minutos de la clase de mañana.',
    ].join('\n');

    const userPrompt = JSON.stringify({
      classroom: classroom?.name || 'Clase',
      metrics: localPlan.metrics,
      topBlockers: localPlan.topBlockers,
      needsSupportCount: localPlan.interventionGroups.needsSupport.length,
      readyForExtensionCount: localPlan.interventionGroups.readyForExtension.length,
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    let completion;
    try {
      completion = await client.chat.completions.create(
        {
          model,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        },
        { signal: controller.signal }
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const parsed = JSON.parse(completion.choices?.[0]?.message?.content || '{}');
    const merged = {
      ...localPlan,
      summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : localPlan.summary,
      tenMinuteWarmup:
        Array.isArray(parsed.tenMinuteWarmup) && parsed.tenMinuteWarmup.length >= 2
          ? parsed.tenMinuteWarmup.slice(0, 4).map((step) => ({
              minutes: String(step.minutes || ''),
              title: String(step.title || ''),
              action: String(step.action || ''),
            }))
          : localPlan.tenMinuteWarmup,
      suggestedDrill: {
        ...localPlan.suggestedDrill,
        title:
          typeof parsed.suggestedDrillTitle === 'string' && parsed.suggestedDrillTitle.trim()
            ? parsed.suggestedDrillTitle.trim().slice(0, 120)
            : localPlan.suggestedDrill.title,
        description:
          typeof parsed.suggestedDrillDescription === 'string' && parsed.suggestedDrillDescription.trim()
            ? parsed.suggestedDrillDescription.trim().slice(0, 500)
            : localPlan.suggestedDrill.description,
      },
    };
    return { plan: merged, aiMode: 'openai' };
  } catch (err) {
    console.warn('[ClassAdvisor] Fallo OpenAI, usando plan local:', err.message);
    return { plan: localPlan, aiMode: 'demo' };
  }
}
