import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Flag,
  GitBranch,
  MessageCircleQuestion,
  Minus,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SquareTerminal,
  Split,
  Zap,
} from 'lucide-react';
import { t as tr } from '../../i18n';
import { getBlockFieldValue, normalizeBlockFields } from '../../utils/formatters';
import { createFlowchartModel } from './flowchartModel';

/*
 * Plano de los ejercicios con el mismo estilo que el editor del juego SproutFlow
 * (client/public/juegos/sproutflow.html): papel cuadriculado, nodos pastel redondeados,
 * puertos de entrada/salida y cables curvos de madera (verde = sí, rosa = no).
 */

// Paleta del juego en su modo oscuro (la app es oscura).
const GAME = {
  cream: '#272320',
  cream2: '#332e28',
  paper: '#2d2824',
  ink: '#f2e9db',
  inkSoft: '#b7aa99',
  chipInk: '#34302a',
  greenSoft: '#36432f',
  green: '#8fbf7a',
  greenDark: '#6fa05c',
  wood: '#a9865c',
  rose: '#e6a3a3',
  loop: '#d08a55',
  grid: 'rgba(127,200,221,.18)',
  shadow: '0 2px 0 rgba(0,0,0,.25), 0 6px 18px rgba(0,0,0,.35)',
  font: '"Nunito","Quicksand","Segoe UI",system-ui,sans-serif',
};

// Colores de los nodos, como los del juego (inicio verde, condición amarilla, acción azul...).
const NODE_THEME = {
  start: { bg: '#8fbf7a', Icon: Play },
  end: { bg: '#e6a3a3', Icon: Flag },
  init: { bg: '#cfd8e8', Icon: Box },
  condition: { bg: '#f2d27a', Icon: GitBranch },
  loop: { bg: '#f0b48a', Icon: Repeat },
  action: { bg: '#8fb8e0', Icon: Zap },
  output: { bg: '#b9a7d6', Icon: SquareTerminal },
  branch: { bg: '#f5e3a8', Icon: Split },
};

const CATEGORY_TITLE = {
  init: 'Declaración',
  condition: 'Condición',
  loop: 'Bucle',
  action: 'Acción',
  output: 'Salida',
};


const EDGE_STYLE = {
  yes: { color: GAME.greenDark, marker: 'flow-arrow-yes' },
  no: { color: GAME.rose, marker: 'flow-arrow-no' },
  loop: { color: GAME.loop, marker: 'flow-arrow-loop' },
  default: { color: GAME.wood, marker: 'flow-arrow' },
};

// Anchura de la "columna" del modelo de layout (flowchartModel coloca cada nodo por su borde izquierdo).
const LAYOUT_COLUMN = 330;
const NODE_HEIGHT = { terminal: 40, branch: 58, process: 76, output: 76, decision: 80 };
const MIN_WIDTH = { terminal: 150, branch: 190, process: 220, output: 220, decision: 240 };
const MAX_WIDTH = 900;
const TEXT_CHAR = 6.9; // 12px negrita
const SELECT_CHAR = 6.5; // 11px negrita

function nodeTheme(node) {
  if (node.kind === 'terminal') return node.label === 'Inicio' ? NODE_THEME.start : NODE_THEME.end;
  if (node.kind === 'branch') return NODE_THEME.branch;
  return NODE_THEME[node.block?.category] || NODE_THEME.action;
}

function blockTemplate(block) {
  return block.label || String(block.cTemplate || block.c_template || block.template || '').trim();
}

function estimateContentWidth(node) {
  if (node.kind === 'terminal') return tr(node.label).length * TEXT_CHAR + 30;
  if (node.kind === 'branch') return tr(node.label || 'Si no').length * TEXT_CHAR;
  const block = node.block;
  if (!block) return 0;
  const fieldsByKey = new Map(normalizeBlockFields(block).map((field) => [field.key, field]));
  return String(blockTemplate(block)).split(/(\{\{\w+}})/g).reduce((total, part) => {
    const match = part.match(/^\{\{(\w+)}}$/);
    if (!match) return total + part.length * TEXT_CHAR;
    const field = fieldsByKey.get(match[1]);
    if (field?.options?.length && block.editable !== false) {
      const longest = Math.max(...field.options.map((option) => String(option.label ?? option.value ?? '').length));
      return total + longest * SELECT_CHAR + 34;
    }
    return total + String(getBlockFieldValue(block, match[1]) || match[1]).length * TEXT_CHAR + 16;
  }, 0);
}

