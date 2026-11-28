/** Respuesta de ejemplo con el formato que devuelve OpenAI (salida estructurada). */
export function sampleAiExercise(overrides = {}) {
  return {
    title: 'Contar números pares',
    subtitle: 'Bucle for con contador',
    concept: 'Bucles for y operador %',
    description: 'Una app de deporte quiere saber cuántos días pares hay hasta el día n. Completa la función.',
    goalSummary: 'Cuenta los números pares entre 1 y n incluido.',
    functionSignature: 'int contar_pares(int n) {',
    blocks: [
      { category: 'init', indent: 0, code: 'int contador = {{ini}};', label: 'Inicializar contador = {{ini}}', fields: [
        { key: 'ini', correct: '0', options: ['0', '1', 'n'], hint: '¿Cuántos pares has contado antes de empezar?', explanation: 'Un contador empieza en 0.' },
      ] },
      { category: 'loop', indent: 0, code: 'for (int i = 1; i {{cond}} n; i++) {', label: 'Para i desde 1 mientras i {{cond}} n', fields: [
        { key: 'cond', correct: '<=', options: ['<', '<=', '>'], hint: '¿Debe incluirse el día n?', explanation: '<= incluye n.' },
      ] },
      { category: 'condition', indent: 1, code: 'if (i % 2 {{op}} 0) {', label: 'Si el resto de i entre 2 {{op}} 0', fields: [
        { key: 'op', correct: '==', options: ['=', '==', '!='], hint: '¿Comparas o asignas?', explanation: '== compara.' },
      ] },
      { category: 'action', indent: 2, code: 'contador++;', label: 'Sumar 1 al contador', fields: [] },
      { category: 'condition', indent: 1, code: '}', label: '}', fields: [] },
      { category: 'loop', indent: 0, code: '}', label: '}', fields: [] },
      { category: 'output', indent: 0, code: 'return contador;', label: 'Devolver contador', fields: [] },
    ],
    initialOrder: [0, 1, 2, 3, 4, 5, 6],
    initialValues: [
      { block: 1, key: 'cond', value: '<' },
      { block: 2, key: 'op', value: '=' },
    ],
    ...overrides,
  };
}

/** El mismo ejercicio escrito en Python (sin llaves, con ":" y sangría). */
export function samplePythonExercise() {
  return {
    ...sampleAiExercise(),
    functionSignature: 'def contar_pares(n)',
    blocks: [
      { category: 'init', indent: 0, code: 'contador = {{ini}}', label: 'contador = {{ini}}', fields: [
        { key: 'ini', correct: '0', options: ['0', '1', 'n'], hint: '¿Con cuántos empiezas?', explanation: 'Empieza en 0.' },
      ] },
      { category: 'loop', indent: 0, code: 'for i in range(1, {{fin}}):', label: 'Para i desde 1 hasta {{fin}}', fields: [
        { key: 'fin', correct: 'n + 1', options: ['n', 'n + 1', 'n - 1'], hint: '¿range incluye el final?', explanation: 'range excluye el final.' },
      ] },
      { category: 'condition', indent: 1, code: 'if i % 2 {{op}} 0:', label: 'Si i % 2 {{op}} 0', fields: [
        { key: 'op', correct: '==', options: ['=', '==', '!='], hint: '¿Comparas o asignas?', explanation: '== compara.' },
      ] },
      { category: 'action', indent: 2, code: 'contador += 1', label: 'Sumar 1', fields: [] },
      { category: 'condition', indent: 1, code: 'else:', label: 'Si no', fields: [] },
      { category: 'action', indent: 2, code: 'contador += 0', label: 'Nada', fields: [] },
      { category: 'output', indent: 0, code: 'return contador', label: 'Devolver contador', fields: [] },
    ],
    initialOrder: [0, 1, 2, 3, 4, 5, 6],
    initialValues: [{ block: 1, key: 'fin', value: 'n' }],
  };
}

/** Bloques de la solución de un ejercicio "ai_blocks" (a partir de su evalSpec). */
export function aiSolutionBlocks(challenge) {
  const { order, fields } = challenge.evalSpec.solution;
  const byId = new Map(challenge.initialBlocks.map((b) => [b.id, structuredClone(b)]));
  return order.map((id) => {
    const b = byId.get(id);
    for (const [key, value] of Object.entries(fields[id] || {})) b.fields[key].value = value;
    return b;
  });
}
