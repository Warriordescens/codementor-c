import crypto from 'node:crypto';
import { evaluateAiBlocks } from './aiBlocksEvaluator.js';
/**
 * Evaluador puro de los 3 retos progresivos de CodeMentor C.
 * Modela fielmente la semántica de C (= vs ==, off-by-one en for, variables sin inicializar y desbordamiento de arrays).
 */

export const ERROR_LABELS = {
  assignment_in_if: 'Asignación (=) dentro de un if',
  inverted_branches: 'Ramas if / else invertidas',
  wrong_comparator: 'Operador de comparación incorrecto',
  block_order: 'Orden estructural de bloques inválido',
  off_by_one: 'Error de límite (off-by-one) en bucle',
  infinite_loop: 'Bucle infinito detectado',
  wrong_init: 'Inicialización incorrecta del acumulador',
  wrong_accumulator: 'Operación de acumulación incorrecta',
  uninitialized_var: 'Variable sin inicializar (basura en memoria)',
  array_bounds: 'Acceso fuera de límites del array (Out-of-Bounds)',
  zero_init_negatives: 'Inicialización a 0 falla con números negativos',
  high_init_bias: 'Valor inicial demasiado alto (100) oculta el máximo real',
  pointer_no_deref: 'Puntero sin desreferenciar (*): modifica copia local, no la memoria',
  swap_overwrite: 'Valor sobrescrito antes de usar la copia temporal',
  logic_error: 'Error de lógica general',
};

export const ERROR_CONCEPTS = {
  assignment_in_if: 'Operadores = vs ==',
  inverted_branches: 'Flujo condicional if/else',
  wrong_comparator: 'Operadores relacionales',
  block_order: 'Estructura de bloques en C',
  off_by_one: 'Límites de bucles for',
  infinite_loop: 'Condición de parada en bucles',
  wrong_init: 'Inicialización de variables',
  wrong_accumulator: 'Operadores de acumulación (+=)',
  uninitialized_var: 'Memoria y variables sin inicializar',
  array_bounds: 'Índices y límites de arrays en C',
  zero_init_negatives: 'Casos límite con números negativos',
  high_init_bias: 'Inicialización respecto al dominio de datos',
  pointer_no_deref: 'Punteros y operador de desreferencia (*)',
  swap_overwrite: 'Intercambio con variable temporal',
  logic_error: 'Lógica algorítmica en C',
};