function nodeSize(node) {
  const kind = NODE_HEIGHT[node.kind] ? node.kind : 'process';
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH[kind], Math.ceil(estimateContentWidth(node) + 40)));
  return { width, height: NODE_HEIGHT[kind] };
}

/** Puertos de salida: las decisiones y bucles tienen dos (sí/no o haz/fin), el resto uno. */
function hasTwoOutputs(node) {
  return node.kind === 'decision';
}

function portPoint(node, pos, size, port) {
  if (port === 'in') return { x: pos.x + size.width / 2, y: pos.y };
  const pct = port === 'yes' ? 0.26 : port === 'no' ? 0.74 : 0.5;
  return { x: pos.x + size.width * pct, y: pos.y + size.height };
}

function edgePort(edge, source) {
  if (!hasTwoOutputs(source)) return 'out';
  return edge.label === 'Sí' ? 'yes' : 'no';
}

function edgeKind(edge, port) {
  if (edge.label === 'Repetir') return 'loop';
  if (port === 'yes') return 'yes';
  if (port === 'no') return 'no';
  return 'default';
}

/**
 * Cable como en el juego: curva suave hacia abajo o, si vuelve hacia arriba, rodeo por la derecha
 * con esquinas redondeadas. `bend` es el ajuste del usuario al arrastrar el cable.
 */
function wirePath(a, b, bend, sideX) {
  if (b.y > a.y + 30) {
    const offset = Number.isFinite(bend) ? bend : 0;
    const dx = offset / 0.75; // el punto medio de la curva se desplaza 0.75·dx
    const dy = Math.max(35, (b.y - a.y) * 0.45);
    return {
      d: `M ${a.x} ${a.y} C ${a.x + dx} ${a.y + dy}, ${b.x + dx} ${b.y - dy}, ${b.x} ${b.y}`,
      handle: { x: (a.x + b.x) / 2 + offset, y: (a.y + b.y) / 2, value: offset, min: -Infinity },
      label: { x: (a.x + b.x) / 2 + offset, y: (a.y + b.y) / 2 },
    };
  }
  const side = Number.isFinite(bend) ? bend : sideX;
  const r = 16;
  const topY = Math.max(12, b.y - 40);
  const d = [
    `M ${a.x} ${a.y}`,
    `L ${a.x} ${a.y + 24}`,
    `Q ${a.x} ${a.y + 24 + r} ${a.x + r} ${a.y + 24 + r}`,
    `L ${side - r} ${a.y + 24 + r}`,
    `Q ${side} ${a.y + 24 + r} ${side} ${a.y + 24}`,
    `L ${side} ${topY + r}`,
    `Q ${side} ${topY} ${side - r} ${topY}`,
    `L ${b.x + r} ${topY}`,
    `Q ${b.x} ${topY} ${b.x} ${topY + r}`,
    `L ${b.x} ${b.y}`,
  ].join(' ');
  const midY = (a.y + 24 + topY) / 2;
  return { d, handle: { x: side, y: midY, value: side, min: 8 }, label: { x: side, y: midY } };
}

