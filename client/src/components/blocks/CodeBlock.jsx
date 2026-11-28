import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Lock } from 'lucide-react';
import {
  BLOCK_CATEGORY_STYLE,
  getBlockFieldValue,
  normalizeBlockFields,
} from '../../utils/formatters';
import { t as tr } from '../../i18n';

function renderInteractiveParts(template, fieldsMap, block, selectClass, onFieldChange) {
  const parts = String(template || '').split(/(\{\{\w+\}\})/g);

  return parts.map((part, idx) => {
    const match = part.match(/^\{\{(\w+)\}\}$/);
    if (!match) {
      return (
        <span key={idx} className="whitespace-pre-wrap">
          {part}
        </span>
      );
    }

    const key = match[1];
    const field = fieldsMap.get(key);
    const currentValue = getBlockFieldValue(block, key);

    if (!field || !field.options?.length || block.editable === false) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-block rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-200"
        >
          {currentValue}
        </span>
      );
    }

    return (
      <select
        key={idx}
        value={currentValue}
        aria-label={field.label || key}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => onFieldChange(block.id, key, e.target.value)}
        className={`mx-1 inline-block cursor-pointer rounded-lg border px-2 py-1 font-mono text-xs font-semibold shadow-sm outline-none transition-all hover:brightness-110 focus:ring-2 focus:ring-indigo-400/50 ${selectClass}`}
      >
        {field.options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-slate-900 text-slate-100">
            {opt.label}
          </option>
        ))}
      </select>
    );
  });
}

export default function CodeBlock({
  block,
  index,
  isHighlighted,
  onFieldChange,
  onHover,
  onLeave,
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const catStyle = BLOCK_CATEGORY_STYLE[block.category] || BLOCK_CATEGORY_STYLE.action;
  const fields = normalizeBlockFields(block);
  const fieldsMap = new Map(fields.map((f) => [f.key, f]));

  const displayTemplate = block.label || String(block.cTemplate || '').trim();

  const isStructural = block.editable === false || fields.length === 0;
  const indentLevel = Math.min(Math.max(Number(block.indent) || 0, 0), 3);

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        marginLeft: `${indentLevel * 18}px`,
      }}
      onMouseEnter={() => onHover?.(block.id)}
      onMouseLeave={() => onLeave?.()}
      onFocus={() => onHover?.(block.id)}
      className={`group relative flex items-center gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 transition-all duration-150 ${
        catStyle.border
      } ${catStyle.bg} ${
        isDragging
          ? 'z-30 scale-[1.01] border-indigo-400/80 bg-slate-900/95 shadow-2xl ring-2 ring-indigo-400/50'
          : isHighlighted
            ? 'border-indigo-400/75 bg-indigo-500/15 shadow-lg ring-1 ring-indigo-400/50'
            : 'border-slate-700/70 hover:border-slate-600/90'
      }`}
    >
      {/* Drag Handle */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        title={tr('Arrastra para reordenar este bloque')}
        className="flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-800/80 hover:text-slate-200 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {/* Line order index */}
      <span className="w-5 shrink-0 font-mono text-[11px] font-medium text-slate-500 select-none">
        {index + 1}
      </span>

      {/* Block content */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-y-1.5">
        <div
          className={`flex flex-wrap items-center font-mono text-xs leading-relaxed sm:text-[13px] ${
            isStructural ? 'text-slate-300' : 'text-slate-100'
          }`}
        >
          {renderInteractiveParts(
            displayTemplate,
            fieldsMap,
            block,
            catStyle.select,
            onFieldChange
          )}
        </div>
      </div>

      {/* Category & Structural indicator */}
      <div className="flex shrink-0 items-center gap-1.5">
        {isHighlighted && (
          <span className="hidden rounded-md bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-200 sm:inline">
            {tr('Sincronizado')}
          </span>
        )}
        {isStructural && (
          <span
            title={tr('Bloque estructural (puedes moverlo para cambiar el orden)')}
            className="text-slate-500"
          >
            <Lock className="h-3 w-3" />
          </span>
        )}
        <span
          className={`hidden rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider sm:inline-block ${catStyle.badge}`}
        >
          {catStyle.label}
        </span>
      </div>
    </div>
  );
}
