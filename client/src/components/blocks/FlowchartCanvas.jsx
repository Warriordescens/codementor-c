import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Minus, Plus, RotateCcw } from 'lucide-react';
import { t as tr } from '../../i18n';
import { BLOCK_CATEGORY_STYLE, getBlockFieldValue, normalizeBlockFields } from '../../utils/formatters';
import { createFlowchartModel } from './flowchartModel';

const NODE_SIZES = {
  terminal: { width: 190, height: 66 },
  process: { width: 330, height: 132 },
  output: { width: 330, height: 132 },
  decision: { width: 360, height: 174 },
  branch: { width: 250, height: 76 },
};

function categoryColor(category) {
  return {
    init: { edge: '#22d3ee', fill: '#083344', label: '#a5f3fc' },
    condition: { edge: '#a78bfa', fill: '#2e1065', label: '#ddd6fe' },
    loop: { edge: '#fbbf24', fill: '#451a03', label: '#fde68a' },
    action: { edge: '#818cf8', fill: '#1e1b4b', label: '#c7d2fe' },
    output: { edge: '#34d399', fill: '#022c22', label: '#a7f3d0' },
  }[category] || { edge: '#818cf8', fill: '#1e1b4b', label: '#c7d2fe' };
}

function blockTemplate(block) {
  return block.label || String(block.cTemplate || block.c_template || block.template || '').trim();
}

function renderBlockParts(block, onFieldChange, disabled) {
  const fields = normalizeBlockFields(block);
  const fieldsByKey = new Map(fields.map((field) => [field.key, field]));

  return String(blockTemplate(block)).split(/(\{\{\w+}})/g).map((part, index) => {
    const match = part.match(/^\{\{(\w+)}}$/);
    if (!match) return <span key={index} className="whitespace-pre-wrap">{part}</span>;

    const key = match[1];
    const field = fieldsByKey.get(key);
    const value = getBlockFieldValue(block, key);
    if (!field?.options?.length || block.editable === false) {
      return (
        <span key={index} className="mx-0.5 rounded bg-slate-950/60 px-1.5 py-0.5 text-indigo-100">
          {value || key}
        </span>
      );
    }

    return (
      <select
        key={index}
        value={value}
        aria-label={field.label || key}
        onChange={(event) => onFieldChange?.(block.id, key, event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        disabled={disabled}
        className="mx-0.5 max-w-[145px] cursor-pointer rounded-md border border-indigo-300/35 bg-slate-950/90 px-1.5 py-1 text-[11px] font-semibold text-indigo-100 outline-none focus:ring-2 focus:ring-indigo-400/50 disabled:opacity-60"
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value} className="bg-slate-900 text-slate-100">
            {option.label}
          </option>
        ))}
      </select>
    );
  });
}

function edgePath(edge, source, target) {
  const sourceSize = NODE_SIZES[source.kind] || NODE_SIZES.process;
  const targetSize = NODE_SIZES[target.kind] || NODE_SIZES.process;
  const sourceCenterX = source.x + sourceSize.width / 2;
  const targetCenterX = target.x + targetSize.width / 2;

  if (edge.label === 'Repetir') {
    const startX = source.x + sourceSize.width;
    const startY = source.y + sourceSize.height / 2;
    const endX = target.x + targetSize.width;
    const endY = target.y + targetSize.height / 2;
    const routeX = Math.max(startX, endX) + 52;
    return {
      d: `M ${startX} ${startY} H ${routeX} V ${endY} H ${endX}`,
      labelX: routeX,
      labelY: (startY + endY) / 2,
    };
  }

  if (edge.label === 'No') {
    const startX = source.x + sourceSize.width - 22;
    const startY = source.y + sourceSize.height / 2;
    const endY = target.y;
    const bendY = Math.max(startY + 28, endY - 28);
    return {
      d: `M ${startX} ${startY} V ${bendY} H ${targetCenterX} V ${endY}`,
      labelX: startX + 18,
      labelY: startY + 22,
    };
  }

  const startX = sourceCenterX;
  const startY = source.y + sourceSize.height;
  const endY = target.y;
  if (Math.abs(sourceCenterX - targetCenterX) < 2) {
    return { d: `M ${startX} ${startY} V ${endY}`, labelX: startX + 18, labelY: (startY + endY) / 2 };
  }

  const middleY = (startY + endY) / 2;
  return {
    d: `M ${startX} ${startY} V ${middleY} H ${targetCenterX} V ${endY}`,
    labelX: (startX + targetCenterX) / 2,
    labelY: middleY - 8,
  };
}