export const CHALLENGES_CATALOG = [
  {
    slug: 'guardia-acceso',
    orderIndex: 1,
    title: 'El Guardia del Acceso',
    subtitle: 'Asignación (=) vs Comparación (==) en C',
    concept: 'Operadores = vs ==',
    difficulty: 'Básico',
    description:
      'El sistema de seguridad del laboratorio debería conceder acceso únicamente cuando el código secreto introducido sea exactamente 1234. Sin embargo, ahora mismo deja entrar a cualquiera — ¡incluso con el código 0 o un número negativo!',
    goalSummary:
      'Corrige la condición para que SOLO el código 1234 devuelva "ACCESO CONCEDIDO" y cualquier otro código devuelva "ACCESO DENEGADO".',
    cWrapperTop: '#include <stdio.h>\n\nconst char* verificar_acceso(int codigo) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'condition',
        indent: 0,
        editable: true,
        label: 'Si codigo {{op}} 1234 entonces {',
        cTemplate: '    if (codigo {{op}} 1234) {',
        fields: {
          op: {
            value: '=',
            options: [
              { value: '=', label: '= (asignar)' },
              { value: '==', label: '== (igual a)' },
              { value: '!=', label: '!= (distinto de)' },
              { value: '>=', label: '>= (mayor o igual)' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'output',
        indent: 1,
        editable: true,
        label: 'Devolver {{grantedMsg}}',
        cTemplate: '        return {{grantedMsg}};',
        fields: {
          grantedMsg: {
            value: '"ACCESO CONCEDIDO"',
            options: [
              { value: '"ACCESO CONCEDIDO"', label: '"ACCESO CONCEDIDO"' },
              { value: '"ACCESO DENEGADO"', label: '"ACCESO DENEGADO"' },
            ],
          },
        },
      },
      {
        id: 'b3',
        category: 'condition',
        indent: 0,
        editable: false,
        label: '} Si no {',
        cTemplate: '    } else {',
        fields: {},
      },
      {
        id: 'b4',
        category: 'output',
        indent: 1,
        editable: true,
        label: 'Devolver {{deniedMsg}}',
        cTemplate: '        return {{deniedMsg}};',
        fields: {
          deniedMsg: {
            value: '"ACCESO DENEGADO"',
            options: [
              { value: '"ACCESO DENEGADO"', label: '"ACCESO DENEGADO"' },
              { value: '"ACCESO CONCEDIDO"', label: '"ACCESO CONCEDIDO"' },
            ],
          },
        },
      },
      {
        id: 'b5',
        category: 'condition',
        indent: 0,
        editable: false,
        label: '}',
        cTemplate: '    }',
        fields: {},
      },
    ],
    testCases: [
      {
        id: 't1',
        name: 'Código secreto válido',
        input: 1234,
        inputLabel: 'codigo = 1234',
        expected: '"ACCESO CONCEDIDO"',
        isEdgeCase: false,
      },
      {
        id: 't2',
        name: 'Caso límite: código cero',
        input: 0,
        inputLabel: 'codigo = 0',
        expected: '"ACCESO DENEGADO"',
        isEdgeCase: true,
      },
      {
        id: 't3',
        name: 'Código incorrecto superior',
        input: 9999,
        inputLabel: 'codigo = 9999',
        expected: '"ACCESO DENEGADO"',
        isEdgeCase: false,
      },
      {
        id: 't4',
        name: 'Caso límite: código negativo',
        input: -1234,
        inputLabel: 'codigo = -1234',
        expected: '"ACCESO DENEGADO"',
        isEdgeCase: true,
      },
    ],
  },
  {
    slug: 'suma-incompleta',
    orderIndex: 2,
    title: 'La Suma Incompleta',
    subtitle: 'Errores de límite (Off-by-one) en bucles for',
    concept: 'Bucles for y límites',
    difficulty: 'Intermedio',
    description:
      'Queremos calcular la suma de todos los números enteros desde 1 hasta n (ambos incluidos). Por ejemplo, si n = 5 el resultado debe ser 1 + 2 + 3 + 4 + 5 = 15. Pero el bucle actual siempre se queda corto por el último número.',
    goalSummary:
      'Ajusta el acumulador y el bucle for para que sume correctamente desde 1 hasta n inclusive, respetando también casos límite como n = 1 y n = 0.',
    cWrapperTop: '#include <stdio.h>\n\nint sumar_hasta(int n) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'init',
        indent: 0,
        editable: true,
        label: 'Inicializar suma = {{initSuma}}',
        cTemplate: '    int suma = {{initSuma}};',
        fields: {
          initSuma: {
            value: '0',
            options: [
              { value: '0', label: '0' },
              { value: '1', label: '1' },
              { value: 'n', label: 'n' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'loop',
        indent: 0,
        editable: true,
        label: 'Para i = {{start}}; mientras i {{cond}} n; paso {{step}} {',
        cTemplate: '    for (int i = {{start}}; i {{cond}} n; {{step}}) {',
        fields: {
          start: {
            value: '1',
            options: [
              { value: '0', label: '0' },
              { value: '1', label: '1' },
              { value: '2', label: '2' },
            ],
          },
          cond: {
            value: '<',
            options: [
              { value: '<', label: '< (menor que)' },
              { value: '<=', label: '<= (menor o igual)' },
              { value: '>', label: '> (mayor que)' },
              { value: '!=', label: '!= (distinto de)' },
            ],
          },
          step: {
            value: 'i++',
            options: [
              { value: 'i++', label: 'i++ (+1)' },
              { value: 'i += 2', label: 'i += 2 (+2)' },
              { value: 'i--', label: 'i-- (-1)' },
            ],
          },
        },
      },
      {
        id: 'b3',
        category: 'action',
        indent: 1,
        editable: true,
        label: 'Acumular: suma {{accum}} i',
        cTemplate: '        suma {{accum}} i;',
        fields: {
          accum: {
            value: '+=',
            options: [
              { value: '+=', label: '+= (sumar y guardar)' },
              { value: '-=', label: '-= (restar y guardar)' },
              { value: '=', label: '= (sobrescribir)' },
            ],
          },
        },
      },
      {
        id: 'b4',
        category: 'loop',
        indent: 0,
        editable: false,
        label: '}',
        cTemplate: '    }',
        fields: {},
      },
      {
        id: 'b5',
        category: 'output',
        indent: 0,
        editable: false,
        label: 'Devolver suma',
        cTemplate: '    return suma;',
        fields: {},
      },
    ],
    testCases: [
      {
        id: 't1',
        name: 'Suma hasta 5',
        input: 5,
        inputLabel: 'n = 5',
        expected: '15',
        isEdgeCase: false,
      },
      {
        id: 't2',
        name: 'Caso límite: n = 1',
        input: 1,
        inputLabel: 'n = 1',
        expected: '1',
        isEdgeCase: true,
      },
      {
        id: 't3',
        name: 'Suma hasta 10',
        input: 10,
        inputLabel: 'n = 10',
        expected: '55',
        isEdgeCase: false,
      },
      {
        id: 't4',
        name: 'Caso límite: n = 0',
        input: 0,
        inputLabel: 'n = 0',
        expected: '0',
        isEdgeCase: true,
      },
    ],
  },
  {
    slug: 'valor-fantasma',
    orderIndex: 3,
    title: 'El Valor Fantasma',
    subtitle: 'Variables sin inicializar y desbordamiento de arrays en C',
    concept: 'Memoria y límites de arrays',
    difficulty: 'Avanzado',
    description:
      'Esta función recibe un array de exactamente 5 calificaciones (índices 0 a 4) y debe devolver la más alta. En C, una variable sin inicializar contiene "basura de memoria", y leer más allá del índice 4 invade memoria ajena.',
    goalSummary:
      'Inicializa correctamente la variable maximo para que funcione incluso con notas negativas, y asegúrate de recorrer únicamente las 5 posiciones válidas del array (0..4).',
    cWrapperTop: '#include <stdio.h>\n\nint encontrar_maximo(int notas[5]) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'init',
        indent: 0,
        editable: true,
        label: 'Declarar máximo: {{maxInit}}',
        cTemplate: '    {{maxInit}}',
        fields: {
          maxInit: {
            value: 'int maximo;',
            options: [
              { value: 'int maximo;', label: 'int maximo; (sin inicializar)' },
              { value: 'int maximo = 0;', label: 'int maximo = 0;' },
              { value: 'int maximo = notas[0];', label: 'int maximo = notas[0];' },
              { value: 'int maximo = 100;', label: 'int maximo = 100;' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'loop',
        indent: 0,
        editable: true,
        label: 'Para i = {{start}}; mientras i {{cond}} {{limit}}; i++ {',
        cTemplate: '    for (int i = {{start}}; i {{cond}} {{limit}}; i++) {',
        fields: {
          start: {
            value: '0',
            options: [
              { value: '0', label: '0' },
              { value: '1', label: '1' },
            ],
          },
          cond: {
            value: '<=',
            options: [
              { value: '<', label: '< (menor que)' },
              { value: '<=', label: '<= (menor o igual)' },
            ],
          },
          limit: {
            value: '5',
            options: [
              { value: '4', label: '4' },
              { value: '5', label: '5' },
              { value: '6', label: '6' },
            ],
          },
        },
      },
      {
        id: 'b3',
        category: 'condition',
        indent: 1,
        editable: true,
        label: 'Si notas[i] {{cmp}} maximo entonces {',
        cTemplate: '        if (notas[i] {{cmp}} maximo) {',
        fields: {
          cmp: {
            value: '>',
            options: [
              { value: '>', label: '> (mayor que)' },
              { value: '<', label: '< (menor que)' },
              { value: '==', label: '== (igual a)' },
            ],
          },
        },
      },
      {
        id: 'b4',
        category: 'action',
        indent: 2,
        editable: false,
        label: 'maximo = notas[i]',
        cTemplate: '            maximo = notas[i];',
        fields: {},
      },
      {
        id: 'b5',
        category: 'condition',
        indent: 1,
        editable: false,
        label: '}',
        cTemplate: '        }',
        fields: {},
      },
      {
        id: 'b6',
        category: 'loop',
        indent: 0,
        editable: false,
        label: '}',
        cTemplate: '    }',
        fields: {},
      },
      {
        id: 'b7',
        category: 'output',
        indent: 0,
        editable: false,
        label: 'Devolver maximo',
        cTemplate: '    return maximo;',
        fields: {},
      },
    ],
    testCases: [
      {
        id: 't1',
        name: 'Calificaciones positivas',
        input: [4, 8, 6, 9, 5],
        inputLabel: 'notas = {4, 8, 6, 9, 5}',
        expected: '9',
        isEdgeCase: false,
      },
      {
        id: 't2',
        name: 'Caso límite: todos negativos',
        input: [-5, -2, -9, -1, -4],
        inputLabel: 'notas = {-5, -2, -9, -1, -4}',
        expected: '-1',
        isEdgeCase: true,
      },
      {
        id: 't3',
        name: 'Caso límite: máximo en el último índice',
        input: [1, 2, 3, 4, 10],
        inputLabel: 'notas = {1, 2, 3, 4, 10}',
        expected: '10',
        isEdgeCase: true,
      },
      {
        id: 't4',
        name: 'Caso límite: todos iguales',
        input: [7, 7, 7, 7, 7],
        inputLabel: 'notas = {7, 7, 7, 7, 7}',
        expected: '7',
        isEdgeCase: true,
      },
    ],
  },
  {
    slug: 'intercambio-fallido',
    orderIndex: 4,
    title: 'El Intercambio Fallido',
    subtitle: 'Paso por valor vs Punteros (* y &) en C',
    concept: 'Punteros y direcciones de memoria',
    difficulty: 'Avanzado',
    description:
      'En C los parámetros se pasan por valor. Esta función recibe dos punteros (int *a, int *b) para intercambiar los valores reales de x e y en memoria, pero actualmente solo mueve copias locales sin cambiar las variables originales.',
    goalSummary:
      'Usa el operador de desreferencia (*) y la variable temporal temp para intercambiar los valores almacenados en *a y *b en todos los casos.',
    cWrapperTop: '#include <stdio.h>\n\nvoid intercambiar(int *a, int *b) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'init',
        indent: 0,
        editable: true,
        label: 'Guardar copia temporal: int temp = {{tempSrc}}',
        cTemplate: '    int temp = {{tempSrc}};',
        fields: {
          tempSrc: {
            value: 'a',
            options: [
              { value: '*a', label: '*a (valor apuntado por a)' },
              { value: 'a', label: 'a (dirección sin *)' },
              { value: '*b', label: '*b (valor apuntado por b)' },
              { value: '0', label: '0 (constante cero)' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'action',
        indent: 0,
        editable: true,
        label: 'Escribir en primer destino: {{lhsA}} = {{rhsA}}',
        cTemplate: '    {{lhsA}} = {{rhsA}};',
        fields: {
          lhsA: {
            value: 'a',
            options: [
              { value: '*a', label: '*a (memoria apuntada por a)' },
              { value: 'a', label: 'a (copia local del puntero)' },
            ],
          },
          rhsA: {
            value: 'b',
            options: [
              { value: '*b', label: '*b (valor apuntado por b)' },
              { value: 'b', label: 'b (dirección de b)' },
              { value: 'temp', label: 'temp (valor temporal)' },
            ],
          },
        },
      },
      {
        id: 'b3',
        category: 'action',
        indent: 0,
        editable: true,
        label: 'Escribir en segundo destino: {{lhsB}} = {{rhsB}}',
        cTemplate: '    {{lhsB}} = {{rhsB}};',
        fields: {
          lhsB: {
            value: 'b',
            options: [
              { value: '*b', label: '*b (memoria apuntada por b)' },
              { value: 'b', label: 'b (copia local del puntero)' },
            ],
          },
          rhsB: {
            value: 'temp',
            options: [
              { value: 'temp', label: 'temp (valor temporal)' },
              { value: '*a', label: '*a (valor actual de *a)' },
              { value: '0', label: '0 (constante cero)' },
            ],
          },
        },
      },
    ],
    testCases: [
      {
        id: 't1',
        name: 'Intercambio estándar positivo',
        input: [10, 25],
        inputLabel: 'x = 10, y = 25',
        expected: 'x=25, y=10',
        isEdgeCase: false,
      },
      {
        id: 't2',
        name: 'Caso límite: números negativos',
        input: [-7, 42],
        inputLabel: 'x = -7, y = 42',
        expected: 'x=42, y=-7',
        isEdgeCase: true,
      },
      {
        id: 't3',
        name: 'Caso límite: incluye cero',
        input: [0, 99],
        inputLabel: 'x = 0, y = 99',
        expected: 'x=99, y=0',
        isEdgeCase: true,
      },
      {
        id: 't4',
        name: 'Caso límite: valores idénticos',
        input: [8, 8],
        inputLabel: 'x = 8, y = 8',
        expected: 'x=8, y=8',
        isEdgeCase: true,
      },
    ],
  },
];

export function getChallengeDefinitionBySlug(slug) {
  return CHALLENGES_CATALOG.find((c) => c.slug === slug) || null;
}

export function getFieldValue(block, fieldKey, fallback = '') {
  if (!block) return fallback;
  if (block.fields && Object.prototype.hasOwnProperty.call(block.fields, fieldKey)) {
    const field = block.fields[fieldKey];
    if (field && typeof field === 'object' && 'value' in field) {
      return String(field.value);
    }
    if (field !== undefined && field !== null) {
      return String(field);
    }
  }
  if (block.values && Object.prototype.hasOwnProperty.call(block.values, fieldKey)) {
    return String(block.values[fieldKey]);
  }
  return fallback;
}

export function renderBlockTemplate(template, block) {
  return String(template || '').replace(/\{\{(\w+)\}\}/g, (_, key) => getFieldValue(block, key, ''));
}

export function generateCCode(challenge, blocks) {
  const safeBlocks = Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks || [];
  const lines = [];
  let lineNumber = 1;

  const rawTop = String(challenge.cWrapperTop || '');
  if (rawTop.length > 0) {
    for (const code of rawTop.split('\n')) {
      lines.push({ lineNumber: lineNumber++, code, blockId: null });
    }
  }

  for (const block of safeBlocks) {
    const rendered = renderBlockTemplate(block.cTemplate, block);
    lines.push({ lineNumber: lineNumber++, code: rendered, blockId: block.id });
  }

  const rawBottom = String(challenge.cWrapperBottom || '');
  if (rawBottom.length > 0) {
    for (const code of rawBottom.split('\n')) {
      lines.push({ lineNumber: lineNumber++, code, blockId: null });
    }
  }

  return {
    fullCode: lines.map((l) => l.code).join('\n'),
    lines,
  };
}

function getBlockOrderIds(blocks) {
  return (Array.isArray(blocks) ? blocks : []).map((b) => b.id);
}

function findBlock(blocks, id) {
  return (Array.isArray(blocks) ? blocks : []).find((b) => b.id === id) || null;
}

function buildOrderFailure(challenge, blocks, reason) {
  const { fullCode, lines } = generateCCode(challenge, blocks);
  const testResults = challenge.testCases.map((tc) => ({
    id: tc.id,
    name: tc.name,
    inputLabel: tc.inputLabel,
    expected: tc.expected,
    actual: 'Error de compilación (orden de bloques)',
    passed: false,
    isEdgeCase: Boolean(tc.isEdgeCase),
    explanation: reason,
  }));
  return {
    passed: false,
    score: 0,
    passedCount: 0,
    totalCount: testResults.length,
    errorTag: 'block_order',
    errorLabel: ERROR_LABELS.block_order,
    errorSummary: reason,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

function evaluateGuardiaAcceso(challenge, blocks) {
  const order = getBlockOrderIds(blocks);
  const b1Idx = order.indexOf('b1');
  const b2Idx = order.indexOf('b2');
  const b3Idx = order.indexOf('b3');
  const b4Idx = order.indexOf('b4');
  const b5Idx = order.indexOf('b5');

  // Structural check: b1 must be first, b3 (`} else {`) must sit between a single return and the other return, b5 (`}`) last.
  const validStructure =
    order.length === 5 &&
    b1Idx === 0 &&
    b3Idx === 2 &&
    b5Idx === 4 &&
    ((b2Idx === 1 && b4Idx === 3) || (b4Idx === 1 && b2Idx === 3));

  if (!validStructure) {
    return buildOrderFailure(
      challenge,
      blocks,
      'La estructura if / else tiene bloques fuera de sitio: el bloque "if" debe abrir primero, una respuesta dentro del "if", luego "} else {", la otra respuesta y finalmente el cierre "}".'
    );
  }

  const b1 = findBlock(blocks, 'b1');
  const ifReturnBlock = blocks[1];
  const elseReturnBlock = blocks[3];

  const op = getFieldValue(b1, 'op', '=');
  const ifReturnVal =
    ifReturnBlock.id === 'b2'
      ? getFieldValue(ifReturnBlock, 'grantedMsg', '"ACCESO CONCEDIDO"')
      : getFieldValue(ifReturnBlock, 'deniedMsg', '"ACCESO DENEGADO"');
  const elseReturnVal =
    elseReturnBlock.id === 'b4'
      ? getFieldValue(elseReturnBlock, 'deniedMsg', '"ACCESO DENEGADO"')
      : getFieldValue(elseReturnBlock, 'grantedMsg', '"ACCESO CONCEDIDO"');

  const testResults = challenge.testCases.map((tc) => {
    const codigo = tc.input;
    let conditionTrue = false;
    if (op === '=') {
      // In C, (codigo = 1234) assigns 1234 and evaluates to 1234 (non-zero => truthy!)
      conditionTrue = Boolean(1234);
    } else if (op === '==') {
      conditionTrue = codigo === 1234;
    } else if (op === '!=') {
      conditionTrue = codigo !== 1234;
    } else if (op === '>=') {
      conditionTrue = codigo >= 1234;
    }

    const actual = conditionTrue ? ifReturnVal : elseReturnVal;
    const passed = actual === tc.expected;
    let explanation = 'Resultado correcto para esta entrada.';

    if (!passed) {
      if (op === '=') {
        explanation =
          'En C, un solo "=" asigna el valor 1234 a la variable en lugar de compararla. Como 1234 es distinto de cero, la condición se evalúa siempre como verdadera.';
      } else if (op === '==' && ifReturnVal !== '"ACCESO CONCEDIDO"') {
        explanation =
          'La condición compara correctamente, pero el mensaje devuelto en esta rama no coincide con el acceso esperado.';
      } else if (op === '!=') {
        explanation =
          'El operador "!=" comprueba si el código es distinto de 1234, invirtiendo cuándo entra en la primera rama.';
      } else if (op === '>=') {
        explanation =
          'El operador ">=" acepta cualquier número igual o mayor que 1234 (por ejemplo 9999), no únicamente el código secreto exacto.';
      } else {
        explanation = `Se esperaba ${tc.expected} pero la lógica devolvió ${actual}.`;
      }
    }

    return {
      id: tc.id,
      name: tc.name,
      inputLabel: tc.inputLabel,
      expected: tc.expected,
      actual,
      passed,
      isEdgeCase: Boolean(tc.isEdgeCase),
      explanation,
    };
  });

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;

  let errorTag = null;
  let errorSummary = '¡Excelente! Tu condición compara el código sin modificarlo y protege el acceso en todos los casos.';

  if (!allPassed) {
    if (op === '=') {
      errorTag = 'assignment_in_if';
      errorSummary =
        'Se detectó una asignación (=) dentro del if: en C eso sobreescribe "codigo" con 1234 y siempre evalúa como verdadero.';
    } else if (op === '==' && (ifReturnVal !== '"ACCESO CONCEDIDO"' || elseReturnVal !== '"ACCESO DENEGADO"')) {
      errorTag = 'inverted_branches';
      errorSummary =
        'La comparación con == es correcta, pero los mensajes de las ramas if / else están invertidos o repetidos.';
    } else {
      errorTag = 'wrong_comparator';
      errorSummary =
        'El operador elegido en el if no valida únicamente la igualdad exacta con el código secreto.';
    }
  }

  const { fullCode, lines } = generateCCode(challenge, blocks);
  return {
    passed: allPassed,
    score: Math.round((passedCount / testResults.length) * 100),
    passedCount,
    totalCount: testResults.length,
    errorTag,
    errorLabel: errorTag ? ERROR_LABELS[errorTag] : null,
    errorSummary,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

function evaluateSumaIncompleta(challenge, blocks) {
  const order = getBlockOrderIds(blocks);
  const validStructure =
    order.length === 5 &&
    order[0] === 'b1' &&
    order[1] === 'b2' &&
    order[2] === 'b3' &&
    order[3] === 'b4' &&
    order[4] === 'b5';

  if (!validStructure) {
    return buildOrderFailure(
      challenge,
      blocks,
      'El orden de bloques rompe el flujo del algoritmo: primero se declara "suma", después se abre el bucle "for", dentro va la acumulación, luego se cierra "}" y al final "return suma;".'
    );
  }

  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');

  const initSuma = getFieldValue(b1, 'initSuma', '0');
  const start = Number(getFieldValue(b2, 'start', '1'));
  const cond = getFieldValue(b2, 'cond', '<');
  const step = getFieldValue(b2, 'step', 'i++');
  const accum = getFieldValue(b3, 'accum', '+=');

  const MAX_ITERATIONS = 10000;
  let anyInfinite = false;

  const testResults = challenge.testCases.map((tc) => {
    const n = tc.input;
    let suma = initSuma === 'n' ? n : Number(initSuma);
    let i = start;
    let iterations = 0;
    let infinite = false;

    const checkCond = (val) => {
      if (cond === '<') return val < n;
      if (cond === '<=') return val <= n;
      if (cond === '>') return val > n;
      if (cond === '!=') return val !== n;
      return false;
    };

    while (checkCond(i)) {
      iterations++;
      if (iterations > MAX_ITERATIONS) {
        infinite = true;
        anyInfinite = true;
        break;
      }
      if (accum === '+=') suma += i;
      else if (accum === '-=') suma -= i;
      else if (accum === '=') suma = i;

      if (step === 'i++') i += 1;
      else if (step === 'i += 2') i += 2;
      else if (step === 'i--') i -= 1;
    }

    const actual = infinite ? 'Bucle infinito (>10.000 iteraciones)' : String(suma);
    const passed = !infinite && actual === tc.expected;
    let explanation = 'La suma coincide exactamente con el resultado esperado.';

    if (!passed) {
      if (infinite) {
        explanation =
          'La condición del bucle nunca deja de cumplirse con el valor inicial y el paso elegidos, provocando un bucle infinito.';
      } else if (initSuma !== '0') {
        explanation = `La variable "suma" empezó en ${initSuma} en lugar de empezar limpia, alterando el resultado final.`;
      } else if (accum !== '+=') {
        explanation =
          accum === '='
            ? 'Usar "=" dentro del bucle sobrescribe "suma" en cada vuelta en lugar de acumular los valores anteriores.'
            : 'Usar "-=" resta los valores en lugar de sumarlos al acumulador.';
      } else if (cond === '<' || cond === '!=') {
        explanation = `El bucle se detuvo antes de incluir n = ${n}, dejando la suma incompleta (error off-by-one).`;
      } else if (step !== 'i++') {
        explanation = `El paso "${step}" se salta números o avanza en dirección contraria.`;
      } else if (start === 2) {
        explanation = 'Al empezar el contador en 2, el número 1 nunca se incluye en la suma.';
      } else {
        explanation = `Se esperaba ${tc.expected}, pero el bucle produjo ${actual}.`;
      }
    }

    return {
      id: tc.id,
      name: tc.name,
      inputLabel: tc.inputLabel,
      expected: tc.expected,
      actual,
      passed,
      isEdgeCase: Boolean(tc.isEdgeCase),
      explanation,
    };
  });

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;

  let errorTag = null;
  let errorSummary = '¡Perfecto! El bucle recorre exactamente de 1 a n inclusive y gestiona incluso los casos límite n=1 y n=0.';

  if (!allPassed) {
    if (anyInfinite) {
      errorTag = 'infinite_loop';
      errorSummary = 'Se produjo un bucle infinito: revisa hacia dónde avanza i y cuál es la condición de parada.';
    } else if (initSuma !== '0') {
      errorTag = 'wrong_init';
      errorSummary = 'El acumulador "suma" no parte del elemento neutro de la suma antes de entrar al bucle.';
    } else if (accum !== '+=') {
      errorTag = 'wrong_accumulator';
      errorSummary = 'La operación dentro del bucle no está acumulando el valor de i sobre "suma".';
    } else if (cond === '<' || cond === '!=' || start === 2 || step !== 'i++' || cond === '>') {
      errorTag = 'off_by_one';
      errorSummary = 'Error de límites en el bucle for: revisa dónde empieza i, cuándo se detiene y cuánto avanza en cada vuelta.';
    } else {
      errorTag = 'logic_error';
      errorSummary = 'Algunos casos de prueba no devuelven la suma esperada.';
    }
  }

  const { fullCode, lines } = generateCCode(challenge, blocks);
  return {
    passed: allPassed,
    score: Math.round((passedCount / testResults.length) * 100),
    passedCount,
    totalCount: testResults.length,
    errorTag,
    errorLabel: errorTag ? ERROR_LABELS[errorTag] : null,
    errorSummary,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

function evaluateValorFantasma(challenge, blocks) {
  const order = getBlockOrderIds(blocks);
  const validStructure =
    order.length === 7 &&
    order[0] === 'b1' &&
    order[1] === 'b2' &&
    order[2] === 'b3' &&
    order[3] === 'b4' &&
    order[4] === 'b5' &&
    order[5] === 'b6' &&
    order[6] === 'b7';

  if (!validStructure) {
    return buildOrderFailure(
      challenge,
      blocks,
      'Los bloques están desordenados: declara maximo primero, luego el for, dentro el if y su asignación, cierra ambas llaves y por último devuelve maximo.'
    );
  }

  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');

  const maxInit = getFieldValue(b1, 'maxInit', 'int maximo;');
  const start = Number(getFieldValue(b2, 'start', '0'));
  const cond = getFieldValue(b2, 'cond', '<=');
  const limit = Number(getFieldValue(b2, 'limit', '5'));
  const cmp = getFieldValue(b3, 'cmp', '>');

  const ARRAY_LEN = 5;
  const STACK_GARBAGE = 32767;
  const isUninitialized = maxInit === 'int maximo;';
  const isZeroInit = maxInit === 'int maximo = 0;';
  const isHundredInit = maxInit === 'int maximo = 100;';

  let detectedBoundsError = false;
  let detectedMissedLast = false;

  const testResults = challenge.testCases.map((tc) => {
    const notas = tc.input;
    let maximo;
    if (isUninitialized) maximo = STACK_GARBAGE;
    else if (isZeroInit) maximo = 0;
    else if (isHundredInit) maximo = 100;
    else maximo = notas[0]; // int maximo = notas[0];

    let outOfBoundsIndex = null;
    let maxVisitedIndex = -1;

    for (let i = start; cond === '<' ? i < limit : i <= limit; i++) {
      if (i >= ARRAY_LEN || i < 0) {
        outOfBoundsIndex = i;
        detectedBoundsError = true;
        break;
      }
      maxVisitedIndex = Math.max(maxVisitedIndex, i);
      const val = notas[i];
      const condMatch =
        cmp === '>' ? val > maximo : cmp === '<' ? val < maximo : val === maximo;
      if (condMatch) {
        maximo = val;
      }
    }

    if (maxVisitedIndex < ARRAY_LEN - 1) {
      detectedMissedLast = true;
    }

    if (outOfBoundsIndex !== null) {
      return {
        id: tc.id,
        name: tc.name,
        inputLabel: tc.inputLabel,
        expected: tc.expected,
        actual: `Error de memoria: acceso ilegal a notas[${outOfBoundsIndex}]`,
        passed: false,
        isEdgeCase: Boolean(tc.isEdgeCase),
        explanation:
          `El array notas[5] solo tiene índices válidos del 0 al 4. Intentar leer notas[${outOfBoundsIndex}] accede a memoria fuera del array (Undefined Behavior en C).`,
      };
    }

    const actual = isUninitialized
      ? `${maximo} (basura en pila)`
      : String(maximo);
    const passed = !isUninitialized && String(maximo) === tc.expected;
    let explanation = 'El algoritmo encontró correctamente el valor máximo respetando los límites de memoria.';

    if (!passed) {
      if (isUninitialized) {
        explanation =
          `En C, "int maximo;" sin valor inicial contiene basura previa de la pila (p. ej. ${STACK_GARBAGE}). Ninguna nota supera esa basura, así que el resultado es impredecible.`;
      } else if (isZeroInit && notas.every((n) => n < 0)) {
        explanation =
          'Al inicializar maximo en 0, cuando todas las notas son negativas ninguna es mayor que 0, por lo que devuelve 0 aunque no esté en el array.';
      } else if (isHundredInit) {
        explanation =
          'Inicializar maximo en 100 asume que habrá notas mayores que 100; si todas son menores, el valor fantasma 100 nunca se reemplaza.';
      } else if (cmp !== '>') {
        explanation =
          cmp === '<'
            ? 'El operador "<" busca el valor mínimo en lugar del máximo.'
            : 'El operador "==" no actualiza maximo cuando encuentra un valor mayor.';
      } else if (maxVisitedIndex < ARRAY_LEN - 1) {
        explanation =
          'El bucle se detiene antes de revisar el último elemento (índice 4), perdiendo el máximo cuando está al final del array.';
      } else {
        explanation = `Se esperaba ${tc.expected}, pero la función devolvió ${actual}.`;
      }
    }

    return {
      id: tc.id,
      name: tc.name,
      inputLabel: tc.inputLabel,
      expected: tc.expected,
      actual,
      passed,
      isEdgeCase: Boolean(tc.isEdgeCase),
      explanation,
    };
  });

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;

  let errorTag = null;
  let errorSummary =
    '¡Impecable! Inicializaste con un valor real del array y mantuviste todos los accesos dentro de los índices seguros 0..4.';

  if (!allPassed) {
    if (isUninitialized) {
      errorTag = 'uninitialized_var';
      errorSummary =
        'La variable "maximo" no está inicializada: en C contiene basura de memoria de la pila y corrompe las comparaciones.';
    } else if (detectedBoundsError) {
      errorTag = 'array_bounds';
      errorSummary =
        'Desbordamiento de array: el bucle intenta acceder a un índice >= 5 cuando notas[5] solo llega hasta el índice 4.';
    } else if (isZeroInit) {
      errorTag = 'zero_init_negatives';
      errorSummary =
        'Inicializar "maximo = 0" falla cuando todos los valores del array son negativos.';
    } else if (isHundredInit) {
      errorTag = 'high_init_bias';
      errorSummary =
        'Inicializar "maximo = 100" inventa un valor que no pertenece al array y oculta el máximo real.';
    } else if (cmp !== '>') {
      errorTag = 'wrong_comparator';
      errorSummary = 'La comparación del if no está seleccionando el valor mayor.';
    } else if (detectedMissedLast) {
      errorTag = 'off_by_one';
      errorSummary = 'El bucle termina demasiado pronto y deja sin inspeccionar la última posición del array.';
    } else {
      errorTag = 'logic_error';
      errorSummary = 'La búsqueda del máximo falla en al menos un caso límite.';
    }
  }

  const { fullCode, lines } = generateCCode(challenge, blocks);
  return {
    passed: allPassed,
    score: Math.round((passedCount / testResults.length) * 100),
    passedCount,
    totalCount: testResults.length,
    errorTag,
    errorLabel: errorTag ? ERROR_LABELS[errorTag] : null,
    errorSummary,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

function evaluateIntercambioFallido(challenge, blocks) {
  const order = getBlockOrderIds(blocks);
  const validStructure =
    order.length === 3 &&
    order[0] === 'b1' &&
    ((order[1] === 'b2' && order[2] === 'b3') || (order[1] === 'b3' && order[2] === 'b2'));

  if (!validStructure) {
    return buildOrderFailure(
      challenge,
      blocks,
      'La variable temporal "temp" debe declararse e inicializarse primero (bloque 1) antes de sobrescribir cualquiera de las dos direcciones de memoria.'
    );
  }

  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');

  const tempSrc = getFieldValue(b1, 'tempSrc', 'a');
  const lhsA = getFieldValue(b2, 'lhsA', 'a');
  const rhsA = getFieldValue(b2, 'rhsA', 'b');
  const lhsB = getFieldValue(b3, 'lhsB', 'b');
  const rhsB = getFieldValue(b3, 'rhsB', 'temp');

  const hasPointerNoDeref =
    lhsA === 'a' || lhsB === 'b' || tempSrc === 'a' || rhsA === 'b';
  const hasWrongInit = tempSrc === '0' || rhsB === '0';

  let detectedOverwrite = false;

  const testResults = challenge.testCases.map((tc) => {
    const [initX, initY] = tc.input;
    const mem = { x: initX, y: initY };
    let ptrA = 'x';
    let ptrB = 'y';
    let temp = 0;

    // Paso 1: b1 (int temp = tempSrc;)
    if (tempSrc === '*a') temp = mem[ptrA];
    else if (tempSrc === '*b') temp = mem[ptrB];
    else if (tempSrc === 'a') temp = 0x7fff0001; // dirección sin desreferenciar
    else temp = 0;

    // Pasos 2 y 3 en el orden real de los bloques
    for (const stepBlock of [blocks[1], blocks[2]]) {
      if (stepBlock.id === 'b2') {
        let val = 0;
        if (rhsA === '*b') val = mem[ptrB];
        else if (rhsA === 'temp') val = temp;
        else if (rhsA === 'b') val = ptrB;

        if (lhsA === '*a') {
          mem[ptrA] = typeof val === 'number' ? val : 0x7fff0002;
        } else if (lhsA === 'a') {
          // Solo cambia la copia local del puntero a; la memoria de x/y queda intacta
          if (rhsA === 'b') ptrA = ptrB;
        }
      } else if (stepBlock.id === 'b3') {
        let val = 0;
        if (rhsB === 'temp') val = temp;
        else if (rhsB === '*a') val = mem[ptrA];
        else val = 0;

        if (lhsB === '*b') {
          mem[ptrB] = typeof val === 'number' ? val : 0x7fff0002;
        } else if (lhsB === 'b') {
          // Solo cambia la copia local del puntero b; la memoria de x/y queda intacta
        }
      }
    }

    if (initX !== initY && mem.x === mem.y) {
      detectedOverwrite = true;
    }

    const actual = `x=${mem.x}, y=${mem.y}`;
    const passed = actual === tc.expected;
    let explanation = 'Los valores de x e y se intercambiaron correctamente en memoria.';

    if (!passed) {
      if (hasPointerNoDeref) {
        explanation =
          'Sin el operador de desreferencia (*), estás modificando copias locales de los punteros o guardando direcciones en lugar de leer/escribir los valores reales en memoria.';
      } else if (hasWrongInit) {
        explanation =
          'Usar la constante 0 destruye uno de los valores originales en lugar de conservarlo en temp.';
      } else if (rhsB === '*a' || (initX !== initY && mem.x === mem.y)) {
        explanation =
          'Sobrescribiste uno de los valores antes de rescatar la copia temporal, dejando ambas variables con el mismo dato.';
      } else {
        explanation = `Se esperaba ${tc.expected}, pero en memoria quedó ${actual}.`;
      }
    }

    return {
      id: tc.id,
      name: tc.name,
      inputLabel: tc.inputLabel,
      expected: tc.expected,
      actual,
      passed,
      isEdgeCase: Boolean(tc.isEdgeCase),
      explanation,
    };
  });

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;

  let errorTag = null;
  let errorSummary =
    '¡Magistral! Desreferenciaste ambos punteros (*a y *b) y usaste temp para intercambiar los valores reales en memoria.';

  if (!allPassed) {
    if (hasPointerNoDeref) {
      errorTag = 'pointer_no_deref';
      errorSummary =
        'Falta desreferenciar con (*): estás operando sobre copias locales de los punteros en lugar de la memoria apuntada.';
    } else if (hasWrongInit) {
      errorTag = 'wrong_init';
      errorSummary =
        'Asignar la constante 0 sobrescribe los datos originales en lugar de preservarlos con la variable temporal.';
    } else if (detectedOverwrite || rhsB === '*a') {
      errorTag = 'swap_overwrite';
      errorSummary =
        'Uno de los valores se sobrescribió antes de completar el intercambio con temp, duplicando el mismo número en ambas variables.';
    } else {
      errorTag = 'logic_error';
      errorSummary = 'El intercambio no dejó los valores esperados en *a y *b.';
    }
  }

  const { fullCode, lines } = generateCCode(challenge, blocks);
  return {
    passed: allPassed,
    score: Math.round((passedCount / testResults.length) * 100),
    passedCount,
    totalCount: testResults.length,
    errorTag,
    errorLabel: errorTag ? ERROR_LABELS[errorTag] : null,
    errorSummary,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

function buildMemoryTraceGuardia(challenge, blocks) {
  const b1 = findBlock(blocks, 'b1');
  const op = getFieldValue(b1, 'op', '=');
  const spec = challenge.evalSpec;
  const varName = spec?.varName || 'codigo';
  const threshold = spec?.threshold ?? 1234;
  const sampleVal = threshold === 0 ? 1 : 0;
  const isAssign = op === '=';

  const cells = [
    {
      name: varName,
      address: '0x7ffd00',
      type: 'int',
      initialValue: String(sampleVal),
      currentValue: isAssign ? String(threshold) : String(sampleVal),
      status: isAssign ? 'warning' : 'normal',
      pointsTo: null,
      note: isAssign
        ? `Sobrescrito por "${varName} = ${threshold}" dentro del if`
        : 'Valor intacto en memoria (solo lectura)',
    },
  ];

  const steps = [
    {
      step: 1,
      blockId: 'b1',
      code: `if (${varName} ${op} ${threshold})`,
      detail: isAssign
        ? `Asigna ${threshold} a ${varName} en 0x7ffd00; la expresión devuelve ${threshold} (verdadero).`
        : `Compara ${varName} (${sampleVal}) ${op} ${threshold} sin modificar 0x7ffd00.`,
      status: isAssign ? 'warning' : 'ok',
    },
  ];

  return {
    sampleInputLabel: `${varName} = ${sampleVal}`,
    hasMemoryHazard: isAssign,
    hazardMessage: isAssign
      ? `Escritura accidental en memoria: "=" sobrescribió ${varName} con ${threshold}.`
      : null,
    cells,
    steps,
  };
}

function buildMemoryTraceSuma(challenge, blocks) {
  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');
  const initSuma = getFieldValue(b1, 'initSuma', '0');
  const start = Number(getFieldValue(b2, 'start', '1'));
  const cond = getFieldValue(b2, 'cond', '<');
  const step = getFieldValue(b2, 'step', 'i++');
  const accum = getFieldValue(b3, 'accum', '+=');

  const n = 5;
  const initialSumaVal = initSuma === 'n' ? n : Number(initSuma);
  let suma = initialSumaVal;
  let i = start;
  let iterations = 0;
  let infinite = false;
  const steps = [
    {
      step: 1,
      blockId: 'b1',
      code: `int suma = ${initSuma};`,
      detail: `Reserva suma en 0x7ffd04 con valor inicial ${suma}.`,
      status: initSuma === '0' ? 'ok' : 'warning',
    },
  ];

  const checkCond = (val) => {
    if (cond === '<') return val < n;
    if (cond === '<=') return val <= n;
    if (cond === '>') return val > n;
    if (cond === '!=') return val !== n;
    return false;
  };

  while (checkCond(i)) {
    iterations++;
    if (iterations > 20) {
      infinite = true;
      steps.push({
        step: steps.length + 1,
        blockId: 'b2',
        code: `for (i = ${i}; ...)`,
        detail: 'Bucle infinito detectado: la condición nunca se vuelve falsa.',
        status: 'error',
      });
      break;
    }
    if (accum === '+=') suma += i;
    else if (accum === '-=') suma -= i;
    else if (accum === '=') suma = i;

    if (steps.length < 8) {
      steps.push({
        step: steps.length + 1,
        blockId: 'b3',
        code: `suma ${accum} i; // i=${i}`,
        detail: `Iteración ${iterations}: suma pasa a ${suma}.`,
        status: accum === '+=' ? 'ok' : 'warning',
      });
    }

    if (step === 'i++') i += 1;
    else if (step === 'i += 2') i += 2;
    else if (step === 'i--') i -= 1;
  }

  const cells = [
    {
      name: 'n',
      address: '0x7ffd00',
      type: 'int',
      initialValue: String(n),
      currentValue: String(n),
      status: 'normal',
      pointsTo: null,
      note: 'Parámetro de entrada',
    },
    {
      name: 'suma',
      address: '0x7ffd04',
      type: 'int',
      initialValue: String(initialSumaVal),
      currentValue: String(suma),
      status: suma !== initialSumaVal ? 'updated' : 'warning',
      pointsTo: null,
      note: `Acumulador tras ${iterations} iteración(es)`,
    },
    {
      name: 'i',
      address: '0x7ffd08',
      type: 'int',
      initialValue: String(start),
      currentValue: String(i),
      status: infinite ? 'warning' : 'updated',
      pointsTo: null,
      note: infinite ? 'No converge al límite' : `Valor final de salida del bucle`,
    },
  ];

  return {
    sampleInputLabel: 'n = 5',
    hasMemoryHazard: infinite,
    hazardMessage: infinite ? 'Bucle infinito: el contador i nunca alcanza la condición de parada.' : null,
    cells,
    steps,
  };
}

function buildMemoryTraceValorFantasma(blocks) {
  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');

  const maxInit = getFieldValue(b1, 'maxInit', 'int maximo;');
  const start = Number(getFieldValue(b2, 'start', '0'));
  const cond = getFieldValue(b2, 'cond', '<=');
  const limit = Number(getFieldValue(b2, 'limit', '5'));
  const cmp = getFieldValue(b3, 'cmp', '>');

  const notas = [-5, -2, -9, -1, -4];
  const isUninitialized = maxInit === 'int maximo;';
  const isZeroInit = maxInit === 'int maximo = 0;';
  const isHundredInit = maxInit === 'int maximo = 100;';

  let maximo = isUninitialized ? 32767 : isZeroInit ? 0 : isHundredInit ? 100 : notas[0];
  let oobIndex = null;
  const steps = [
    {
      step: 1,
      blockId: 'b1',
      code: maxInit,
      detail: isUninitialized
        ? 'maximo reservado en 0x7ffd00 sin inicializar: contiene basura residual (32767).'
        : `maximo inicializado en 0x7ffd00 con ${maximo}.`,
      status: isUninitialized ? 'error' : isZeroInit || isHundredInit ? 'warning' : 'ok',
    },
  ];

  for (let i = start; cond === '<' ? i < limit : i <= limit; i++) {
    if (i >= notas.length || i < 0) {
      oobIndex = i;
      steps.push({
        step: steps.length + 1,
        blockId: 'b2',
        code: `notas[${i}]`,
        detail: `Acceso ilegal fuera de límites (0x7ffd24): notas[5] no pertenece al array.`,
        status: 'error',
      });
      break;
    }
    const val = notas[i];
    const condMatch = cmp === '>' ? val > maximo : cmp === '<' ? val < maximo : val === maximo;
    if (condMatch) {
      maximo = val;
      steps.push({
        step: steps.length + 1,
        blockId: 'b4',
        code: `maximo = notas[${i}];`,
        detail: `Actualiza maximo a ${val}.`,
        status: 'ok',
      });
    }
  }

  const cells = [
    {
      name: 'maximo',
      address: '0x7ffd00',
      type: 'int',
      initialValue: isUninitialized ? '32767 (basura)' : String(isZeroInit ? 0 : isHundredInit ? 100 : notas[0]),
      currentValue: isUninitialized ? '32767 (basura)' : String(maximo),
      status: isUninitialized ? 'garbage' : isZeroInit || isHundredInit ? 'warning' : 'updated',
      pointsTo: null,
      note: isUninitialized ? 'Sin inicializar: basura del stack' : 'Candidato máximo',
    },
    ...notas.map((val, idx) => ({
      name: `notas[${idx}]`,
      address: `0x7ffd${(0x10 + idx * 4).toString(16)}`,
      type: 'int',
      initialValue: String(val),
      currentValue: String(val),
      status: 'normal',
      pointsTo: null,
      note: `Índice válido ${idx}`,
    })),
  ];

  if (oobIndex !== null) {
    cells.push({
      name: `notas[${oobIndex}]`,
      address: '0x7ffd24',
      type: 'int (OOB)',
      initialValue: '???',
      currentValue: 'ILEGAL',
      status: 'oob',
      pointsTo: null,
      note: 'Memoria fuera del array notas[5]',
    });
  }

  const hasMemoryHazard = isUninitialized || oobIndex !== null;
  let hazardMessage = null;
  if (isUninitialized && oobIndex !== null) {
    hazardMessage = 'Doble peligro: variable sin inicializar (basura en pila) y lectura fuera de límites en notas[5].';
  } else if (isUninitialized) {
    hazardMessage = 'Variable maximo sin inicializar: contiene basura de memoria (32767).';
  } else if (oobIndex !== null) {
    hazardMessage = `Desbordamiento de array: lectura ilegal en notas[${oobIndex}].`;
  }

  return {
    sampleInputLabel: 'notas = {-5, -2, -9, -1, -4}',
    hasMemoryHazard,
    hazardMessage,
    cells,
    steps,
  };
}

function buildMemoryTraceIntercambio(blocks) {
  const b1 = findBlock(blocks, 'b1');
  const b2 = findBlock(blocks, 'b2');
  const b3 = findBlock(blocks, 'b3');

  const tempSrc = getFieldValue(b1, 'tempSrc', 'a');
  const lhsA = getFieldValue(b2, 'lhsA', 'a');
  const rhsA = getFieldValue(b2, 'rhsA', 'b');
  const lhsB = getFieldValue(b3, 'lhsB', 'b');
  const rhsB = getFieldValue(b3, 'rhsB', 'temp');

  const mem = { x: 10, y: 25 };
  let ptrA = 'x';
  let ptrB = 'y';
  let temp = 0;

  const hasPointerNoDeref = lhsA === 'a' || lhsB === 'b' || tempSrc === 'a' || rhsA === 'b';
  const steps = [];

  if (tempSrc === '*a') temp = mem[ptrA];
  else if (tempSrc === '*b') temp = mem[ptrB];
  else if (tempSrc === 'a') temp = '0x7ffd00 (dir)';
  else temp = 0;

  steps.push({
    step: 1,
    blockId: 'b1',
    code: `int temp = ${tempSrc};`,
    detail: `temp (0x7ffd08) = ${temp}.`,
    status: tempSrc === '*a' || tempSrc === '*b' ? 'ok' : 'warning',
  });

  const ordered = [blocks[1], blocks[2]].filter(Boolean);
  for (const stepBlock of ordered) {
    if (stepBlock.id === 'b2') {
      const val = rhsA === '*b' ? mem[ptrB] : rhsA === 'temp' ? temp : '0x7ffd04';
      if (lhsA === '*a') {
        mem[ptrA] = typeof val === 'number' ? val : 0;
      } else if (lhsA === 'a' && rhsA === 'b') {
        ptrA = ptrB;
      }
      steps.push({
        step: steps.length + 1,
        blockId: 'b2',
        code: `${lhsA} = ${rhsA};`,
        detail:
          lhsA === '*a'
            ? `Escribe ${val} en memoria apuntada por a (${ptrA}).`
            : 'Modifica solo la copia local del puntero a; x e y no cambian.',
        status: lhsA === '*a' && rhsA !== 'b' ? 'ok' : 'warning',
      });
    } else if (stepBlock.id === 'b3') {
      const val = rhsB === 'temp' ? temp : rhsB === '*a' ? mem[ptrA] : 0;
      if (lhsB === '*b') {
        mem[ptrB] = typeof val === 'number' ? val : 0;
      }
      steps.push({
        step: steps.length + 1,
        blockId: 'b3',
        code: `${lhsB} = ${rhsB};`,
        detail:
          lhsB === '*b'
            ? `Escribe ${val} en memoria apuntada por b (${ptrB}).`
            : 'Modifica solo la copia local del puntero b; x e y no cambian.',
        status: lhsB === '*b' ? 'ok' : 'warning',
      });
    }
  }

  const cells = [
    {
      name: 'x',
      address: '0x7ffd00',
      type: 'int',
      initialValue: '10',
      currentValue: String(mem.x),
      status: mem.x !== 10 ? 'updated' : 'normal',
      pointsTo: null,
      note: 'Variable original en main()',
    },
    {
      name: 'y',
      address: '0x7ffd04',
      type: 'int',
      initialValue: '25',
      currentValue: String(mem.y),
      status: mem.y !== 25 ? 'updated' : 'normal',
      pointsTo: null,
      note: 'Variable original en main()',
    },
    {
      name: 'temp',
      address: '0x7ffd08',
      type: 'int',
      initialValue: '0',
      currentValue: String(temp),
      status: typeof temp === 'string' ? 'warning' : 'updated',
      pointsTo: null,
      note: 'Copia temporal en stack',
    },
    {
      name: 'a',
      address: '0x7ffd10',
      type: 'int*',
      initialValue: '0x7ffd00',
      currentValue: ptrA === 'x' ? '0x7ffd00' : '0x7ffd04',
      status: ptrA !== 'x' ? 'warning' : 'normal',
      pointsTo: ptrA === 'x' ? '0x7ffd00' : '0x7ffd04',
      note: `Puntero local que apunta a ${ptrA}`,
    },
    {
      name: 'b',
      address: '0x7ffd18',
      type: 'int*',
      initialValue: '0x7ffd04',
      currentValue: ptrB === 'y' ? '0x7ffd04' : '0x7ffd00',
      status: 'normal',
      pointsTo: ptrB === 'y' ? '0x7ffd04' : '0x7ffd00',
      note: `Puntero local que apunta a ${ptrB}`,
    },
  ];

  return {
    sampleInputLabel: 'x = 10, y = 25',
    hasMemoryHazard: hasPointerNoDeref,
    hazardMessage: hasPointerNoDeref
      ? 'Punteros sin desreferenciar (*): las variables originales x e y no se intercambian.'
      : null,
    cells,
    steps,
  };
}

function buildMemoryTraceAiBlocks(challenge, blocks) {
  const solution = challenge.evalSpec?.solution || { order: [], fields: {} };
  const expectedOrder = Array.isArray(solution.order) ? solution.order : [];
  const solutionFields = solution.fields || {};
  const langLabel = (challenge.language || 'c').toUpperCase();

  const steps = [];
  const cells = [];
  let cellIdx = 0;

  blocks.forEach((block, idx) => {
    const renderedCode = renderBlockTemplate(block.cTemplate, block).trim();
    const renderedLabel = renderBlockTemplate(block.label || block.cTemplate, block).trim();
    const orderMatch = expectedOrder[idx] === block.id;
    const expectedForBlock = solutionFields[block.id] || {};
    let fieldsMatch = true;

    for (const [key, correct] of Object.entries(expectedForBlock)) {
      const chosen = getFieldValue(block, key, '');
      const ok = String(chosen) === String(correct);
      if (!ok) fieldsMatch = false;
      cells.push({
        name: key,
        address: `0x7ffd${(cellIdx * 4).toString(16).padStart(2, '0')}`,
        type: langLabel,
        initialValue: String(chosen || '—'),
        currentValue: String(chosen || '—'),
        status: ok ? 'updated' : 'warning',
        pointsTo: null,
        note: `Bloque ${idx + 1}`,
      });
      cellIdx += 1;
    }

    steps.push({
      step: idx + 1,
      blockId: block.id,
      code: renderedCode,
      detail: renderedLabel || renderedCode,
      status: orderMatch && fieldsMatch ? 'ok' : 'warning',
    });
  });

  if (cells.length === 0) {
    const orderOk =
      blocks.length === expectedOrder.length && blocks.every((b, idx) => b.id === expectedOrder[idx]);
    cells.push({
      name: 'estructura',
      address: '0x7ffd00',
      type: langLabel,
      initialValue: `${blocks.length} bloques`,
      currentValue: orderOk ? 'Orden correcto' : 'Revisar orden',
      status: orderOk ? 'updated' : 'warning',
      pointsTo: null,
      note: 'Estructura secuencial de bloques',
    });
  }

  return {
    sampleInputLabel: challenge.title || 'Traza de bloques',
    hasMemoryHazard: false,
    hazardMessage: null,
    cells,
    steps,
  };
}

export function buildMemoryTrace(challengeOrSlug, blocks) {
  const challenge =
    typeof challengeOrSlug === 'string'
      ? getChallengeDefinitionBySlug(challengeOrSlug)
      : challengeOrSlug;
  if (!challenge) return null;
  const safeBlocks = Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks;

  if (challenge.slug === 'guardia-acceso' || challenge.evalSpec?.templateType === 'condition_guard') {
    return buildMemoryTraceGuardia(challenge, safeBlocks);
  }
  if (challenge.slug === 'suma-incompleta' || challenge.evalSpec?.templateType === 'loop_accumulator') {
    return buildMemoryTraceSuma(challenge, safeBlocks);
  }
  if (challenge.slug === 'valor-fantasma') {
    return buildMemoryTraceValorFantasma(safeBlocks);
  }
  if (challenge.slug === 'intercambio-fallido') {
    return buildMemoryTraceIntercambio(safeBlocks);
  }
  if (challenge.evalSpec?.templateType === 'ai_blocks') {
    return buildMemoryTraceAiBlocks(challenge, safeBlocks);
  }
  return null;
}

function evaluateCustomConditionGuard(challenge, blocks) {
  const spec = challenge.evalSpec;
  const order = getBlockOrderIds(blocks);
  const validStructure =
    order.length === 5 &&
    order[0] === 'b1' &&
    order[2] === 'b3' &&
    order[4] === 'b5' &&
    ((order[1] === 'b2' && order[3] === 'b4') || (order[1] === 'b4' && order[3] === 'b2'));

  if (!validStructure) {
    return buildOrderFailure(challenge, blocks, 'El orden de los bloques if / else no es válido.');
  }

  const b1 = findBlock(blocks, 'b1');
  const op = getFieldValue(b1, 'op', spec.initialOp || '=');
  const ifReturnVal =
    blocks[1].id === 'b2'
      ? getFieldValue(blocks[1], 'trueMsg', spec.trueReturn)
      : getFieldValue(blocks[1], 'falseMsg', spec.falseReturn);
  const elseReturnVal =
    blocks[3].id === 'b4'
      ? getFieldValue(blocks[3], 'falseMsg', spec.falseReturn)
      : getFieldValue(blocks[3], 'trueMsg', spec.trueReturn);

  const testResults = challenge.testCases.map((tc) => {
    const val = tc.input;
    let condTrue = false;
    if (op === '=') condTrue = Boolean(spec.threshold);
    else if (op === '==') condTrue = val === spec.threshold;
    else if (op === '!=') condTrue = val !== spec.threshold;
    else if (op === '>=') condTrue = val >= spec.threshold;
    else if (op === '<=') condTrue = val <= spec.threshold;
    else if (op === '>') condTrue = val > spec.threshold;
    else if (op === '<') condTrue = val < spec.threshold;

    const actual = condTrue ? ifReturnVal : elseReturnVal;
    const passed = actual === tc.expected;
    return {
      id: tc.id,
      name: tc.name,
      inputLabel: tc.inputLabel,
      expected: tc.expected,
      actual,
      passed,
      isEdgeCase: Boolean(tc.isEdgeCase),
      explanation: passed
        ? 'Resultado correcto.'
        : op === '='
          ? `En C, "=" asigna ${spec.threshold} a ${spec.varName} en lugar de comparar.`
          : `Se esperaba ${tc.expected} pero se devolvió ${actual}.`,
    };
  });

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;
  let errorTag = null;
  let errorSummary = '¡Excelente! Todos los casos de prueba pasaron correctamente.';
  if (!allPassed) {
    if (op === '=') {
      errorTag = 'assignment_in_if';
      errorSummary = `Asignación (=) dentro del if: sobrescribe ${spec.varName} con ${spec.threshold}.`;
    } else if (op === spec.correctOp) {
      errorTag = 'inverted_branches';
      errorSummary = 'La condición es correcta pero los valores devueltos están invertidos.';
    } else {
      errorTag = 'wrong_comparator';
      errorSummary = `El operador "${op}" no coincide con la comparación requerida.`;
    }
  }

  const { fullCode, lines } = generateCCode(challenge, blocks);
  return {
    passed: allPassed,
    score: Math.round((passedCount / testResults.length) * 100),
    passedCount,
    totalCount: testResults.length,
    errorTag,
    errorLabel: errorTag ? ERROR_LABELS[errorTag] : null,
    errorSummary,
    generatedCCode: fullCode,
    cLines: lines,
    testResults,
  };
}

export function normalizeFreeBlocks(initialBlocks) {
  return (Array.isArray(initialBlocks) ? initialBlocks : []).map((b) => {
    const fields = {};
    for (const [key, field] of Object.entries(b.fields || {})) {
      const options = (field.options || []).map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : { value: String(opt.value), label: String(opt.label || opt.value) }
      );
      fields[key] = { value: String(field.value), options };
    }
    const hasFields = Object.keys(fields).length > 0;
    const cTemplate = String(b.cTemplate || '');
    const label = String(b.label || '').trim() || cTemplate.trim();
    return {
      id: String(b.id),
      category: b.category || 'action',
      indent: Number.isInteger(b.indent) ? b.indent : 0,
      editable: typeof b.editable === 'boolean' ? b.editable && hasFields : hasFields,
      label,
      cTemplate,
      fields,
    };
  });
}

export function buildCustomChallengeDefinition({
  title,
  subtitle,
  concept = 'Lógica en C',
  difficulty = 'Intermedio',
  description,
  goalSummary,
  cWrapperTop,
  cWrapperBottom,
  initialBlocks,
  evalSpec,
  language = 'c',
  mode = 'correction',
  createdBy = null,
}) {
  const baseSlug = String(title)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  const suffix = `${Date.now().toString(36).slice(-4)}-${crypto.randomBytes(2).toString('hex')}`;
  const slug = `${baseSlug || 'reto-custom'}-${suffix}`;

  if (evalSpec.templateType === 'ai_blocks') {
    const cleanMode = mode === 'learning' ? 'learning' : 'correction';
    const cleanLang = ['c', 'java', 'python'].includes(language) ? language : 'c';
    return {
      slug,
      title,
      subtitle: (subtitle && subtitle.trim()) || (cleanMode === 'learning' ? 'Construye el programa' : 'Ejercicio personalizado'),
      concept: (concept && concept.trim()) || 'Programación',
      difficulty,
      description,
      goalSummary: (goalSummary && goalSummary.trim()) || 'Completa y ordena los bloques para que el programa sea correcto.',
      cWrapperTop: cWrapperTop ?? '',
      cWrapperBottom: cWrapperBottom ?? '',
      initialBlocks: normalizeFreeBlocks(initialBlocks),
      testCases: [],
      evalSpec: {
        templateType: 'ai_blocks',
        solution: {
          order: evalSpec.solution.order,
          fields: evalSpec.solution.fields || {},
        },
        hints: evalSpec.hints || {},
      },
      language: cleanLang,
      mode: cleanMode,
      aiGenerated: false,
      createdBy,
    };
  }

  const finalSubtitle = (subtitle && subtitle.trim()) || 'Reto personalizado de C';

  if (evalSpec.templateType === 'condition_guard') {
    const { varName, threshold, correctOp, initialOp, trueReturn, falseReturn } = evalSpec;
    const evalExpected = (v) => {
      let ok = false;
      if (correctOp === '==') ok = v === threshold;
      else if (correctOp === '!=') ok = v !== threshold;
      else if (correctOp === '>=') ok = v >= threshold;
      else if (correctOp === '<=') ok = v <= threshold;
      else if (correctOp === '>') ok = v > threshold;
      else if (correctOp === '<') ok = v < threshold;
      return ok ? trueReturn : falseReturn;
    };

    const sampleInputs = [
      { id: 't1', name: 'Valor igual al umbral', input: threshold, isEdgeCase: false },
      { id: 't2', name: 'Caso límite: debajo del umbral', input: threshold - 1, isEdgeCase: true },
      { id: 't3', name: 'Valor superior al umbral', input: threshold + 10, isEdgeCase: false },
      { id: 't4', name: 'Caso límite: cero', input: 0, isEdgeCase: true },
    ];

    return {
      slug,
      title,
      subtitle: finalSubtitle,
      concept,
      difficulty,
      description,
      goalSummary: goalSummary || `Corrige la condición para comparar ${varName} con ${threshold}.`,
      cWrapperTop: `#include <stdio.h>\n\nconst char* evaluar_${varName}(int ${varName}) {`,
      cWrapperBottom: '}',
      initialBlocks: [
        {
          id: 'b1',
          category: 'condition',
          indent: 0,
          editable: true,
          label: `Si ${varName} {{op}} ${threshold} entonces {`,
          cTemplate: `    if (${varName} {{op}} ${threshold}) {`,
          fields: {
            op: {
              value: initialOp,
              options: [
                { value: '=', label: '= (asignar)' },
                { value: '==', label: '== (igual a)' },
                { value: '!=', label: '!= (distinto de)' },
                { value: '>=', label: '>= (mayor o igual)' },
                { value: '<=', label: '<= (menor o igual)' },
                { value: '>', label: '> (mayor que)' },
                { value: '<', label: '< (menor que)' },
              ],
            },
          },
        },
        {
          id: 'b2',
          category: 'output',
          indent: 1,
          editable: true,
          label: 'Devolver {{trueMsg}}',
          cTemplate: '        return {{trueMsg}};',
          fields: {
            trueMsg: {
              value: trueReturn,
              options: [
                { value: trueReturn, label: trueReturn },
                { value: falseReturn, label: falseReturn },
              ],
            },
          },
        },
        { id: 'b3', category: 'condition', indent: 0, editable: false, label: '} Si no {', cTemplate: '    } else {', fields: {} },
        {
          id: 'b4',
          category: 'output',
          indent: 1,
          editable: true,
          label: 'Devolver {{falseMsg}}',
          cTemplate: '        return {{falseMsg}};',
          fields: {
            falseMsg: {
              value: falseReturn,
              options: [
                { value: falseReturn, label: falseReturn },
                { value: trueReturn, label: trueReturn },
              ],
            },
          },
        },
        { id: 'b5', category: 'condition', indent: 0, editable: false, label: '}', cTemplate: '    }', fields: {} },
      ],
      testCases: sampleInputs.map((tc) => ({
        ...tc,
        inputLabel: `${varName} = ${tc.input}`,
        expected: evalExpected(tc.input),
      })),
      evalSpec,
      createdBy,
    };
  }

  // loop_accumulator
  const { startVal, correctCond, initialCond, accumOp } = evalSpec;
  const computeExpected = (n) => {
    let suma = 0;
    for (let i = startVal; correctCond === '<=' ? i <= n : i < n; i++) {
      if (accumOp === '+=') suma += i;
      else if (accumOp === '-=') suma -= i;
      else suma = i;
    }
    return String(suma);
  };

  return {
    slug,
    title,
    subtitle: finalSubtitle,
    concept,
    difficulty,
    description,
    goalSummary: goalSummary || `Ajusta el bucle for para acumular desde ${startVal} hasta n.`,
    cWrapperTop: '#include <stdio.h>\n\nint acumular_hasta(int n) {',
    cWrapperBottom: '}',
    initialBlocks: [
      {
        id: 'b1',
        category: 'init',
        indent: 0,
        editable: true,
        label: 'Inicializar suma = {{initSuma}}',
        cTemplate: '    int suma = {{initSuma}};',
        fields: {
          initSuma: {
            value: '0',
            options: [
              { value: '0', label: '0' },
              { value: '1', label: '1' },
              { value: 'n', label: 'n' },
            ],
          },
        },
      },
      {
        id: 'b2',
        category: 'loop',
        indent: 0,
        editable: true,
        label: 'Para i = {{start}}; mientras i {{cond}} n; paso {{step}} {',
        cTemplate: '    for (int i = {{start}}; i {{cond}} n; {{step}}) {',
        fields: {
          start: {
            value: String(startVal),
            options: [
              { value: '0', label: '0' },
              { value: '1', label: '1' },
              { value: '2', label: '2' },
            ],
          },
          cond: {
            value: initialCond,
            options: [
              { value: '<', label: '< (menor que)' },
              { value: '<=', label: '<= (menor o igual)' },
              { value: '>', label: '> (mayor que)' },
              { value: '!=', label: '!= (distinto de)' },
            ],
          },
          step: {
            value: 'i++',
            options: [
              { value: 'i++', label: 'i++ (+1)' },
              { value: 'i += 2', label: 'i += 2 (+2)' },
              { value: 'i--', label: 'i-- (-1)' },
            ],
          },
        },
      },
      {
        id: 'b3',
        category: 'action',
        indent: 1,
        editable: true,
        label: 'Acumular: suma {{accum}} i',
        cTemplate: '        suma {{accum}} i;',
        fields: {
          accum: {
            value: accumOp,
            options: [
              { value: '+=', label: '+= (sumar y guardar)' },
              { value: '-=', label: '-= (restar y guardar)' },
              { value: '=', label: '= (sobrescribir)' },
            ],
          },
        },
      },
      { id: 'b4', category: 'loop', indent: 0, editable: false, label: '}', cTemplate: '    }', fields: {} },
      { id: 'b5', category: 'output', indent: 0, editable: false, label: 'Devolver suma', cTemplate: '    return suma;', fields: {} },
    ],
    testCases: [
      { id: 't1', name: 'Acumular hasta 5', input: 5, inputLabel: 'n = 5', expected: computeExpected(5), isEdgeCase: false },
      { id: 't2', name: 'Caso límite: n = 1', input: 1, inputLabel: 'n = 1', expected: computeExpected(1), isEdgeCase: true },
      { id: 't3', name: 'Acumular hasta 8', input: 8, inputLabel: 'n = 8', expected: computeExpected(8), isEdgeCase: false },
      { id: 't4', name: 'Caso límite: n = 0', input: 0, inputLabel: 'n = 0', expected: computeExpected(0), isEdgeCase: true },
    ],
    evalSpec,
    createdBy,
  };
}

export function evaluateSubmission(challengeOrSlug, blocks) {
  const challenge =
    typeof challengeOrSlug === 'string'
      ? getChallengeDefinitionBySlug(challengeOrSlug)
      : challengeOrSlug;

  if (!challenge) {
    throw new Error(`Reto no encontrado: ${challengeOrSlug}`);
  }

  const safeBlocks = Array.isArray(blocks) && blocks.length > 0 ? blocks : challenge.initialBlocks;
  let result;

  if (challenge.slug === 'guardia-acceso') {
    result = evaluateGuardiaAcceso(challenge, safeBlocks);
  } else if (challenge.slug === 'suma-incompleta') {
    result = evaluateSumaIncompleta(challenge, safeBlocks);
  } else if (challenge.slug === 'valor-fantasma') {
    result = evaluateValorFantasma(challenge, safeBlocks);
  } else if (challenge.slug === 'intercambio-fallido') {
    result = evaluateIntercambioFallido(challenge, safeBlocks);
  } else if (challenge.evalSpec?.templateType === 'condition_guard') {
    result = evaluateCustomConditionGuard(challenge, safeBlocks);
  } else if (challenge.evalSpec?.templateType === 'loop_accumulator') {
    result = evaluateSumaIncompleta(challenge, safeBlocks);
  } else if (challenge.evalSpec?.templateType === 'ai_blocks') {
    const { fullCode, lines } = generateCCode(challenge, safeBlocks);
    const aiResult = evaluateAiBlocks(challenge, safeBlocks);
    result = {
      ...aiResult,
      errorLabel: aiResult.errorTag ? ERROR_LABELS[aiResult.errorTag] : null,
      generatedCCode: fullCode,
      cLines: lines,
    };
  } else {
    throw new Error(`Evaluador no definido para el reto: ${challenge.slug}`);
  }

  return {
    ...result,
    memoryTrace: buildMemoryTrace(challenge, safeBlocks),
  };
}
