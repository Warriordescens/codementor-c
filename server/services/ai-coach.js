import OpenAI from 'openai';
import { getLanguage } from './languages.js';
import { uiLanguageName } from './uiLanguages.js';
import {
  evaluateSubmission,
  ERROR_CONCEPTS,
  ERROR_LABELS,
} from './evaluator.js';

let openaiClient = null;
let cachedApiKey = null;

export function getAiMode() {
  return (process.env.OPENAI_API_KEY || '').trim() ? 'openai' : 'demo';
}

function getOpenAIClient() {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!openaiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

const PEDAGOGY_GUIDELINES = {
  analogies:
    'Modo ANALOGÍAS VISUALES: explica los conceptos de C usando metáforas cotidianas concretas (guardias de puerta, cajas etiquetadas, termómetros, vagones numerados, pizarras sin borrar). Conecta la analogía directamente con lo que ocurre en su código.',
  socratic:
    'Modo SOCRÁTICO PASO A PASO: haz preguntas breves y guiadas para que el propio alumno trace su código con un valor de prueba concreto y descubra el fallo por sí mismo.',
  c_memory:
    'Modo ENFOQUE MEMORIA C: explica lo que ocurre en la memoria y en el procesador de C (expresiones numéricas donde 0 es falso y distinto de 0 es verdadero, pila sin inicializar con basura residual, aritmética de direcciones contiguas en arrays).',
};

const DEMO_RESPONSES = {
  assignment_in_if: {
    analogies: {
      reply:
        'Imagina a un guardia de seguridad que, en lugar de mirar la tarjeta del visitante para comprobarla, le pega una etiqueta nueva encima que dice "1234" y luego lee su propia etiqueta. ¡Así dejará pasar a cualquiera! Mira el símbolo dentro de tu condición: ¿estás preguntando si coincide o estás sobrescribiendo el valor?',
      suggestedQuestion: '¿Qué diferencia hay entre darle un valor a una caja y comprobar qué tiene dentro?',
    },
    socratic: {
      reply:
        'Hagamos una traza con `codigo = 0`: al llegar a tu `if`, fíjate bien en el operador que hay entre `codigo` y `1234`. En C, ese símbolo modifica la variable en vez de compararla y devuelve el número asignado. Si devuelve 1234 (distinto de cero), ¿por qué rama entra el `if`?',
      suggestedQuestion: '¿Qué operador de dos caracteres usa C para comparar igualdad sin modificar la variable?',
    },
    c_memory: {
      reply:
        'En C no existe un tipo booleano estricto en el `if`: cualquier valor distinto de `0` se evalúa como verdadero. Al escribir una asignación simple dentro del paréntesis, se escribe `1234` en la dirección de memoria de `codigo` y la expresión entera devuelve `1234` (verdadero). ¿Qué operador lee la memoria sin escribir en ella?',
      suggestedQuestion: '¿Por qué en C una expresión que vale 1234 hace que el if siempre sea verdadero?',
    },
  },
  inverted_branches: {
    analogies: {
      reply:
        'El guardia ya está revisando correctamente la tarjeta, pero parece que tiene los carteles de "Pase" y "Alto" colgados en las puertas equivocadas. Revisa qué mensaje sale cuando la condición se cumple y cuál sale cuando NO se cumple.',
      suggestedQuestion: 'Si `codigo` SÍ coincide con 1234, ¿qué mensaje debería devolver la primera rama?',
    },
    socratic: {
      reply:
        'Tu comparación en el `if` ya distingue bien cuándo `codigo` es 1234 y cuándo no. Ahora sigue el flujo paso a paso con `codigo = 1234`: entras en la primera rama y ejecutas el primer `return`. ¿Coincide ese texto con lo que espera el reto?',
      suggestedQuestion: '¿Qué devuelve tu función actualmente cuando la condición del if es falsa?',
    },
    c_memory: {
      reply:
        'La expresión condicional evalúa correctamente a `1` (verdadero) solo para `1234` y `0` (falso) en el resto. Sin embargo, los punteros a cadenas literales devueltos en las ramas `if` y `else` no corresponden con el resultado booleano. Comprueba qué cadena retorna cada bloque.',
      suggestedQuestion: '¿Qué bloque se ejecuta cuando la expresión del if evalúa a 0?',
    },
  },
  wrong_comparator: {
    analogies: {
      reply:
        'Tu cerradura actual no está comprobando la llave exacta: deja pasar llaves que no corresponden (o rechaza precisamente la correcta). Piensa en qué relación exacta debe cumplirse entre el valor que llega y el objetivo del reto.',
      suggestedQuestion: 'Prueba mentalmente con `9999` y con `1234`: ¿deberían entrar por la misma rama?',
    },
    socratic: {
      reply:
        'Toma uno de los casos de prueba que fallaron y evalúa manualmente tu condición con ese dato. ¿Da verdadero cuando debería dar falso, o al revés? Observa el operador relacional que elegiste.',
      suggestedQuestion: '¿Qué resultado da tu condición actual cuando pruebas con el caso límite que falló?',
    },
    c_memory: {
      reply:
        'El operador relacional actual produce `1` o `0` para un conjunto de valores distinto al que exige la especificación. Revisa el signo de la comparación en la cabecera condicional y comprueba los casos borde.',
      suggestedQuestion: '¿Para qué valores exactos debería evaluar a 1 tu expresión condicional?',
    },
  },
  block_order: {
    analogies: {
      reply:
        'Es como intentar guardar la compra dentro de la nevera después de haber cerrado la puerta, o abrir un paraguas dentro de casa y cerrarlo al salir a la lluvia. Revisa el orden de los bloques de arriba hacia abajo: ¿están las llaves `{` y `}` envolviendo las acciones correctas?',
      suggestedQuestion: '¿Qué bloque debe ejecutarse antes que ningún otro para preparar la estructura?',
    },
    socratic: {
      reply:
        'Fíjate en cómo lee el compilador de C: estrictamente de arriba hacia abajo. Sigue tus bloques línea por línea y pregúntate: ¿cada instrucción está dentro de las llaves donde realmente debe ejecutarse y el `return` está en su sitio?',
      suggestedQuestion: '¿En qué orden deben aparecer la apertura, el cuerpo y el cierre de llaves?',
    },
    c_memory: {
      reply:
        'El ámbito léxico (scope) en C se define por el orden de llaves `{ ... }` y las declaraciones previas. Si una variable se usa antes de declararse o un `return` corta el flujo antes de tiempo, el código no compila o termina prematuramente. Reordena los bloques respetando la jerarquía.',
      suggestedQuestion: '¿Qué ocurre si un bloque de cierre `}` aparece antes del cuerpo del bucle o del if?',
    },
  },
  off_by_one: {
    analogies: {
      reply:
        'Imagina una escalera de 5 peldaños numerados del 1 al 5: si decides subir "mientras el peldaño sea menor que 5", ¡te detienes en el cuarto peldaño y nunca pisas el último! Comprueba si tu bucle incluye el último elemento necesario.',
      suggestedQuestion: 'Cuando `n = 5`, ¿cuál es el último valor de `i` que realmente entra en tu bucle?',
    },
    socratic: {
      reply:
        'Haz una pequeña tabla en papel con `n = 5`: apunta cada valor que toma `i` y cuánto vale el resultado en cada vuelta. Al llegar al último valor esperado, evalúa tu condición del `for`: ¿entra o se sale justo una vuelta antes?',
      suggestedQuestion: '¿Qué pasa exactamente en tu condición cuando `i` alcanza el límite final?',
    },
    c_memory: {
      reply:
        'En un `for (init; cond; paso)`, C evalúa `cond` ANTES de cada iteración. Si la desigualdad es estricta donde debería ser inclusiva (o el límite termina un índice antes del último elemento válido), la iteración final jamás se ejecuta en la CPU.',
      suggestedQuestion: '¿Cuántas iteraciones exactas ejecuta tu bucle cuando `n = 5`?',
    },
  },
  infinite_loop: {
    analogies: {
      reply:
        'Tu contador es como alguien intentando llegar al piso 5 mientras baja escaleras hacia el sótano: ¡cada paso lo aleja más de la meta! Observa el punto de inicio, la condición para seguir y la dirección del paso.',
      suggestedQuestion: 'Después de la primera vuelta del bucle, ¿`i` está más cerca o más lejos de cumplir la parada?',
    },
    socratic: {
      reply:
        'Traza las 3 primeras vueltas con `n = 5`: apunta cuánto vale `i` al inicio, tras la vuelta 1, tras la vuelta 2 y tras la vuelta 3. ¿Llegará `i` alguna vez a hacer falsa la condición del bucle?',
      suggestedQuestion: '¿Qué combinación de inicio, condición y paso garantiza que `i` avance hacia el final?',
    },
    c_memory: {
      reply:
        'La condición del `for` permanece verdadera indefinidamente porque la variable de control `i` nunca cruza el umbral de salida (en C real acabaría desbordando el entero con signo tras miles de millones de ciclos). Verifica el sentido del incremento y la comparación.',
      suggestedQuestion: '¿Hacia qué dirección está cambiando `i` en cada iteración?',
    },
  },
  wrong_init: {
    analogies: {
      reply:
        'Antes de empezar a contar monedas en una hucha, la hucha debe estar vacía; si ya tenía monedas dentro, el total saldrá inflado. Revisa con qué valor está arrancando tu variable antes del bucle.',
      suggestedQuestion: 'Si `n = 0` y el bucle no da ninguna vuelta, ¿qué valor debería tener `suma` al principio?',
    },
    socratic: {
      reply:
        'Prueba el caso límite `n = 0`: el bucle no debería dar ninguna vuelta y la función devolverá directamente el valor inicial de `suma`. ¿Qué devuelve ahora mismo y cuál debería ser el elemento neutro de la suma?',
      suggestedQuestion: '¿Cuál es el único valor inicial que no altera el resultado al sumarle los números de 1 a n?',
    },
    c_memory: {
      reply:
        'Al reservar el entero `suma` en el stack, su valor inicial determina el estado base del acumulador. Cualquier valor distinto del neutro aditivo (`0`) introduce un desplazamiento constante en todas las salidas.',
      suggestedQuestion: '¿Cuánto se desvía tu resultado respecto al esperado en `n = 5` y `n = 0`?',
    },
  },
  wrong_accumulator: {
    analogies: {
      reply:
        'En lugar de ir echando cada nueva pieza en la mochila junto a las anteriores, estás vaciando la mochila (o sacando piezas) en cada paso. Mira la operación que haces dentro del bucle con `suma` e `i`.',
      suggestedQuestion: 'Si `suma` vale 3 y llega `i = 3`, ¿qué operación hace que el nuevo total sea 6?',
    },
    socratic: {
      reply:
        'Observa el bloque dentro del `for` con `n = 5`: tras pasar por `i = 1, 2, 3`, ¿se está conservando lo acumulado en las vueltas anteriores o se está borrando/restando?',
      suggestedQuestion: '¿Qué diferencia hay entre `suma = i` y acumular `i` sobre lo que ya tenía `suma`?',
    },
    c_memory: {
      reply:
        'La instrucción dentro del cuerpo del bucle sobrescribe o decrementa el contenido de `suma` en memoria en lugar de sumar su valor actual más `i`. Revisa el operador compuesto de asignación.',
      suggestedQuestion: '¿Qué valor queda almacenado en `suma` justo después de la última iteración?',
    },
  },
  uninitialized_var: {
    analogies: {
      reply:
        'En C, declarar una variable sin darle valor es como alquilar una taquilla en el gimnasio y asumir que está vacía: ¡en realidad puede contener cosas olvidadas del usuario anterior! Si comparas las notas contra ese "valor fantasma" gigante, ninguna nota le ganará.',
      suggestedQuestion: '¿Qué valor real y seguro podrías guardar en `maximo` antes de empezar a comparar?',
    },
    socratic: {
      reply:
        'Mira la primera línea de tu función: declaraste `maximo`, pero nunca le diste un valor inicial. En C eso no se pone a cero automáticamente. ¿Qué crees que pasa la primera vez que comparas `notas[i] > maximo` si `maximo` tiene basura aleatoria?',
      suggestedQuestion: '¿De dónde puedes sacar un valor inicial que seguro forme parte de las notas?',
    },
    c_memory: {
      reply:
        'En C, las variables locales viven en el *stack* y el compilador NO limpia esos bytes al reservarlos: conservan los bits residuales de llamadas anteriores (por ejemplo `32767`). Leer una variable sin inicializar provoca *Undefined Behavior*. Debes escribir un valor válido en ella antes de leerla.',
      suggestedQuestion: '¿Por qué inicializar con un elemento del propio array evita depender del stack o del signo de los datos?',
    },
  },
  array_bounds: {
    analogies: {
      reply:
        'Piensa en un edificio de 5 taquillas numeradas del 0 al 4. Si intentas abrir la taquilla número 5, ¡estás rompiendo la pared y metiéndote en el pasillo del vecino! Revisa cuál es el último índice válido de `notas[5]`.',
      suggestedQuestion: 'Si un array en C tiene 5 elementos y empieza en 0, ¿cuál es el índice del último elemento?',
    },
    socratic: {
      reply:
        'Cuenta con los dedos los 5 índices de `notas[5]`: 0, 1, 2, 3, 4. Ahora mira tu condición del bucle `for`: cuando `i` vale 5, ¿la condición sigue siendo verdadera y trata de leer `notas[5]`?',
      suggestedQuestion: '¿Cómo puedes escribir la condición del bucle para que el último índice visitado sea exactamente 4?',
    },
    c_memory: {
      reply:
        'En C, `int notas[5]` reserva 5 enteros contiguos en las posiciones `notas[0]` a `notas[4]`. C NO comprueba límites en tiempo de ejecución: acceder a `notas[5]` lee 4 bytes fuera del bloque asignado (buffer over-read / *Undefined Behavior*). Ajusta el límite superior del `for`.',
      suggestedQuestion: '¿Qué índice se intenta leer en la última vuelta de tu bucle actual?',
    },
  },
  zero_init_negatives: {
    analogies: {
      reply:
        'Imagina que buscas la temperatura más alta de un día polar con registros `{-5, -2, -9, -1, -4}`. Si empiezas anotando `0°C` en tu libreta como récord a batir, ¡ninguna temperatura negativa superará al 0 y responderás un número que nunca ocurrió!',
      suggestedQuestion: 'En lugar de inventar el 0, ¿qué dato que YA existe dentro del array sirve como primer candidato?',
    },
    socratic: {
      reply:
        'Tu solución ya pasa las notas positivas y respeta la memoria, ¡genial avance! Ahora prueba mentalmente el caso `{-5, -2, -9, -1, -4}`: si `maximo` empieza en `0`, ¿alguna vez se cumple `notas[i] > maximo`?',
      suggestedQuestion: '¿Qué valor inicial funciona tanto si todas las notas son positivas como si todas son negativas?',
    },
    c_memory: {
      reply:
        'El literal `0` funciona solo cuando el dominio incluye valores `>= 0`. Con enteros negativos en complemento a dos, ningún elemento cumple `notas[i] > 0`, dejando intacto el `0` inicial. Inicializa `maximo` leyendo directamente una posición válida ya almacenada en el array.',
      suggestedQuestion: '¿Qué posición del array siempre existe para inicializar `maximo` antes del bucle?',
    },
  },
  high_init_bias: {
    analogies: {
      reply:
        'Empezar el récord en 100 es como decir "el jugador más alto mide al menos 3 metros": ninguno de los jugadores reales lo supera y acabas respondiendo 3 metros aunque nadie mida eso. ¿Qué candidato real tienes ya a mano dentro del array?',
      suggestedQuestion: '¿Por qué inventar una constante fija falla cuando los datos están por debajo de ella?',
    },
    socratic: {
      reply:
        'Si las notas son `{4, 8, 6, 9, 5}` y `maximo` empieza en `100`, ¿se cumple alguna vez `notas[i] > 100`? ¿Con qué elemento existente del array podrías arrancar para no asumir ningún tope?',
      suggestedQuestion: '¿Cuál es el primer elemento disponible dentro de `notas` antes de recorrer el resto?',
    },
    c_memory: {
      reply:
        'Asignar una constante arbitraria (`100`) desacopla el estado inicial de los valores reales en memoria del array `notas`. Si todos los enteros almacenados son `< 100`, la rama de actualización jamás escribe en `maximo`.',
      suggestedQuestion: '¿Qué ventaja tiene inicializar `maximo` con un valor real leído del propio array?',
    },
  },
  pointer_no_deref: {
    analogies: {
      reply:
        'Imagina que `a` y `b` son dos papelitos con la dirección postal de dos casas. Si intercambias los papelitos en tu mano sin ir a las casas, ¡los muebles dentro de cada casa siguen exactamente en el mismo sitio! ¿Qué símbolo en C te permite entrar dentro de la casa a la que apunta la dirección?',
      suggestedQuestion: '¿Qué diferencia hay entre cambiar el papel con la dirección (`a`) y cambiar lo que hay dentro de esa dirección (`*a`)?',
    },
    socratic: {
      reply:
        'Observa qué ocurre cuando ejecutas tus bloques con `x = 10, y = 25`: al terminar la función, `x` sigue valiendo `10` y `y` sigue valiendo `25`. En C los punteros se pasan por valor como copias locales. ¿Qué operador debes poner delante de `a` y `b` para leer y escribir la memoria original?',
      suggestedQuestion: '¿Dónde te falta el operador `*` para acceder al contenido real en memoria?',
    },
    c_memory: {
      reply:
        'En el *stack* de `intercambiar(int *a, int *b)`, `a` y `b` son variables locales que almacenan direcciones de memoria (`&x` y `&y`). Modificar `a` o `b` sin desreferenciar solo cambia esas copias locales que se destruyen al retornar; necesitas el operador de indirección `*` para leer y escribir los enteros en las direcciones apuntadas.',
      suggestedQuestion: '¿Qué almacena `a` frente a qué valor devuelve `*a` en memoria?',
    },
  },
  swap_overwrite: {
    analogies: {
      reply:
        'Piensa en dos vasos: uno con zumo y otro con agua. Si viertes el agua directamente sobre el zumo sin haber vaciado antes uno en un vaso auxiliar (o si luego copias el mismo líquido al segundo vaso), ¡acabas con dos vasos iguales y pierdes el sabor original! Revisa en qué orden usas el vaso temporal `temp`.',
      suggestedQuestion: 'Después de sobrescribir el primer destino, ¿de dónde debes recuperar el valor original que guardaste al principio?',
    },
    socratic: {
      reply:
        'Traza tus tres líneas con `x = 10, y = 25`: anota cuánto vale `temp`, cuánto vale `*a` y cuánto vale `*b` después de cada paso. ¿En qué línea se pierde uno de los dos números originales y acaban valiendo lo mismo?',
      suggestedQuestion: 'Si ya guardaste un valor en `temp`, ¿en cuál de los dos destinos debes volcar `temp` al final?',
    },
    c_memory: {
      reply:
        'Al escribir en una dirección de memoria `*a` o `*b`, el entero anterior se destruye inmediatamente en RAM. Si luego lees esa misma dirección en lugar de leer la copia preservada en `temp`, ambos punteros terminan apuntando al mismo valor duplicado.',
      suggestedQuestion: '¿Qué valor contiene `temp` al llegar al tercer bloque y dónde deberías escribirlo?',
    },
  },
};

function buildDemoCoachReply({ challenge, evaluation, message, pedagogyMode, studentMemory = null }) {
  const mode = PEDAGOGY_GUIDELINES[pedagogyMode] ? pedagogyMode : 'socratic';

  if (evaluation.passed) {
    const passedReplies = {
      analogies:
        '¡Lo has conseguido! Todos los casos (incluidos los casos límite) funcionan a la perfección. Como un buen ingeniero, ahora puedes preguntarte: ¿qué pasaría si mañana cambiaran los datos de entrada? ¡Estás listo para pasar al siguiente reto!',
      socratic:
        '¡Excelente trabajo! Todos los tests han pasado. Antes de avanzar al siguiente reto, pregúntate: ¿podrías explicar con tus propias palabras por qué fallaba la versión inicial en los casos límite?',
      c_memory:
        '¡Impecable! Tu solución en C ejecuta con semántica determinista, sin escrituras accidentales ni lecturas fuera de memoria. Revisa el código C generado y avanza al siguiente reto cuando quieras.',
    };

    return {
      reply: passedReplies[mode],
      diagnosis: {
        concept: challenge.concept,
        misconception: null,
        confidence: 0.99,
      },
      suggestedQuestion: '¿Listo para explorar el siguiente reto y poner a prueba un nuevo concepto de C?',
      pedagogyModeUsed: mode,
    };
  }

  const tag = evaluation.errorTag || 'logic_error';
  const entry = DEMO_RESPONSES[tag]?.[mode];
  const lowerMsg = String(message || '').toLowerCase();

  let prefix = '';
  if (lowerMsg.includes('caso límite') || lowerMsg.includes('limite') || lowerMsg.includes('borde')) {
    const failedEdge = evaluation.testResults.find((t) => t.isEdgeCase && !t.passed);
    if (failedEdge) {
      prefix = `Buena pregunta sobre el caso límite (${failedEdge.inputLabel}): se esperaba ${failedEdge.expected}, pero tu lógica produjo ${failedEdge.actual}. `;
    }
  } else if (lowerMsg.includes('esta línea') || lowerMsg.includes('linea')) {
    prefix = 'Fijémonos justo en la línea clave donde cambia el comportamiento de tu programa. ';
  } else if (studentMemory?.recurringMisconceptions?.some((m) => m.errorTag === tag)) {
    prefix = `Veo que este patrón (${ERROR_LABELS[tag] || tag}) ya te apareció en otro reto anterior: aprovecha lo que aprendiste allí para detectarlo aquí. `;
  } else if (studentMemory?.masteredConcepts?.length > 0) {
    prefix = `Ya dominas "${studentMemory.masteredConcepts[0].concept}", así que tienes buena base para este paso. `;
  }

  if (entry) {
    return {
      reply: `${prefix}${entry.reply}`,
      diagnosis: {
        concept: ERROR_CONCEPTS[tag] || challenge.concept,
        misconception: tag,
        confidence: 0.91,
      },
      suggestedQuestion: entry.suggestedQuestion,
      pedagogyModeUsed: mode,
    };
  }

  return {
    reply: `${prefix}Todavía hay ${evaluation.totalCount - evaluation.passedCount} caso(s) de prueba que fallan (${ERROR_LABELS[tag] || 'error lógico'}). Traza paso a paso tu código con el primer caso fallido y comprueba qué valor toma cada variable en ese punto.`,
    diagnosis: {
      concept: challenge.concept,
      misconception: tag,
      confidence: 0.8,
    },
    suggestedQuestion: '¿Qué valor esperabas obtener en el primer test que falló y cuál devolvió tu código?',
    pedagogyModeUsed: mode,
  };
}

export function sanitizeAiReply(reply, challenge, evaluation, pedagogyMode = 'socratic') {
  const text = String(reply || '');
  if (!evaluation || evaluation.passed) {
    return text;
  }

  const slug = challenge?.slug || '';
  let leaked = false;

  if (slug === 'guardia-acceso') {
    leaked = /codigo\s*==\s*1234/i.test(text);
  } else if (slug === 'suma-incompleta') {
    leaked = /\bi\s*<=\s*n\b/i.test(text);
  } else if (slug === 'valor-fantasma') {
    leaked = /maximo\s*=\s*notas\s*\[\s*0\s*\]/i.test(text);
  } else if (slug === 'intercambio-fallido') {
    const hasSwapAB = /\*a\s*=\s*\*b/i.test(text) && /\*b\s*=\s*temp/i.test(text);
    const hasSwapBA = /\*b\s*=\s*\*a/i.test(text) && /\*a\s*=\s*temp/i.test(text);
    const hasTempAndAssign = /temp\s*=\s*\*a/i.test(text) && /\*a\s*=\s*\*b/i.test(text);
    leaked = hasSwapAB || hasSwapBA || hasTempAndAssign;
  }

  if (leaked) {
    return buildDemoCoachReply({
      challenge,
      evaluation,
      message: '',
      pedagogyMode,
    }).reply;
  }

  return text;
}

export async function askAiCoach({
  challenge,
  blocks,
  message,
  pedagogyMode = 'socratic',
  chatHistory = [],
  studentMemory = null,
  userName = 'Estudiante',
  uiLanguage = 'es',
}) {
  const effectiveMode = PEDAGOGY_GUIDELINES[pedagogyMode] ? pedagogyMode : 'socratic';
  const evaluation = evaluateSubmission(challenge, blocks);

  const client = getOpenAIClient();
  if (!client) {
    return buildDemoCoachReply({
      challenge,
      evaluation,
      message,
      pedagogyMode: effectiveMode,
      studentMemory,
    });
  }

  const langName = getLanguage(challenge.language).name;

  try {
    const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
    const systemPrompt = [
      `Eres CodeMentor IA, un tutor pedagógico experto en programación en ${langName} para principiantes.`,
      'REGLAS INQUEBRANTABLES:',
      '1. NUNCA reveles la solución directa, ni el código corregido, ni digas exactamente qué opción del desplegable debe seleccionar el alumno.',
      `2. Responde siempre en ${uiLanguageName(uiLanguage)}, de forma clara, cercana, motivadora y concisa (máximo 4-5 frases).`,
      '3. Adapta tu explicación al estilo pedagógico activo:',
      PEDAGOGY_GUIDELINES[effectiveMode],
      '4. Responde SIEMPRE en formato JSON válido con exactamente esta estructura:',
      '{ "reply": string, "diagnosis": { "concept": string, "misconception": string | null, "confidence": number }, "suggestedQuestion": string }',
    ].join('\n');

    const recentContext = chatHistory
      .slice(-6)
      .map((m) => `${m.sender === 'student' ? userName : m.sender === 'teacher' ? 'Profesor' : 'Tutor IA'}: ${m.message}`)
      .join('\n');

    const memoryLines = [];
    if (studentMemory?.masteredConcepts?.length) {
      memoryLines.push(
        `Conceptos ya dominados: ${studentMemory.masteredConcepts.map((c) => c.concept).join(', ')}`
      );
    }
    if (studentMemory?.recurringMisconceptions?.length) {
      memoryLines.push(
        `Errores previos en otros retos: ${studentMemory.recurringMisconceptions
          .map((m) => `${ERROR_LABELS[m.errorTag] || m.errorTag} (${m.count}x)`)
          .join(', ')}`
      );
    }

    const userPrompt = [
      `Reto: ${challenge.title} (${challenge.concept})`,
      `Objetivo: ${challenge.goalSummary}`,
      `Código ${langName} actual del estudiante:\n${evaluation.generatedCCode}`,
      `Estado del evaluador: ${evaluation.passed ? 'APROBADO' : `FALLANDO (${evaluation.passedCount}/${evaluation.totalCount} tests)`}`,
      `Error técnico detectado: ${evaluation.errorTag || 'ninguno'} (${evaluation.errorSummary})`,
      `Casos fallidos: ${evaluation.testResults
        .filter((t) => !t.passed)
        .map((t) => `${t.inputLabel} -> esperado ${t.expected}, actual ${t.actual}`)
        .join(' | ') || 'Ninguno'}`,
      memoryLines.length ? `Memoria pedagógica entre sesiones:\n${memoryLines.join('\n')}` : '',
      recentContext ? `Historial reciente:\n${recentContext}` : '',
      `Pregunta actual del estudiante (${userName}): ${message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    let completion;
    try {
      completion = await client.chat.completions.create(
        {
          model,
          temperature: 0.5,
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

    const content = completion.choices?.[0]?.message?.content;
    const parsed = JSON.parse(content || '{}');

    if (!parsed.reply) {
      throw new Error('Respuesta JSON sin campo reply');
    }

    return {
      reply: sanitizeAiReply(String(parsed.reply), challenge, evaluation, effectiveMode),
      diagnosis: {
        concept: String(parsed.diagnosis?.concept || ERROR_CONCEPTS[evaluation.errorTag] || challenge.concept),
        misconception: parsed.diagnosis?.misconception ?? evaluation.errorTag ?? null,
        confidence:
          typeof parsed.diagnosis?.confidence === 'number'
            ? Math.min(1, Math.max(0, parsed.diagnosis.confidence))
            : 0.88,
      },
      suggestedQuestion: String(
        parsed.suggestedQuestion || '¿Qué crees que ocurriría si pruebas un caso límite diferente?'
      ),
      pedagogyModeUsed: effectiveMode,
    };
  } catch (err) {
    console.warn('[AI Coach] Fallo llamando a OpenAI, usando respaldo pedagógico local:', err.message);
    return buildDemoCoachReply({
      challenge,
      evaluation,
      message,
      pedagogyMode: effectiveMode,
      studentMemory,
    });
  }
}