function renderBlockParts(block, onFieldChange, disabled) {
  const fieldsByKey = new Map(normalizeBlockFields(block).map((field) => [field.key, field]));
  return String(blockTemplate(block)).split(/(\{\{\w+}})/g).map((part, index) => {
    const match = part.match(/^\{\{(\w+)}}$/);
    if (!match) return <span key={index} className="whitespace-pre-wrap">{part}</span>;
    const key = match[1];
    const field = fieldsByKey.get(key);
    const value = getBlockFieldValue(block, key);
    const pill = 'mx-0.5 rounded-lg px-1.5 py-[3px] text-[11px] font-extrabold';
    if (!field?.options?.length || block.editable === false) {
      return (
        <span key={index} className={pill} style={{ background: 'rgba(255,255,255,.88)', color: GAME.chipInk }}>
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
        className={`${pill} cursor-pointer border-none outline-none focus:ring-2 focus:ring-white/70 disabled:opacity-60`}
        style={{ background: 'rgba(255,255,255,.88)', color: GAME.chipInk, fontFamily: GAME.font }}
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  });
}

function Port({ style }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-[3] h-[15px] w-[15px] rounded-full bg-white"
      style={{ border: `2.5px solid ${GAME.inkSoft}`, ...style }}
    />
  );
}

function PortLabel({ left, children }) {
  return (
    <span
      className="pointer-events-none absolute text-[9px] font-extrabold uppercase"
      style={{ left, bottom: -23, color: GAME.inkSoft }}
    >
      {children}
    </span>
  );
}

function FlowNode({
  node,
  size,
  position,
  blockIndex,
  blockCount,
  active,
  selected,
  disabled,
  onFieldChange,
  onMoveBlock,
  onDragStart,
  onKeyMove,
  onHoverBlock,
  onSelectBlock,
  onRemoveBlock,
  consumeDragClick,
}) {
  const theme = nodeTheme(node);
  const Icon = theme.Icon;
  const isTerminal = node.kind === 'terminal';
  const isStart = isTerminal && node.label === 'Inicio';
  const isLoop = node.block?.category === 'loop';
  const title = isTerminal
    ? tr(node.label)
    : node.kind === 'branch'
      ? tr('Si no')
      : tr(CATEGORY_TITLE[node.block?.category] || 'Acción');

  let ring = GAME.shadow;
  if (active) ring = `0 0 0 4px rgba(255,236,160,.9), 0 0 22px rgba(255,214,102,.9), ${GAME.shadow}`;
  if (selected) ring = `0 0 0 3px ${GAME.green}, 0 0 0 7px rgba(143,191,122,.35), ${GAME.shadow}`;

  const selectable = Boolean(node.block);
  const handleClick = (event) => {
    if (!selectable || consumeDragClick()) return;
    if (event.target.closest('button, select')) return;
    onSelectBlock?.(selected ? null : node.block.id);
  };

  return (
    <div
      data-flow-node
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-pressed={selectable ? selected : undefined}
      aria-label={selectable ? tr('Seleccionar bloque para preguntar al mentor') : undefined}
      className={`group absolute select-none rounded-[14px] outline-none transition-[transform,box-shadow] duration-150 hover:-translate-y-px ${
        active || selected ? 'z-20' : 'z-10'
      } ${selectable ? 'cursor-pointer' : ''}`}
      style={{
        left: position.x,
        top: position.y,
        width: size.width,
        height: size.height,
        background: theme.bg,
        color: GAME.chipInk,
        border: '2px solid rgba(255,255,255,.65)',
        boxShadow: ring,
        fontFamily: GAME.font,
      }}
      onClick={handleClick}
      onPointerDown={(event) => onDragStart(event, node.id)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const delta = { ArrowUp: [0, -18], ArrowDown: [0, 18], ArrowLeft: [-18, 0], ArrowRight: [18, 0] }[event.key];
        if (delta) {
          event.preventDefault();
          onKeyMove(node.id, delta);
        } else if (selectable && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onSelectBlock?.(selected ? null : node.block.id);
        }
      }}
      onMouseEnter={() => node.block && onHoverBlock?.(node.block.id)}
      onMouseLeave={() => node.block && onHoverBlock?.(null)}
    >
      {selected && (
        <span
          className="pointer-events-none absolute -top-3 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
          style={{ background: GAME.greenDark, boxShadow: GAME.shadow }}
        >
          <MessageCircleQuestion className="h-3 w-3" />
          {tr('Seleccionado · pregunta en el chat')}
        </span>
      )}

      <div className={`flex h-full flex-col ${isTerminal ? 'justify-center px-3' : 'px-[9px] pb-[9px] pt-[7px]'}`}>
        <div className={`flex min-w-0 items-center gap-[5px] ${isTerminal ? 'justify-center' : ''} cursor-grab active:cursor-grabbing`}>
          <Icon className="h-3.5 w-3.5 shrink-0" fill={isStart ? 'currentColor' : 'none'} />
          <span className={`truncate font-extrabold ${isTerminal ? 'text-[12.5px]' : 'flex-1 text-[11.5px]'}`}>{title}</span>
          {!isTerminal && blockIndex >= 0 && (
            <span className="flex shrink-0 items-center opacity-45 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <button
                type="button"
                aria-label={tr('Mover bloque arriba')}
                title={tr('Mover bloque arriba')}
                disabled={disabled || blockIndex <= 0}
                onClick={() => onMoveBlock(blockIndex, -1)}
                className="rounded p-0.5 hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={tr('Mover bloque abajo')}
                title={tr('Mover bloque abajo')}
                disabled={disabled || blockIndex >= blockCount - 1}
                onClick={() => onMoveBlock(blockIndex, 1)}
                className="rounded p-0.5 hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
              {onRemoveBlock && (
                <button
                  type="button"
                  aria-label={tr('Quitar bloque del plano')}
                  title={tr('Quitar bloque del plano')}
                  disabled={disabled}
                  onClick={() => onRemoveBlock(node.block.id)}
                  className="rounded px-1 text-[11px] font-extrabold hover:bg-black/10 disabled:opacity-30"
                >
                  ✕
                </button>
              )}
            </span>
          )}
        </div>
        {!isTerminal && (
          <div className="mt-1 flex min-h-0 flex-1 flex-wrap items-center gap-y-1 text-[12px] font-bold leading-snug">
            {node.kind === 'branch' ? tr(node.label || 'Si no') : renderBlockParts(node.block, onFieldChange, disabled)}
          </div>
        )}
      </div>

      {/* Puertos como en el juego: entrada arriba, salida(s) abajo */}
      {!isStart && <Port style={{ top: -9, left: '50%', marginLeft: -7 }} />}
      {node.label !== 'Fin' &&
        (hasTwoOutputs(node) ? (
          <>
            <Port style={{ bottom: -9, left: '26%', marginLeft: -7 }} />
            <Port style={{ bottom: -9, left: '74%', marginLeft: -7 }} />
            <PortLabel left="calc(26% + 10px)">{isLoop ? tr('HAZ') : tr('SÍ')}</PortLabel>
            <PortLabel left="calc(74% + 10px)">{isLoop ? tr('FIN') : tr('NO')}</PortLabel>
          </>
        ) : (
          <Port style={{ bottom: -9, left: '50%', marginLeft: -7 }} />
        ))}
    </div>
  );
}

