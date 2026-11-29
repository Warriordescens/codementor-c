const START_ID = 'flow:start';
const END_ID = 'flow:end';

// Las funciones aceptan `undefined` (p. ej. el bloque "siguiente" al último de un programa a medias).
function blockCode(block) {
  if (!block) return '';
  return String(block.cTemplate || block.c_template || block.code || block.template || block.label || '')
    .replace(/\{\{\w+\}\}/g, '')
    .trim();
}

function isElseHeader(block) {
  if (!block) return false;
  return /\belse\b/i.test(blockCode(block)) || /^(si no|else)\b/i.test(String(block.label || '').trim());
}

function isClosingBlock(block) {
  if (!block) return false;
  return /^\}\s*;?$/.test(blockCode(block)) || /^\}\s*;?$/.test(String(block.label || '').trim());
}

function isControlHeader(block) {
  if (!block) return false;
  return ['condition', 'loop'].includes(block.category) && !isElseHeader(block) && !isClosingBlock(block);
}

function indentOf(block) {
  const indent = Number(block.indent);
  return Number.isFinite(indent) ? Math.max(0, indent) : 0;
}

function findIndentBoundary(blocks, index) {
  const indent = indentOf(blocks[index]);
  for (let next = index + 1; next < blocks.length; next += 1) {
    if (isClosingBlock(blocks[next])) continue;
    if (indentOf(blocks[next]) <= indent) return next;
  }
  return blocks.length;
}

function buildControlRanges(blocks) {
  const closingFor = new Map();
  const stack = [];

  blocks.forEach((block, index) => {
    const code = blockCode(block);
    for (const token of code.match(/[{}]/g) || []) {
      if (token === '}') {
        const openingIndex = stack.pop();
        if (openingIndex !== undefined) closingFor.set(openingIndex, index);
      } else if (isControlHeader(block) || isElseHeader(block)) {
        stack.push(index);
      }
    }
  });

  const controls = blocks.flatMap((block, index) => {
    if (!isControlHeader(block)) return [];
    const explicitClose = closingFor.get(index);
    const closeIndex = explicitClose ?? findIndentBoundary(blocks, index);
    const hasClosingToken = explicitClose !== undefined;
    const control = {
      index,
      type: block.category,
      closeIndex,
      hasClosingToken,
      bodyEnd: closeIndex,
      endExclusive: hasClosingToken ? closeIndex + 1 : closeIndex,
      elseIndex: null,
      elseCloseIndex: null,
      elseHasClosingToken: false,
    };

    if (block.category === 'condition') {
      const possibleElse = isElseHeader(blocks[closeIndex])
        ? closeIndex
        : hasClosingToken && isElseHeader(blocks[closeIndex + 1])
          ? closeIndex + 1
          : null;
      if (possibleElse !== null) {
        control.elseIndex = possibleElse;
        const explicitElseClose = closingFor.get(possibleElse);
        control.elseHasClosingToken = explicitElseClose !== undefined;
        control.elseCloseIndex = explicitElseClose ?? findIndentBoundary(blocks, possibleElse);
        control.endExclusive = control.elseHasClosingToken
          ? control.elseCloseIndex + 1
          : control.elseCloseIndex;
      }
    }

    return [control];
  });

  return { closingFor, controls };
}

function nodeId(block, index) {
  return `flow:block:${String(block.id ?? index)}`;
}

function firstVisibleIndex(blocks, visibleIndexes, start, end) {
  return visibleIndexes.find((index) => index >= start && index < end) ?? null;
}

function lastVisibleIndex(visibleIndexes, start, end) {
  for (let index = visibleIndexes.length - 1; index >= 0; index -= 1) {
    if (visibleIndexes[index] >= start && visibleIndexes[index] < end) return visibleIndexes[index];
  }
  return null;
}

function makeNode(block, index, visibleOrder, centerX) {
  const isElse = isElseHeader(block);
  const code = blockCode(block);
  const kind = isElse
    ? 'branch'
    : block.category === 'condition' || block.category === 'loop'
      ? 'decision'
      : block.category === 'output'
        ? 'output'
        : 'process';

  return {
    id: nodeId(block, index),
    kind,
    block,
    index,
    label: isElse && isClosingBlock(block) ? 'Si no' : block.label || code,
    x: centerX + Math.min(indentOf(block), 3) * 260,
    y: 120 + visibleOrder * 178,
    indent: indentOf(block),
  };
}

