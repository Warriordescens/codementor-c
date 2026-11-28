import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Blocks, Play, RotateCcw, Sparkles } from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import CodeBlock from './CodeBlock';
import { t as tr } from '../../i18n';

export default function BlockEditor({
  blocks = [],
  activeBlockId,
  changedBlocksCount = 0,
  submitting = false,
  onReorder,
  onFieldChange,
  onReset,
  onSubmit,
  onHoverBlock,
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = blocks.findIndex((b) => b.id === active.id);
    const newIndex = blocks.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const next = arrayMove(blocks, oldIndex, newIndex);
    onReorder?.(next);
  };

  return (
    <div className="glass-panel flex flex-col rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
            <Blocks className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Editor de Bloques Visuales')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Arrastra los bloques para reordenar · Cambia las opciones en los selectores')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {changedBlocksCount > 0 ? (
            <Badge tone="indigo">
              <Sparkles className="h-3 w-3" />
              {changedBlocksCount} {changedBlocksCount === 1 ? 'cambio' : 'cambios'}
            </Badge>
          ) : (
            <Badge tone="slate">{tr('Sin cambios pendientes')}</Badge>
          )}
        </div>
      </div>

      {/* Draggable Stack */}
      <div className="space-y-2 p-4">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
            {blocks.map((block, index) => (
              <CodeBlock
                key={block.id}
                block={block}
                index={index}
                isHighlighted={activeBlockId === block.id}
                onFieldChange={onFieldChange}
                onHover={(id) => onHoverBlock?.(id)}
                onLeave={() => onHoverBlock?.(null)}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-900/45 px-4 py-3">
        <Button variant="secondary" size="sm" onClick={onReset} disabled={submitting}>
          <RotateCcw className="h-3.5 w-3.5" />
          {tr('Reiniciar bloques')}
        </Button>

        <Button
          variant="primary"
          size="md"
          loading={submitting}
          onClick={onSubmit}
          className="min-w-[175px]"
        >
          <Play className="h-4 w-4 fill-current" />
          {tr('Enviar solución')}
        </Button>
      </div>
    </div>
  );
}
