/** Evaluación de ejercicios "ai_blocks": compara con la solución sin revelarla. */
export function evaluateAiBlocks(challenge, blocks) {
  const { solution, hints = {} } = challenge.evalSpec;
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const order = blocks.map((b) => b.id);
  const orderOk = order.length === solution.order.length && order.every((id, i) => id === solution.order[i]);

  const testResults = [];
  testResults.push({
    id: 'order',
    name: 'Orden de las líneas',
    inputLabel: 'Estructura del programa',
    expected: 'Orden correcto',
    actual: orderOk ? 'Orden correcto' : 'Hay líneas fuera de sitio',
    passed: orderOk,
    isEdgeCase: false,
    explanation: orderOk ? 'Las líneas están en el orden correcto.' : 'Revisa qué tiene que pasar antes y qué después en el programa.',
  });

  let n = 0;
  for (const id of solution.order) {
    const correctFields = solution.fields[id] || {};
    const block = byId.get(id);
    for (const [key, correct] of Object.entries(correctFields)) {
      n += 1;
      const chosen = block?.fields?.[key]?.value ?? block?.fields?.[key];
      const ok = String(chosen) === String(correct);
      const lineNo = solution.order.indexOf(id) + 1;
      testResults.push({
        id: `${id}.${key}`,
        name: `Línea ${lineNo}: selector «${key}»`,
        inputLabel: String(block?.label || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (k === key ? '[ ? ]' : '…')),
        expected: 'Valor correcto',
        actual: ok ? 'Valor correcto' : `«${chosen}» no es correcto`,
        passed: ok,
        isEdgeCase: false,
        explanation: ok ? hints[id]?.[key]?.explanation || 'Correcto.' : hints[id]?.[key]?.hint || 'Piensa qué debe hacer esta línea.',
      });
    }
  }

  const passedCount = testResults.filter((t) => t.passed).length;
  const allPassed = passedCount === testResults.length;
  const wrongFields = testResults.filter((t) => !t.passed && t.id !== 'order').length;
  const errorTag = allPassed ? null : !orderOk ? 'block_order' : 'logic_error';
  const errorSummary = allPassed
    ? '¡Excelente! El programa es correcto.'
    : [!orderOk ? 'el orden de las líneas no es correcto' : null, wrongFields ? `${wrongFields} selector(es) con un valor incorrecto` : null]
        .filter(Boolean)
        .join(' y ')
        .replace(/^./, (c) => c.toUpperCase()) + '.';

  return { passed: allPassed, score: Math.round((passedCount / testResults.length) * 100), passedCount, totalCount: testResults.length, errorTag, errorSummary, testResults, fieldChecks: n };
}
