import { useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Flag,
  GitBranch,
  GripVertical,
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
import { BLOCK_CATEGORY_STYLE, getBlockFieldValue, normalizeBlockFields } from '../../utils/formatters';
import { createFlowchartModel } from './flowchartModel';

const NODE_SIZES = {
  terminal: { width: 190, height: 66 },
  process: { width: 330, height: 132 },
  output: { width: 330, height: 132 },
  decision: { width: 360, height: 174 },
  branch: { width: 250, height: 76 },
};

// Grosor del "canto" que da el efecto de relieve (pseudo 3D).
const DEPTH = 9;

const CATEGORY_THEME = {
  init: { edge: '#22d3ee', fill: '#083344', Icon: Box },
  condition: { edge: '#a78bfa', fill: '#2e1065', Icon: GitBranch },
  loop: { edge: '#fbbf24', fill: '#451a03', Icon: Repeat },
  action: { edge: '#818cf8', fill: '#1e1b4b', Icon: Zap },
  output: { edge: '#34d399', fill: '#022c22', Icon: SquareTerminal },
  branch: { edge: '#f472b6', fill: '#500724', Icon: Split },
};

const EDGE_STYLE = {
  Sí: { color: '#34d399', marker: 'flowchart-arrow-yes' },
  No: { color: '#fb7185', marker: 'flowchart-arrow-no' },
  Repetir: { color: '#fbbf24', marker: 'flowchart-arrow-loop' },
  default: { color: '#94a3b8', marker: 'flowchart-arrow' },
};

/* ---------- Siluetas: cada tipo de bloque tiene su propia forma ---------- */

const SHAPES = {
  // Pieza de puzle: muesca arriba y pestaña abajo, encaja con el bloque siguiente.
  puzzle: (w, h) => {
    const r = 16;
    return `M ${r} 0 H 28 C 30 0 31 7 36 7 H 50 C 55 7 56 0 58 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H 58 C 56 ${h} 55 ${h + 7} 50 ${h + 7} H 36 C 31 ${h + 7} 30 ${h} 28 ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  },
  // Hexágono alargado (símbolo clásico de "preparación" / declaración).
  hexagon: (w, h) => {
    const k = 28;
    const c = 6;
    return `M ${k + c} 0 H ${w - k - c} Q ${w - k} 0 ${w - k + c * 0.6} ${c} L ${w - c * 0.6} ${h / 2 - c} Q ${w} ${h / 2} ${w - c * 0.6} ${h / 2 + c} L ${w - k + c * 0.6} ${h - c} Q ${w - k} ${h} ${w - k - c} ${h} H ${k + c} Q ${k} ${h} ${k - c * 0.6} ${h - c} L ${c * 0.6} ${h / 2 + c} Q 0 ${h / 2} ${c * 0.6} ${h / 2 - c} L ${k - c * 0.6} ${c} Q ${k} 0 ${k + c} 0 Z`;
  },
  // Paralelogramo con esquinas suavizadas (entrada / salida).
  parallelogram: (w, h) => {
    const s = 34;
    const c = 10;
    return `M ${s + c} 0 H ${w - c} Q ${w} 0 ${w - 3} ${c} L ${w - s + 3} ${h - c} Q ${w - s} ${h} ${w - s - c} ${h} H ${c} Q 0 ${h} 3 ${h - c} L ${s - 3} ${c} Q ${s} 0 ${s + c} 0 Z`;
  },
  // Rombo con puntas redondeadas (decisión).
  diamond: (w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const t = 0.07;
    const p = (x1, y1, x2, y2, f) => `${x1 + (x2 - x1) * f} ${y1 + (y2 - y1) * f}`;
    return `M ${p(cx, 0, w, cy, t)} L ${p(cx, 0, w, cy, 1 - t)} Q ${w} ${cy} ${p(w, cy, cx, h, t)} L ${p(w, cy, cx, h, 1 - t)} Q ${cx} ${h} ${p(cx, h, 0, cy, t)} L ${p(cx, h, 0, cy, 1 - t)} Q 0 ${cy} ${p(0, cy, cx, 0, t)} L ${p(0, cy, cx, 0, 1 - t)} Q ${cx} 0 ${p(cx, 0, w, cy, t)} Z`;
  },
  // Octógono (bucle): se distingue del rombo de decisión a primera vista.
  octagon: (w, h) => {
    const k = 54;
    const v = 44;
    return `M ${k} 0 H ${w - k} L ${w} ${v} V ${h - v} L ${w - k} ${h} H ${k} L 0 ${h - v} V ${v} Z`;
  },
  // Cápsula (inicio / fin / rama "si no").
  pill: (w, h) => {
    const r = h / 2;
    return `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
  },
};

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
}

