import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlowchartModel, END_ID, START_ID } from '../src/components/blocks/flowchartModel.js';

function edge(model, sourceId, targetId, label) {
  return model.edges.find(
    (item) => item.source === sourceId && item.target === targetId && item.label === label
  );
}

test('represents if/else as two branches that rejoin after the alternative', () => {
  const model = createFlowchartModel([
    { id: 'if', category: 'condition', indent: 0, label: 'Si es válido', cTemplate: 'if (valid) {' },
    { id: 'yes', category: 'action', indent: 1, label: 'Aceptar', cTemplate: 'accept();' },
    { id: 'if-close', category: 'condition', indent: 0, label: '}', cTemplate: '}' },
    { id: 'else', category: 'condition', indent: 0, label: 'Si no', cTemplate: '} else {' },
    { id: 'no', category: 'action', indent: 1, label: 'Rechazar', cTemplate: 'reject();' },
    { id: 'else-close', category: 'condition', indent: 0, label: '}', cTemplate: '}' },
    { id: 'result', category: 'output', indent: 0, label: 'Terminar', cTemplate: 'return 0;' },
  ]);

  assert.ok(edge(model, START_ID, 'flow:block:if', ''));
  assert.ok(edge(model, 'flow:block:if', 'flow:block:yes', 'Sí'));
  assert.ok(edge(model, 'flow:block:if', 'flow:block:else', 'No'));
  assert.ok(edge(model, 'flow:block:else', 'flow:block:no', ''));
  assert.ok(edge(model, 'flow:block:yes', 'flow:block:result', ''));
  assert.ok(edge(model, 'flow:block:no', 'flow:block:result', ''));
  assert.ok(edge(model, 'flow:block:result', END_ID, ''));
  assert.equal(model.nodes.some((node) => node.id.includes('if-close') || node.id.includes('else-close')), false);
});

test('represents loops with an exit path and a back-edge, including nested conditions', () => {
  const model = createFlowchartModel([
    { id: 'loop', category: 'loop', indent: 0, label: 'Mientras queden valores', cTemplate: 'while (has_next) {' },
    { id: 'condition', category: 'condition', indent: 1, label: 'Si es par', cTemplate: 'if (even) {' },
    { id: 'action', category: 'action', indent: 2, label: 'Contar', cTemplate: 'count++;' },
    { id: 'condition-close', category: 'condition', indent: 1, label: '}', cTemplate: '}' },
    { id: 'loop-close', category: 'loop', indent: 0, label: '}', cTemplate: '}' },
    { id: 'output', category: 'output', indent: 0, label: 'Devolver resultado', cTemplate: 'return count;' },
  ]);

  assert.ok(edge(model, 'flow:block:loop', 'flow:block:condition', 'Sí'));
  assert.ok(edge(model, 'flow:block:loop', 'flow:block:output', 'No'));
  assert.ok(edge(model, 'flow:block:condition', 'flow:block:action', 'Sí'));
  assert.ok(edge(model, 'flow:block:condition', 'flow:block:loop', 'No'));
  assert.ok(edge(model, 'flow:block:action', 'flow:block:loop', 'Repetir'));
});

test('uses a direct start-to-end path for an empty exercise', () => {
  const model = createFlowchartModel([]);
  assert.equal(model.nodes.length, 2);
  assert.ok(edge(model, START_ID, END_ID, ''));
});

test('supports partially built programs that end in a condition or loop (learning-mode builder)', () => {
  const lonelyCondition = [{ id: 'c', category: 'condition', indent: 0, label: 'Si nota es {{op}} 85' }];
  const conditionModel = createFlowchartModel(lonelyCondition);
  assert.equal(conditionModel.nodes.length, 3);
  assert.ok(conditionModel.edges.some((e) => e.source === 'flow:block:c' && e.target === END_ID));

  const loopAtEnd = [
    { id: 'i', category: 'init', indent: 0, label: 'int total = 0;' },
    { id: 'l', category: 'loop', indent: 0, label: 'Mientras i < 10' },
  ];
  const loopModel = createFlowchartModel(loopAtEnd);
  assert.equal(loopModel.nodes.length, 4);
  assert.ok(loopModel.edges.some((e) => e.source === START_ID));
});