const pillButton =
  'inline-flex items-center gap-1 rounded-full px-3 py-[6px] text-[12px] font-bold transition hover:-translate-y-px hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40';

export default function FlowchartCanvas({
  blocks = [],
  activeBlockId,
  submitting = false,
  onReorder,
  onFieldChange,
  onHoverBlock,
  selectedBlockId = null,
  onSelectBlock,
  palette = null,
  onAddBlock,
  onRemoveBlock,
  onClearBlocks,
}) {
  const model = useMemo(() => createFlowchartModel(blocks), [blocks]);
  const [positions, setPositions] = useState({});
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState(false);
  const [edgeBends, setEdgeBends] = useState({});
  const [hoveredEdgeId, setHoveredEdgeId] = useState(null);
  const [draggingEdgeId, setDraggingEdgeId] = useState(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const edgeDragRef = useRef(null);
  const panRef = useRef(null);
  const scrollRef = useRef(null);

  const sizeById = useMemo(() => new Map(model.nodes.map((node) => [node.id, nodeSize(node)])), [model.nodes]);
  // Todos los nodos de una misma sangría comparten centro, así los cables rectos bajan en vertical.
  const defaultPositions = useMemo(
    () =>
      Object.fromEntries(
        model.nodes.map((node) => {
          const left = node.kind === 'terminal' ? node.x - 55 : node.x;
          const center = left + LAYOUT_COLUMN / 2;
          return [node.id, { x: Math.max(12, center - sizeById.get(node.id).width / 2), y: node.y }];
        })
      ),
    [model.nodes, sizeById]
  );
  const visiblePositions = useMemo(
    () => Object.fromEntries(model.nodes.map((node) => [node.id, positions[node.id] || defaultPositions[node.id]])),
    [model.nodes, positions, defaultPositions]
  );
  const nodeById = new Map(model.nodes.map((node) => [node.id, node]));
  const indexById = new Map(blocks.map((block, index) => [`flow:block:${String(block.id ?? index)}`, index]));
  const rightEdge = Math.max(0, ...model.nodes.map((node) => visiblePositions[node.id].x + sizeById.get(node.id).width));

  // Recorrido de cada cable (también se usa para el agarre al arrastrarlo).
  let backEdgeCount = 0;
  let farthestSide = rightEdge;
  const edgeRoutes = model.edges.flatMap((edge) => {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) return [];
    const port = edgePort(edge, source);
    const a = portPoint(source, visiblePositions[source.id], sizeById.get(source.id), port);
    const b = portPoint(target, visiblePositions[target.id], sizeById.get(target.id), 'in');
    let sideX = 0;
    if (!(b.y > a.y + 30)) {
      // Cable de vuelta: rodea por la derecha solo los bloques que quedan entre origen y destino.
      const between = model.nodes.filter((node) => {
        const top = visiblePositions[node.id].y;
        return top + sizeById.get(node.id).height >= b.y - 40 && top <= a.y + 40;
      });
      const right = Math.max(...between.map((node) => visiblePositions[node.id].x + sizeById.get(node.id).width));
      sideX = right + 45 + backEdgeCount++ * 22;
      farthestSide = Math.max(farthestSide, Number.isFinite(edgeBends[edge.id]) ? edgeBends[edge.id] : sideX);
    }
    return [{ edge, kind: edgeKind(edge, port), route: wirePath(a, b, edgeBends[edge.id], sideX) }];
  });

  const boardWidth = Math.max(model.width, rightEdge + 160, farthestSide + 120);
  const boardHeight = Math.max(
    model.height,
    ...model.nodes.map((node) => visiblePositions[node.id].y + sizeById.get(node.id).height + 100)
  );

  // --- Arrastrar nodos (desde cualquier punto del nodo, como en el juego) ---
  const handleDragStart = (event, nodeId) => {
    if (event.button !== 0 || event.target.closest('button, select')) return;
    event.stopPropagation();
    dragRef.current = { nodeId, pointerId: event.pointerId, x: event.clientX, y: event.clientY, position: visiblePositions[nodeId], moved: false };
    draggedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    const target = event.currentTarget;
    const move = (ev) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== ev.pointerId) return;
      const dx = (ev.clientX - drag.x) / zoom;
      const dy = (ev.clientY - drag.y) / zoom;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.moved = true;
      setPositions((current) => ({
        ...current,
        [drag.nodeId]: { x: Math.max(12, drag.position.x + dx), y: Math.max(12, drag.position.y + dy) },
      }));
    };
    const up = (ev) => {
      if (dragRef.current?.pointerId !== ev.pointerId) return;
      draggedRef.current = dragRef.current.moved;
      dragRef.current = null;
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  // Tras arrastrar un nodo, el clic que llega al soltar no debe seleccionarlo.
  const consumeDragClick = () => {
    const dragged = draggedRef.current;
    draggedRef.current = false;
    return dragged;
  };

  const handleKeyMove = (nodeId, delta) =>
    setPositions((current) => {
      const position = current[nodeId] || defaultPositions[nodeId];
      return { ...current, [nodeId]: { x: Math.max(12, position.x + delta[0]), y: Math.max(12, position.y + delta[1]) } };
    });

  // --- Mover el fondo: clic derecho/central en cualquier punto o izquierdo en zona vacía ---
  const handlePanStart = (event) => {
    const onEmptyArea = event.button === 0 && !event.target.closest('[data-flow-node], [data-flow-edge]');
    if (event.button !== 2 && event.button !== 1 && !onEmptyArea) return;
    const container = scrollRef.current;
    if (!container) return;
    event.preventDefault();
    container.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      onEmptyArea,
      moved: false,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    };
    setPanning(true);
  };

  const handlePanMove = (event) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    if (Math.abs(event.clientX - pan.x) + Math.abs(event.clientY - pan.y) > 4) pan.moved = true;
    scrollRef.current.scrollLeft = pan.scrollLeft - (event.clientX - pan.x);
    scrollRef.current.scrollTop = pan.scrollTop - (event.clientY - pan.y);
  };

  const handlePanEnd = (event) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    if (pan.onEmptyArea && !pan.moved && event.type === 'pointerup') onSelectBlock?.(null);
    panRef.current = null;
    setPanning(false);
  };

  // --- Recolocar cables arrastrándolos ---
  const handleEdgePointerDown = (event, edgeId, handle) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    edgeDragRef.current = { edgeId, start: handle.value, min: handle.min, pointerId: event.pointerId, x: event.clientX };
    setDraggingEdgeId(edgeId);
  };

  const handleEdgePointerMove = (event) => {
    const drag = edgeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const next = Math.round(drag.start + (event.clientX - drag.x) / zoom);
    setEdgeBends((current) => ({ ...current, [drag.edgeId]: Math.max(drag.min, next) }));
  };

  const handleEdgePointerUp = (event) => {
    if (!edgeDragRef.current || edgeDragRef.current.pointerId !== event.pointerId) return;
    edgeDragRef.current = null;
    setDraggingEdgeId(null);
  };

  const resetEdge = (edgeId) =>
    setEdgeBends((current) => {
      const next = { ...current };
      delete next[edgeId];
      return next;
    });

  const moveBlock = (index, delta) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    const reordered = blocks.slice();
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    onReorder?.(reordered);
  };

  const pending = palette ? Object.values(palette).reduce((sum, n) => sum + n, 0) : 0;

  const resetLayout = () => {
    // En modo aprendizaje (con paleta) además vacía el plano: los bloques vuelven a la paleta.
    if (palette && onClearBlocks && blocks.length > 0) {
      if (!window.confirm(tr('¿Vaciar el plano? Todos los bloques volverán a la paleta.'))) return;
      onClearBlocks();
      onSelectBlock?.(null);
    }
    setPositions({});
    setEdgeBends({});
    setZoom(1);
  };

  return (
    <section className="p-4" style={{ fontFamily: GAME.font }}>
      <div className="overflow-hidden rounded-2xl" style={{ background: GAME.cream, color: GAME.ink, boxShadow: GAME.shadow }}>
        {/* Barra superior (como la barra de programa del juego) */}
        <div
          className="flex flex-wrap items-center gap-[7px] px-3 py-[9px]"
          style={{ background: GAME.cream2, borderBottom: '1px solid rgba(201,166,123,.3)' }}
        >
          <span className="text-[12px] font-extrabold" style={{ color: GAME.inkSoft }}>
            {tr('Diagrama')}
          </span>
          <span className="flex-1" />
          <button
            type="button"
            aria-label={tr('Alejar diagrama')}
            title={tr('Alejar diagrama')}
            onClick={() => setZoom((value) => Math.max(0.55, Number((value - 0.1).toFixed(2))))}
            disabled={zoom <= 0.55}
            className={pillButton}
            style={{ background: GAME.paper, color: GAME.ink, boxShadow: GAME.shadow }}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-[11px] font-extrabold tabular-nums" style={{ color: GAME.inkSoft }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label={tr('Acercar diagrama')}
            title={tr('Acercar diagrama')}
            onClick={() => setZoom((value) => Math.min(1.35, Number((value + 0.1).toFixed(2))))}
            disabled={zoom >= 1.35}
            className={pillButton}
            style={{ background: GAME.paper, color: GAME.ink, boxShadow: GAME.shadow }}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetLayout}
            disabled={submitting}
            title={palette ? tr('Vacía el plano y devuelve los bloques a la paleta') : tr('Devuelve los bloques a su sitio y quita el zoom')}
            className={pillButton}
            style={{ background: GAME.green, color: '#2f4326', boxShadow: GAME.shadow }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> {tr('Restablecer plano')}
          </button>
        </div>

        {/* Pista y leyenda (como el aviso y la paleta de nodos del juego) */}
        <div className="space-y-2 px-3 py-[9px]" style={{ background: GAME.cream2 }}>
          <div className="rounded-xl px-[11px] py-[9px] text-[12px] font-semibold leading-relaxed" style={{ background: GAME.greenSoft, color: GAME.ink }}>
            {palette && (
              <>
                <strong>{tr('Construye el programa: pulsa los botones de colores para añadir los bloques del ejercicio y quita los que sobren con ✕.')}</strong>{' '}
              </>
            )}
            {tr('Haz clic en un bloque para seleccionarlo y preguntar al mentor. Arrastra los bloques para ordenarlos en el plano y usa sus flechas para cambiar el orden del programa.')}{' '}
            <span style={{ color: GAME.inkSoft }}>
              {tr('Mantén el clic derecho (o arrastra sobre una zona vacía) para mover el plano. Arrastra un cable para recolocarlo (doble clic lo devuelve a su sitio).')}
            </span>
          </div>
          {/* Paleta (solo modo aprendizaje): cada botón saca al plano el siguiente bloque de ese tipo.
              En corrección no se muestra: allí los bloques ya están todos y solo se arreglan. */}
          {palette && (
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(CATEGORY_TITLE).map(([key, label]) => {
                const { bg, Icon } = NODE_THEME[key];
                const left = palette[key] || 0;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={left === 0 || submitting}
                    onClick={() => onAddBlock?.(key)}
                    title={left ? tr('Añadir un bloque de este tipo al plano') : tr('No quedan bloques de este tipo')}
                    className="inline-flex items-center gap-1 rounded-full px-[11px] py-[5px] text-[11.5px] font-extrabold transition hover:-translate-y-px hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-[.38] disabled:grayscale-[.6] disabled:hover:translate-y-0"
                    style={{ background: bg, color: GAME.chipInk, border: '2px solid rgba(255,255,255,.6)', boxShadow: GAME.shadow }}
                  >
                    <Plus className="h-3 w-3" />
                    <Icon className="h-3 w-3" /> {tr(label)}
                    <span className="ml-0.5 rounded-full px-1.5 text-[10px]" style={{ background: 'rgba(255,255,255,.7)' }}>
                      {left}
                    </span>
                  </button>
                );
              })}
              <span className="ml-1 text-[11px] font-bold" style={{ color: GAME.inkSoft }}>
                {pending === 0
                  ? tr('✓ Todos los bloques están en el plano')
                  : tr('Quedan {0} bloques por colocar', [pending])}
              </span>
            </div>
          )}
        </div>

        {/* Lienzo: papel cuadriculado */}
        <div
          ref={scrollRef}
          className={`max-h-[70vh] select-none overflow-auto ${panning ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{
            backgroundColor: GAME.paper,
            backgroundImage: `linear-gradient(${GAME.grid} 1px, transparent 1px), linear-gradient(90deg, ${GAME.grid} 1px, transparent 1px)`,
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
          }}
          onPointerDown={handlePanStart}
          onPointerMove={handlePanMove}
          onPointerUp={handlePanEnd}
          onPointerCancel={handlePanEnd}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div style={{ width: boardWidth * zoom, height: boardHeight * zoom }}>
            <div className="relative origin-top-left" style={{ width: boardWidth, height: boardHeight, transform: `scale(${zoom})` }}>
              <svg
                aria-label={tr('Conexiones del diagrama de flujo')}
                role="img"
                className="pointer-events-none absolute inset-0 z-0 overflow-visible"
                width={boardWidth}
                height={boardHeight}
                viewBox={`0 0 ${boardWidth} ${boardHeight}`}
              >
                <defs>
                  {Object.values(EDGE_STYLE).map(({ color, marker }) => (
                    <marker key={marker} id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M0,1 L9,5 L0,9 z" fill={color} />
                    </marker>
                  ))}
                </defs>
                {edgeRoutes.map(({ edge, kind, route }) => {
                  const style = EDGE_STYLE[kind];
                  const highlighted = hoveredEdgeId === edge.id || draggingEdgeId === edge.id;
                  const handlers = {
                    'data-flow-edge': true,
                    onPointerDown: (event) => handleEdgePointerDown(event, edge.id, route.handle),
                    onPointerMove: handleEdgePointerMove,
                    onPointerUp: handleEdgePointerUp,
                    onPointerCancel: handleEdgePointerUp,
                    onPointerEnter: () => setHoveredEdgeId(edge.id),
                    onPointerLeave: () => setHoveredEdgeId((current) => (current === edge.id ? null : current)),
                    onDoubleClick: () => resetEdge(edge.id),
                  };
                  return (
                    <g key={edge.id}>
                      <path
                        d={route.d}
                        fill="none"
                        stroke={style.color}
                        strokeWidth={highlighted ? 3.5 : 2.5}
                        strokeLinecap="round"
                        markerEnd={`url(#${style.marker})`}
                      />
                      <path
                        {...handlers}
                        d={route.d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                        style={{ pointerEvents: 'stroke', cursor: 'ew-resize' }}
                      >
                        <title>{tr('Arrastra para recolocar la flecha · doble clic para restablecerla')}</title>
                      </path>
                      {highlighted && (
                        <circle
                          {...handlers}
                          cx={route.handle.x}
                          cy={route.handle.y}
                          r="7"
                          fill="#fff"
                          stroke={style.color}
                          strokeWidth="3"
                          style={{ pointerEvents: 'all', cursor: 'ew-resize' }}
                        />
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
                  size={sizeById.get(node.id)}
                  blockIndex={indexById.get(node.id) ?? -1}
                  blockCount={blocks.length}
                  active={node.block != null && node.block.id === activeBlockId}
                  selected={node.block != null && String(node.block.id) === String(selectedBlockId)}
                  disabled={submitting}
                  onFieldChange={onFieldChange}
                  onMoveBlock={moveBlock}
                  onDragStart={handleDragStart}
                  onKeyMove={handleKeyMove}
                  onHoverBlock={onHoverBlock}
                  onSelectBlock={onSelectBlock}
                  onRemoveBlock={onRemoveBlock}
                  consumeDragClick={consumeDragClick}
                />
              ))}

              {/* Etiqueta de los cables de repetición, por encima de los nodos */}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-40 overflow-visible"
                width={boardWidth}
                height={boardHeight}
                viewBox={`0 0 ${boardWidth} ${boardHeight}`}
              >
                {edgeRoutes
                  .filter(({ kind }) => kind === 'loop')
                  .map(({ edge, route }) => {
                    const text = `↻ ${tr('Repetir')}`;
                    const width = text.length * 6.6 + 18;
                    return (
                      <g key={edge.id}>
                        <rect x={route.label.x - width / 2} y={route.label.y - 11} width={width} height={22} rx={11} fill={GAME.loop} stroke="rgba(255,255,255,.6)" strokeWidth="2" />
                        <text x={route.label.x} y={route.label.y + 4} textAnchor="middle" fill={GAME.chipInk} fontSize="11" fontWeight="800" fontFamily={GAME.font}>
                          {text}
                        </text>
                      </g>
                    );
                  })}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