/** Builds a visual control-flow graph from the same ordered blocks consumed by the evaluator. */
export function createFlowchartModel(blocks = []) {
  const sourceBlocks = Array.isArray(blocks) ? blocks : [];
  const { controls } = buildControlRanges(sourceBlocks);
  const visibleIndexes = sourceBlocks.flatMap((block, index) => (isClosingBlock(block) ? [] : [index]));
  const centerX = 540;
  const nodes = [
    { id: START_ID, kind: 'terminal', label: 'Inicio', x: centerX + 55, y: 28, index: -1 },
    ...visibleIndexes.map((index, order) => makeNode(sourceBlocks[index], index, order, centerX)),
  ];
  const nodeByIndex = new Map(visibleIndexes.map((index, order) => [index, nodes[order + 1]]));
  const endY = 120 + visibleIndexes.length * 178;
  nodes.push({ id: END_ID, kind: 'terminal', label: 'Fin', x: centerX + 55, y: endY, index: sourceBlocks.length });

  const edges = [];
  const addEdge = (source, target, label = '') => {
    if (!source || !target || source === target && !label) return;
    if (edges.some((edge) => edge.source === source && edge.target === target && edge.label === label)) return;
    edges.push({ id: `${source}:${target}:${label}`, source, target, label });
  };
  const replaceOutgoing = (source, nextEdges) => {
    const retained = edges.filter((edge) => edge.source !== source);
    edges.splice(0, edges.length, ...retained);
    nextEdges.forEach(({ target, label = '' }) => addEdge(source, target, label));
  };

  if (visibleIndexes.length) {
    addEdge(START_ID, nodeByIndex.get(visibleIndexes[0]).id);
    visibleIndexes.forEach((index, order) => {
      const next = visibleIndexes[order + 1];
      addEdge(nodeByIndex.get(index).id, next === undefined ? END_ID : nodeByIndex.get(next).id);
    });
  } else {
    addEdge(START_ID, END_ID);
  }

  const parentOf = (control) =>
    controls
      .filter((candidate) => candidate.index < control.index && candidate.endExclusive >= control.endExclusive)
      .sort((a, b) => a.endExclusive - a.index - (b.endExclusive - b.index))[0] || null;

  const nextAfter = (control, visited = new Set()) => {
    if (visited.has(control.index)) return END_ID;
    visited.add(control.index);
    const parent = parentOf(control);
    const limit = parent ? parent.bodyEnd : sourceBlocks.length;
    for (let index = control.endExclusive; index < limit; index += 1) {
      if (nodeByIndex.has(index)) return nodeByIndex.get(index).id;
    }
    if (parent) {
      if (parent.type === 'loop') return nodeByIndex.get(parent.index)?.id || END_ID;
      return nextAfter(parent, visited);
    }
    for (let index = control.endExclusive; index < sourceBlocks.length; index += 1) {
      if (nodeByIndex.has(index)) return nodeByIndex.get(index).id;
    }
    return END_ID;
  };

  controls.forEach((control) => {
    const headerId = nodeByIndex.get(control.index)?.id;
    if (!headerId) return;

    const bodyFirst = firstVisibleIndex(sourceBlocks, visibleIndexes, control.index + 1, control.bodyEnd);
    const bodyLast = lastVisibleIndex(visibleIndexes, control.index + 1, control.bodyEnd);
    const afterControl = nextAfter(control);

    if (control.type === 'loop') {
      replaceOutgoing(headerId, [
        ...(bodyFirst === null ? [{ target: headerId, label: 'Sí' }] : [{ target: nodeByIndex.get(bodyFirst).id, label: 'Sí' }]),
        { target: afterControl, label: 'No' },
      ]);
      if (bodyLast !== null) {
        replaceOutgoing(nodeByIndex.get(bodyLast).id, [{ target: headerId, label: 'Repetir' }]);
      }
      return;
    }

    const elseId = control.elseIndex === null ? null : nodeByIndex.get(control.elseIndex)?.id;
    const elseFirst =
      control.elseIndex === null
        ? null
        : firstVisibleIndex(sourceBlocks, visibleIndexes, control.elseIndex + 1, control.elseCloseIndex);
    const elseLast =
      control.elseIndex === null
        ? null
        : lastVisibleIndex(visibleIndexes, control.elseIndex + 1, control.elseCloseIndex);

    replaceOutgoing(headerId, [
      ...(bodyFirst === null ? [] : [{ target: nodeByIndex.get(bodyFirst).id, label: 'Sí' }]),
      { target: elseId || (elseFirst === null ? afterControl : nodeByIndex.get(elseFirst).id), label: 'No' },
    ]);

    if (bodyLast !== null) {
      const parent = parentOf(control);
      const continuesLoop = parent?.type === 'loop' && afterControl === nodeByIndex.get(parent.index)?.id;
      replaceOutgoing(nodeByIndex.get(bodyLast).id, [
        { target: afterControl, label: continuesLoop ? 'Repetir' : '' },
      ]);
    }
    if (elseId) {
      replaceOutgoing(elseId, [
        { target: elseFirst === null ? afterControl : nodeByIndex.get(elseFirst).id },
      ]);
    }
    if (elseLast !== null) replaceOutgoing(nodeByIndex.get(elseLast).id, [{ target: afterControl }]);
  });

  return {
    nodes,
    edges,
    width: Math.max(1480, ...nodes.map((node) => node.x + 360)),
    height: endY + 150,
  };
}

export { END_ID, START_ID };
