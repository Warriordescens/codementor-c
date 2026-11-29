import { GitBranch, Play, RotateCcw, Sparkles } from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import FlowchartCanvas from './FlowchartCanvas';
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
  selectedBlockId,
  onSelectBlock,
  palette = null,
  onAddBlock,
  onRemoveBlock,
  onClearBlocks,
}) {
  return (
    <div className="glass-panel flex flex-col rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Diagrama de flujo interactivo')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Explora las decisiones y bucles en un plano 2D; cambia los valores y el orden del programa.')}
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

      <FlowchartCanvas
        blocks={blocks}
        activeBlockId={activeBlockId}
        submitting={submitting}
        onReorder={onReorder}
        onFieldChange={onFieldChange}
        onHoverBlock={onHoverBlock}
        selectedBlockId={selectedBlockId}
        onSelectBlock={onSelectBlock}
        palette={palette}
        onAddBlock={onAddBlock}
        onRemoveBlock={onRemoveBlock}
        onClearBlocks={onClearBlocks}
      />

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