function FlowNode({
  node,
  position,
  blockIndex,
  blockCount,
  active,
  disabled,
  onFieldChange,
  onMoveBlock,
  onMoveNode,
  onHoverBlock,
}) {
  const size = NODE_SIZES[node.kind] || NODE_SIZES.process;
  if (node.kind === 'terminal') {
    return (
      <div
        className="absolute z-10 flex items-center justify-center rounded-full border-2 border-emerald-400/70 bg-emerald-950/90 px-5 text-sm font-bold tracking-wide text-emerald-100 shadow-lg shadow-emerald-950/40"
        style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      >
        {tr(node.label)}
      </div>
    );
  }

  const category = node.block?.category;
  const color = categoryColor(category);
  const categoryLabel = node.kind === 'branch' ? tr('RAMA SI NO') : BLOCK_CATEGORY_STYLE[category]?.label || '';
  const isDecision = node.kind === 'decision';
  const isOutput = node.kind === 'output';
  const isBranch = node.kind === 'branch';
  const displayLabel = isBranch ? node.label || tr('Si no') : node.label;

  return (
    <div
      className={`absolute z-10 transition-shadow ${active ? 'z-20 drop-shadow-[0_0_16px_rgba(129,140,248,0.45)]' : ''}`}
      style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      onMouseEnter={() => onHoverBlock?.(node.block.id)}
      onMouseLeave={() => onHoverBlock?.(null)}
      onFocus={() => onHoverBlock?.(node.block.id)}
    >
      {isDecision ? (
        <>
          <div
            className="absolute inset-0"
            style={{ clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)', backgroundColor: color.edge }}
          />
          <div
            className="absolute inset-[2px]"
            style={{ clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)', backgroundColor: '#0f172a' }}
          />
        </>
      ) : isOutput ? (
        <>
          <div
            className="absolute inset-0"
            style={{ clipPath: 'polygon(10% 0, 100% 0, 90% 100%, 0 100%)', backgroundColor: color.edge }}
          />
          <div
            className="absolute inset-[2px]"
            style={{ clipPath: 'polygon(10% 0, 100% 0, 90% 100%, 0 100%)', backgroundColor: color.fill }}
          />
        </>
      ) : (
        <div
          className={`absolute inset-0 border bg-slate-900/95 shadow-xl ${
            isBranch ? 'rounded-full' : 'rounded-2xl'
          }`}
          style={{ borderColor: `${color.edge}99`, backgroundColor: color.fill }}
        />
      )}

      <div className={`relative flex h-full flex-col ${isDecision ? 'justify-center px-[82px] py-7 text-center' : 'p-3.5'}`}>
        <div className={`flex min-w-0 items-center gap-2 ${isDecision ? 'justify-center' : ''}`}>
          <span
            className="shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-extrabold tracking-wider"
            style={{ borderColor: `${color.edge}80`, color: color.label, backgroundColor: `${color.edge}1a` }}
          >
            {categoryLabel}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label={tr('Mover bloque arriba')}
              title={tr('Mover bloque arriba')}
              disabled={disabled || blockIndex <= 0}
              onClick={() => onMoveBlock(blockIndex, -1)}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={tr('Mover bloque abajo')}
              title={tr('Mover bloque abajo')}
              disabled={disabled || blockIndex >= blockCount - 1}
              onClick={() => onMoveBlock(blockIndex, 1)}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={tr('Arrastra para mover este bloque en el plano')}
              title={tr('Arrastra para mover este bloque en el plano')}
              onPointerDown={(event) => onMoveNode(event, node.id)}
              onPointerMove={onMoveNode}
              onPointerUp={onMoveNode}
              onPointerCancel={onMoveNode}
              onKeyDown={(event) => {
                const delta = { ArrowUp: [0, -18], ArrowDown: [0, 18], ArrowLeft: [-18, 0], ArrowRight: [18, 0] }[event.key];
                if (!delta) return;
                event.preventDefault();
                onMoveNode(event, node.id, delta);
              }}
              className="flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300 active:cursor-grabbing"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div
          className={`mt-2 min-w-0 flex-1 font-mono text-[11px] leading-relaxed text-slate-100 ${
            isDecision ? 'max-h-[76px] overflow-auto' : 'overflow-auto'
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-y-1.5 break-words">
            {isBranch ? displayLabel : renderBlockParts(node.block, onFieldChange, disabled)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FlowchartCanvas({
  blocks = [],
  activeBlockId,
  submitting = false,
  onReorder,
  onFieldChange,
  onHoverBlock,
}) {
  const model = useMemo(() => createFlowchartModel(blocks), [blocks]);
  const [positions, setPositions] = useState({});
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef(null);
  const visiblePositions = useMemo(
    () => Object.fromEntries(model.nodes.map((node) => [node.id, positions[node.id] || { x: node.x, y: node.y }])),
    [model.nodes, positions]
  );
  const boardWidth = Math.max(
    model.width,
    ...model.nodes.map((node) => visiblePositions[node.id].x + (NODE_SIZES[node.kind]?.width || 330) + 120)
  );
  const boardHeight = Math.max(
    model.height,
    ...model.nodes.map((node) => visiblePositions[node.id].y + (NODE_SIZES[node.kind]?.height || 132) + 100)
  );
  const nodeById = new Map(model.nodes.map((node) => [node.id, node]));
  const indexById = new Map(blocks.map((block, index) => [`flow:block:${String(block.id ?? index)}`, index]));

  const handleNodeMove = (event, nodeId, keyboardDelta) => {
    if (keyboardDelta) {
      setPositions((current) => {
        const node = nodeById.get(nodeId);
        const position = current[nodeId] || { x: node.x, y: node.y };
        return { ...current, [nodeId]: { x: Math.max(12, position.x + keyboardDelta[0]), y: Math.max(12, position.y + keyboardDelta[1]) } };
      });
      return;
    }

    if (event.type === 'pointerdown') {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const node = nodeById.get(nodeId);
      const position = positions[nodeId] || { x: node.x, y: node.y };
      dragRef.current = { nodeId, pointerId: event.pointerId, x: event.clientX, y: event.clientY, position };
      return;
    }

    if (event.type === 'pointermove' && dragRef.current?.pointerId === event.pointerId) {
      const drag = dragRef.current;
      const dx = (event.clientX - drag.x) / zoom;
      const dy = (event.clientY - drag.y) / zoom;
      setPositions((current) => ({
        ...current,
        [drag.nodeId]: { x: Math.max(12, drag.position.x + dx), y: Math.max(12, drag.position.y + dy) },
      }));
      return;
    }

    if (event.type === 'pointerup' || event.type === 'pointercancel') dragRef.current = null;
  };

  const moveBlock = (index, delta) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    const reordered = blocks.slice();
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    onReorder?.(reordered);
  };

  const resetLayout = () => {
    setPositions({});
    setZoom(1);
  };

  return (
    <section className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-950/45 px-3 py-2">
        <p className="max-w-3xl text-[11px] leading-relaxed text-slate-400">
          {tr('El rombo representa una decisión y las flechas muestran el recorrido. Arrastra los nodos para organizarlos; usa las flechas del bloque para cambiar el orden del programa.')}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={tr('Alejar diagrama')}
            title={tr('Alejar diagrama')}
            onClick={() => setZoom((value) => Math.max(0.55, Number((value - 0.1).toFixed(2))))}
            disabled={zoom <= 0.55}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-12 text-center text-[10px] font-semibold tabular-nums text-slate-400">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label={tr('Acercar diagrama')}
            title={tr('Acercar diagrama')}
            onClick={() => setZoom((value) => Math.min(1.35, Number((value + 0.1).toFixed(2))))}
            disabled={zoom >= 1.35}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetLayout}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1.5 text-[10px] font-medium text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> {tr('Restablecer plano')}
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-2xl border border-slate-700/80 bg-slate-950/65 shadow-inner">
        <div style={{ width: boardWidth * zoom, height: boardHeight * zoom }}>
          <div
            className="relative origin-top-left bg-ide-grid"
            style={{ width: boardWidth, height: boardHeight, transform: `scale(${zoom})` }}
          >
            <svg
              aria-label={tr('Conexiones del diagrama de flujo')}
              role="img"
              className="pointer-events-none absolute inset-0 z-0 overflow-visible"
              width={boardWidth}
              height={boardHeight}
              viewBox={`0 0 ${boardWidth} ${boardHeight}`}
            >
              <defs>
                <marker id="flowchart-arrow" markerWidth="10" markerHeight="8" refX="8" refY="4" orient="auto">
                  <path d="M 0 0 L 10 4 L 0 8 z" fill="#94a3b8" />
                </marker>
              </defs>
              {model.edges.map((edge) => {
                const source = nodeById.get(edge.source);
                const target = nodeById.get(edge.target);
                if (!source || !target) return null;
                const route = edgePath(edge, { ...source, ...visiblePositions[source.id] }, { ...target, ...visiblePositions[target.id] });
                const isLoop = edge.label === 'Repetir';
                return (
                  <g key={edge.id}>
                    <path
                      d={route.d}
                      fill="none"
                      stroke={isLoop ? '#fbbf24' : edge.label === 'No' ? '#fda4af' : '#94a3b8'}
                      strokeWidth={isLoop ? 2.5 : 2}
                      strokeDasharray={isLoop ? '6 5' : undefined}
                      markerEnd="url(#flowchart-arrow)"
                    />
                    {edge.label && (
                      <text
                        x={route.labelX}
                        y={route.labelY}
                        textAnchor="middle"
                        className="fill-slate-100 text-[11px] font-bold"
                        stroke="#020617"
                        strokeWidth="5"
                        paintOrder="stroke"
                      >
                        {tr(edge.label)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {model.nodes.map((node) => (
              <FlowNode
                key={node.id}
                node={node}
                position={visiblePositions[node.id]}
                blockIndex={indexById.get(node.id) ?? -1}
                blockCount={blocks.length}
                active={node.block?.id === activeBlockId}
                disabled={submitting}
                onFieldChange={onFieldChange}
                onMoveBlock={moveBlock}
                onMoveNode={handleNodeMove}
                onHoverBlock={onHoverBlock}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