function mix(a, b, amount) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const channel = (x, y) => Math.round(x * amount + y * (1 - amount));
  return `rgb(${channel(r1, r2)}, ${channel(g1, g2)}, ${channel(b1, b2)})`;
}

function palette({ edge, fill }) {
  return {
    edge,
    faceTop: mix(edge, fill, 0.62),
    faceBottom: mix(edge, fill, 0.22),
    side: mix(edge, '#000000', 0.42),
    sideDark: mix(edge, '#000000', 0.22),
    rim: mix(edge, '#ffffff', 0.7),
  };
}

function Shape3D({ shape, width, height, theme, active, selected }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = SHAPES[shape](width, height);
  const colors = palette(theme);
  let glow = active ? `drop-shadow(0 0 16px ${theme.edge}aa)` : `drop-shadow(0 0 6px ${theme.edge}33)`;
  if (selected) glow = 'drop-shadow(0 0 3px rgba(255,255,255,0.9)) drop-shadow(0 0 18px rgba(255,255,255,0.35))';

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 overflow-visible transition-[filter] duration-200"
      width={width}
      height={height + DEPTH}
      style={{ filter: `drop-shadow(0 ${DEPTH + 6}px 10px rgba(2,6,23,0.55)) ${glow}` }}
    >
      <defs>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colors.faceTop} />
          <stop offset="1" stopColor={colors.faceBottom} />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={colors.sideDark} />
          <stop offset="0.5" stopColor={colors.side} />
          <stop offset="1" stopColor={colors.sideDark} />
        </linearGradient>
        <linearGradient id={`${id}-gloss`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.38" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={d} />
        </clipPath>
      </defs>

      {/* Canto: copias desplazadas hacia abajo que forman el lateral del bloque */}
      {Array.from({ length: DEPTH }, (_, index) => (
        <path key={index} d={d} transform={`translate(0 ${DEPTH - index})`} fill={`url(#${id}-side)`} />
      ))}
      <path d={d} transform={`translate(0 ${DEPTH})`} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="1" />

      {/* Cara superior */}
      <path d={d} fill={`url(#${id}-face)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <rect x="0" y="0" width={width} height={height * 0.55} fill={`url(#${id}-gloss)`} />
        <path d={d} transform="translate(0 2)" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
      </g>
      <path
        d={d}
        fill="none"
        stroke={selected ? "#ffffff" : colors.rim}
        strokeOpacity={selected || active ? 0.95 : 0.55}
        strokeWidth={selected ? 3 : 1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function shapeFor(node) {
  const category = node.block?.category;
  if (node.kind === 'terminal' || node.kind === 'branch') return 'pill';
  if (node.kind === 'decision') return category === 'loop' ? 'octagon' : 'diamond';
  if (node.kind === 'output') return 'parallelogram';
  if (category === 'init') return 'hexagon';
  return 'puzzle';
}

const CONTENT_LAYOUT = {
  puzzle: 'pt-4 pb-3 pl-4 pr-3.5',
  hexagon: 'py-3.5 px-9',
  parallelogram: 'py-3.5 px-11',
  diamond: 'justify-center px-[82px] py-7 text-center',
  octagon: 'justify-center px-12 py-5 text-center',
  pill: 'justify-center px-7 py-2',
};

const TEXT_SHADOW = { textShadow: '0 1px 2px rgba(0,0,0,0.65)' };

function blockTemplate(block) {
  return block.label || String(block.cTemplate || block.c_template || block.template || '').trim();
}

/* ---------- Tamaño dinámico: la figura se ensancha según el texto ---------- */

const CODE_CHAR_WIDTH = 7.4; // font-mono 12px
const SELECT_CHAR_WIDTH = 6.9; // font-mono 11px semibold
const MAX_NODE_WIDTH = 1100;

// Espacio horizontal que cada silueta deja sin texto (padding + puntas de la forma).
const SHAPE_HORIZONTAL_PADDING = {
  puzzle: 34,
  hexagon: 76,
  parallelogram: 92,
  diamond: 170,
  octagon: 100,
  pill: 60,
};

function estimateContentWidth(node) {
  if (node.kind === 'branch') return tr(node.label || 'Si no').length * CODE_CHAR_WIDTH;
  const block = node.block;
  if (!block) return 0;
  const fieldsByKey = new Map(normalizeBlockFields(block).map((field) => [field.key, field]));

  return String(blockTemplate(block)).split(/(\{\{\w+}})/g).reduce((total, part) => {
    const match = part.match(/^\{\{(\w+)}}$/);
    if (!match) return total + part.length * CODE_CHAR_WIDTH;
    const field = fieldsByKey.get(match[1]);
    if (field?.options?.length && block.editable !== false) {
      const longest = Math.max(...field.options.map((option) => String(option.label ?? option.value ?? '').length));
      return total + longest * SELECT_CHAR_WIDTH + 40; // padding + flecha del desplegable + margen
    }
    const value = String(getBlockFieldValue(block, match[1]) || match[1]);
    return total + value.length * CODE_CHAR_WIDTH + 20;
  }, 0);
}

function nodeSize(node) {
  const base = NODE_SIZES[node.kind] || NODE_SIZES.process;
  if (node.kind === 'terminal') return base;
  const needed = Math.ceil(estimateContentWidth(node) + SHAPE_HORIZONTAL_PADDING[shapeFor(node)] + 24);
  return { width: Math.min(MAX_NODE_WIDTH, Math.max(base.width, needed)), height: base.height };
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
        <span
          key={index}
          className="mx-0.5 rounded-full bg-slate-950/45 px-2 py-0.5 font-semibold text-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]"
        >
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
        className="mx-0.5 cursor-pointer rounded-full border border-white/25 bg-slate-950/60 px-2 py-1 text-[11px] font-semibold text-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.55)] outline-none transition hover:bg-slate-950/80 focus:ring-2 focus:ring-white/50 disabled:opacity-60"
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

/**
 * Calcula el recorrido ortogonal de una flecha. Cada recorrido tiene un tramo "arrastrable"
 * (handle): `axis` indica en qué eje se mueve y `bend` es la coordenada que eligió el usuario
 * (si no hay, se usa la automática).
 */
function edgePath(edge, source, target, bend) {
  const sourceSize = source.size;
  const targetSize = target.size;
  const sourceCenterX = source.x + sourceSize.width / 2;
  const targetCenterX = target.x + targetSize.width / 2;
  const pick = (automatic) => (Number.isFinite(bend) ? bend : automatic);

  if (edge.label === 'Repetir') {
    const startX = source.x + sourceSize.width;
    const startY = source.y + sourceSize.height / 2;
    const endX = target.x + targetSize.width;
    const endY = target.y + targetSize.height / 2;
    const routeX = pick(Math.max(startX, endX) + 52);
    return {
      d: `M ${startX} ${startY} H ${routeX} V ${endY} H ${endX}`,
      labelX: routeX,
      labelY: (startY + endY) / 2,
      handle: { axis: 'x', x: routeX, y: (startY + endY) / 2, value: routeX },
    };
  }

  if (edge.label === 'No') {
    const startX = source.x + sourceSize.width - 22;
    const startY = source.y + sourceSize.height / 2 + DEPTH;
    const endY = target.y;
    const bendY = pick(Math.max(startY + 28, endY - 28));
    return {
      d: `M ${startX} ${startY} V ${bendY} H ${targetCenterX} V ${endY}`,
      labelX: startX + 18,
      labelY: startY + 22,
      handle: { axis: 'y', x: (startX + targetCenterX) / 2, y: bendY, value: bendY },
    };
  }

  const startX = sourceCenterX;
  // Las flechas salen por debajo del canto, no de la cara superior.
  const startY = source.y + sourceSize.height + DEPTH;
  const endY = target.y;
  if (Math.abs(sourceCenterX - targetCenterX) < 2) {
    // Flecha recta: al arrastrarla de lado se convierte en un desvío rodeando lo que estorbe.
    const detourX = pick(startX);
    const midY = (startY + endY) / 2;
    const d =
      Math.abs(detourX - startX) < 2
        ? `M ${startX} ${startY} V ${endY}`
        : `M ${startX} ${startY} V ${startY + 14} H ${detourX} V ${endY - 14} H ${startX} V ${endY}`;
    return { d, labelX: detourX + 18, labelY: midY, handle: { axis: 'x', x: detourX, y: midY, value: detourX } };
  }

  const middleY = pick((startY + endY) / 2);
  return {
    d: `M ${startX} ${startY} V ${middleY} H ${targetCenterX} V ${endY}`,
    labelX: (startX + targetCenterX) / 2,
    labelY: middleY - 8,
    handle: { axis: 'y', x: (startX + targetCenterX) / 2, y: middleY, value: middleY },
  };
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
  onMoveNode,
  onHoverBlock,
  onSelectBlock,
}) {
  const shape = shapeFor(node);

  if (node.kind === 'terminal') {
    const isStart = node.label === 'Inicio';
    const TerminalIcon = isStart ? Play : Flag;
    const theme = isStart ? { edge: '#34d399', fill: '#022c22' } : { edge: '#f472b6', fill: '#500724' };
    return (
      <div
        data-flow-node
        className="absolute z-10 transition-transform duration-200 hover:-translate-y-1"
        style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      >
        <Shape3D shape="pill" width={size.width} height={size.height} theme={theme} />
        <div
          className="relative flex h-full items-center justify-center gap-2.5 text-sm font-extrabold uppercase tracking-[0.2em] text-white"
          style={TEXT_SHADOW}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_2px_4px_rgba(0,0,0,0.35)]">
            <TerminalIcon className="h-4 w-4" fill={isStart ? 'currentColor' : 'none'} />
          </span>
          {tr(node.label)}
        </div>
      </div>
    );
  }

  const isBranch = node.kind === 'branch';
  const theme = CATEGORY_THEME[isBranch ? 'branch' : node.block?.category] || CATEGORY_THEME.action;
  const centered = shape === 'diamond' || shape === 'octagon';
  const categoryLabel = isBranch ? tr('RAMA SI NO') : BLOCK_CATEGORY_STYLE[node.block?.category]?.label || '';
  const CategoryIcon = theme.Icon;
  const displayLabel = isBranch ? node.label || tr('Si no') : node.label;

  // En el rombo y el octógono los controles van abajo, centrados, para no salirse de la forma.
  const controls = (
          <div
            className={`flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${
              centered ? 'justify-center' : 'ml-auto'
            }`}
          >
            <button
              type="button"
              aria-label={tr('Mover bloque arriba')}
              title={tr('Mover bloque arriba')}
              disabled={disabled || blockIndex <= 0}
              onClick={() => onMoveBlock(blockIndex, -1)}
              className="rounded-full p-1 text-white/80 hover:bg-black/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={tr('Mover bloque abajo')}
              title={tr('Mover bloque abajo')}
              disabled={disabled || blockIndex >= blockCount - 1}
              onClick={() => onMoveBlock(blockIndex, 1)}
              className="rounded-full p-1 text-white/80 hover:bg-black/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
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
              className="flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-full text-white/80 hover:bg-black/25 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          </div>
  );

  const toggleSelection = (event) => {
    // Los botones y desplegables del bloque hacen su propia acción; no seleccionan.
    if (event.target.closest('button, select')) return;
    onSelectBlock?.(selected ? null : node.block.id);
  };

  return (
    <div
      data-flow-node
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={tr('Seleccionar bloque para preguntar al mentor')}
      className={`group absolute cursor-pointer outline-none transition-transform duration-200 hover:-translate-y-1 focus-visible:-translate-y-1 ${
        active || selected ? 'z-20 -translate-y-1' : 'z-10'
      }`}
      style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      onClick={toggleSelection}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
          event.preventDefault();
          onSelectBlock?.(selected ? null : node.block.id);
        }
      }}
      onMouseEnter={() => onHoverBlock?.(node.block.id)}
      onMouseLeave={() => onHoverBlock?.(null)}
      onFocus={() => onHoverBlock?.(node.block.id)}
    >
      <Shape3D shape={shape} width={size.width} height={size.height} theme={theme} active={active} selected={selected} />
      {selected && (
        <span className="pointer-events-none absolute -top-3.5 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-white/70 bg-slate-950 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-lg">
          <MessageCircleQuestion className="h-3 w-3" />
          {tr('Seleccionado · pregunta en el chat')}
        </span>
      )}

      <div className={`relative flex h-full flex-col text-white ${CONTENT_LAYOUT[shape]}`} style={TEXT_SHADOW}>
        <div className={`flex min-w-0 items-center gap-2 ${centered ? 'justify-center' : ''}`}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.35)]">
            <CategoryIcon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-[10px] font-extrabold tracking-[0.14em] text-white/90">{categoryLabel}</span>
          {!centered && controls}
        </div>
        <div
          className={`flex min-h-0 min-w-0 flex-1 items-center justify-center font-mono text-[12px] font-medium leading-relaxed ${
            isBranch ? 'mt-0.5' : 'my-1.5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-y-1.5 break-words">
            {isBranch ? displayLabel : renderBlockParts(node.block, onFieldChange, disabled)}
          </div>
        </div>
        {centered && controls}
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
  selectedBlockId = null,
  onSelectBlock,
}) {
  const model = useMemo(() => createFlowchartModel(blocks), [blocks]);
  const [positions, setPositions] = useState({});
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState(false);
  // Recolocación manual de flechas: coordenada elegida por el usuario para el tramo arrastrable.
  const [edgeBends, setEdgeBends] = useState({});
  const [hoveredEdgeId, setHoveredEdgeId] = useState(null);
  const [draggingEdgeId, setDraggingEdgeId] = useState(null);
  const edgeDragRef = useRef(null);
  const dragRef = useRef(null);
  const panRef = useRef(null);
  const scrollRef = useRef(null);
  const sizeById = useMemo(() => new Map(model.nodes.map((node) => [node.id, nodeSize(node)])), [model.nodes]);
  // Posición por defecto: si la figura se ensancha, crece hacia los dos lados para mantener su centro
  // (así las flechas verticales siguen rectas).
  const defaultPositions = useMemo(
    () =>
      Object.fromEntries(
        model.nodes.map((node) => {
          const base = NODE_SIZES[node.kind] || NODE_SIZES.process;
          const extra = sizeById.get(node.id).width - base.width;
          return [node.id, { x: Math.max(12, node.x - extra / 2), y: node.y }];
        })
      ),
    [model.nodes, sizeById]
  );
  const visiblePositions = useMemo(
    () => Object.fromEntries(model.nodes.map((node) => [node.id, positions[node.id] || defaultPositions[node.id]])),
    [model.nodes, positions, defaultPositions]
  );
  const boardWidth = Math.max(
    model.width,
    ...model.nodes.map((node) => visiblePositions[node.id].x + sizeById.get(node.id).width + 120)
  );
  const boardHeight = Math.max(
    model.height,
    ...model.nodes.map((node) => visiblePositions[node.id].y + sizeById.get(node.id).height + 100)
  );
  const nodeById = new Map(model.nodes.map((node) => [node.id, node]));
  const indexById = new Map(blocks.map((block, index) => [`flow:block:${String(block.id ?? index)}`, index]));

  const handleNodeMove = (event, nodeId, keyboardDelta) => {
    if (keyboardDelta) {
      setPositions((current) => {
        const position = current[nodeId] || defaultPositions[nodeId];
        return { ...current, [nodeId]: { x: Math.max(12, position.x + keyboardDelta[0]), y: Math.max(12, position.y + keyboardDelta[1]) } };
      });
      return;
    }

    if (event.type === 'pointerdown') {
      // Solo el botón izquierdo arrastra nodos; el derecho/central sube al contenedor para mover el fondo.
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const position = visiblePositions[nodeId];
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

  // Mover el fondo: clic derecho o central en cualquier punto, o clic izquierdo sobre una zona vacía.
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
    const container = scrollRef.current;
    if (Math.abs(event.clientX - pan.x) + Math.abs(event.clientY - pan.y) > 4) pan.moved = true;
    container.scrollLeft = pan.scrollLeft - (event.clientX - pan.x);
    container.scrollTop = pan.scrollTop - (event.clientY - pan.y);
  };

  const handlePanEnd = (event) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    // Un clic simple (sin arrastrar) en una zona vacía quita la selección del bloque.
    if (pan.onEmptyArea && !pan.moved && event.type === 'pointerup') onSelectBlock?.(null);
    panRef.current = null;
    setPanning(false);
  };

  const handleEdgePointerDown = (event, edgeId, handle) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    edgeDragRef.current = { edgeId, axis: handle.axis, start: handle.value, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setDraggingEdgeId(edgeId);
  };

  const handleEdgePointerMove = (event) => {
    const drag = edgeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = drag.axis === 'x' ? (event.clientX - drag.x) / zoom : (event.clientY - drag.y) / zoom;
    setEdgeBends((current) => ({ ...current, [drag.edgeId]: Math.max(8, Math.round(drag.start + delta)) }));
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

  // Recorridos de todas las flechas: se usan en la capa de líneas (debajo) y en la de etiquetas (encima).
  const edgeRoutes = model.edges.flatMap((edge) => {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) return [];
    const route = edgePath(
      edge,
      { ...source, ...visiblePositions[source.id], size: sizeById.get(source.id) },
      { ...target, ...visiblePositions[target.id], size: sizeById.get(target.id) },
      edgeBends[edge.id]
    );
    return [{ edge, route }];
  });

  const resetLayout = () => {
    setPositions({});
    setEdgeBends({});
    setZoom(1);
  };

  return (
    <section className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-950/45 px-3 py-2">
        <div className="max-w-3xl space-y-0.5 text-[11px] leading-relaxed text-slate-400">
          <p>{tr('El rombo representa una decisión y las flechas muestran el recorrido. Arrastra los nodos para organizarlos; usa las flechas del bloque para cambiar el orden del programa.')}</p>
          <p className="text-slate-500">{tr('Mantén el clic derecho (o arrastra sobre una zona vacía) para mover el plano.')}</p>
          <p className="text-slate-500">
            {tr('Haz clic en un bloque para seleccionarlo y preguntar al mentor. Arrastra una flecha para recolocarla (doble clic la devuelve a su sitio).')}
          </p>
        </div>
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

      <div
        ref={scrollRef}
        className={`max-h-[70vh] select-none overflow-auto rounded-2xl border border-slate-700/80 bg-slate-950/65 shadow-inner ${
          panning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={handlePanStart}
        onPointerMove={handlePanMove}
        onPointerUp={handlePanEnd}
        onPointerCancel={handlePanEnd}
        onContextMenu={(event) => event.preventDefault()}
      >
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
                {Object.values(EDGE_STYLE).map(({ color, marker }) => (
                  <marker key={marker} id={marker} markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
                    <path d="M 1 1 L 9 5 L 1 9 L 3 5 z" fill={color} />
                  </marker>
                ))}
              </defs>
              {edgeRoutes.map(({ edge, route }) => {
                const highlighted = hoveredEdgeId === edge.id || draggingEdgeId === edge.id;
                const cursor = route.handle.axis === 'x' ? 'ew-resize' : 'ns-resize';
                const edgeHandlers = {
                  'data-flow-edge': true,
                  onPointerDown: (event) => handleEdgePointerDown(event, edge.id, route.handle),
                  onPointerMove: handleEdgePointerMove,
                  onPointerUp: handleEdgePointerUp,
                  onPointerCancel: handleEdgePointerUp,
                  onPointerEnter: () => setHoveredEdgeId(edge.id),
                  onPointerLeave: () => setHoveredEdgeId((current) => (current === edge.id ? null : current)),
                  onDoubleClick: () => resetEdge(edge.id),
                };
                const isLoop = edge.label === 'Repetir';
                const style = EDGE_STYLE[edge.label] || EDGE_STYLE.default;
                return (
                  <g key={edge.id}>
                    <path
                      d={route.d}
                      fill="none"
                      stroke={style.color}
                      strokeOpacity={highlighted ? 0.4 : 0.18}
                      strokeWidth={highlighted ? 10 : 7}
                      strokeLinejoin="round"
                    />
                    <path
                      d={route.d}
                      fill="none"
                      stroke={style.color}
                      strokeWidth={(isLoop ? 2.5 : 2) + (highlighted ? 1 : 0)}
                      strokeLinejoin="round"
                      strokeDasharray={isLoop ? '7 5' : undefined}
                      markerEnd={`url(#${style.marker})`}
                    />
                    {/* Zona de agarre invisible, más ancha que la línea para que sea fácil cogerla */}
                    <path
                      {...edgeHandlers}
                      d={route.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="16"
                      style={{ pointerEvents: 'stroke', cursor }}
                    >
                      <title>{tr('Arrastra para recolocar la flecha · doble clic para restablecerla')}</title>
                    </path>
                    {highlighted && (
                      <circle
                        {...edgeHandlers}
                        cx={route.handle.x}
                        cy={route.handle.y}
                        r="7"
                        fill="#f8fafc"
                        stroke={style.color}
                        strokeWidth="3"
                        style={{ pointerEvents: 'all', cursor }}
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
                active={node.block?.id === activeBlockId}
                selected={node.block != null && String(node.block.id) === String(selectedBlockId)}
                disabled={submitting}
                onFieldChange={onFieldChange}
                onMoveBlock={moveBlock}
                onMoveNode={handleNodeMove}
                onHoverBlock={onHoverBlock}
                onSelectBlock={onSelectBlock}
              />
            ))}

            {/* Etiquetas de las flechas (Sí / No / Repetir) en una capa por encima de los bloques
                para que nunca queden tapadas. No capturan el ratón. */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-40 overflow-visible"
              width={boardWidth}
              height={boardHeight}
              viewBox={`0 0 ${boardWidth} ${boardHeight}`}
            >
              {edgeRoutes
                .filter(({ edge }) => edge.label)
                .map(({ edge, route }) => {
                  const style = EDGE_STYLE[edge.label] || EDGE_STYLE.default;
                  const labelText = tr(edge.label);
                  const labelWidth = labelText.length * 7 + 18;
                  const highlighted = hoveredEdgeId === edge.id || draggingEdgeId === edge.id;
                  return (
                    <g key={edge.id} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }}>
                      <rect
                        x={route.labelX - labelWidth / 2}
                        y={route.labelY - 11}
                        width={labelWidth}
                        height={20}
                        rx={10}
                        fill="#020617"
                        stroke={style.color}
                        strokeWidth={highlighted ? 2 : 1.25}
                      />
                      <text x={route.labelX} y={route.labelY + 3} textAnchor="middle" fill={style.color} className="text-[11px] font-bold">
                        {labelText}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
