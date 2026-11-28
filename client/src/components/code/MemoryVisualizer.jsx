import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  Terminal,
} from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import { t as tr } from '../../i18n';

const STATUS_STYLES = {
  garbage: {
    card: 'border-rose-500/55 bg-rose-500/10 animate-pulse',
    badge: 'rose',
    label: tr('BASURA STACK'),
    valueText: 'text-rose-300',
  },
  oob: {
    card: 'border-red-500/65 bg-red-500/15',
    badge: 'rose',
    label: tr('OUT-OF-BOUNDS'),
    valueText: 'text-red-300',
  },
  updated: {
    card: 'border-emerald-500/45 bg-emerald-500/10',
    badge: 'emerald',
    label: tr('ACTUALIZADO'),
    valueText: 'text-emerald-300',
  },
  warning: {
    card: 'border-amber-500/45 bg-amber-500/10',
    badge: 'amber',
    label: tr('ATENCIÓN'),
    valueText: 'text-amber-300',
  },
  normal: {
    card: 'border-slate-800 bg-slate-900/75',
    badge: 'slate',
    label: 'OK',
    valueText: 'text-slate-100',
  },
};

export default function MemoryVisualizer({
  trace = null,
  isOpen = false,
  loading = false,
  activeBlockId = null,
  onToggle,
  onHoverBlock,
}) {
  const [stepsOpen, setStepsOpen] = useState(false);

  const cells = trace?.cells || trace?.memoryCells || [];
  const steps = trace?.steps || [];
  const hasHazard = Boolean(trace?.hasMemoryHazard);
  const hazardText =
    trace?.hazardMessage ||
    trace?.hazardSummary ||
    tr('Peligro de memoria detectado: revisa variables sin inicializar, accesos fuera de límites o punteros sin desreferenciar (*).');

  return (
    <div className="glass-panel overflow-hidden rounded-2xl">
      {/* Header & Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/90 bg-slate-900/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-white">{tr('Mapa de Memoria RAM / Stack en C')}</h3>
              {trace?.sampleInputLabel && (
                <span className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  {trace.sampleInputLabel}
                </span>
              )}
              {hasHazard && (
                <Badge tone="rose" dot pulse>
                  {tr('Riesgo de memoria')}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {isOpen
                ? tr('Inspecciona direcciones hexadecimales, valores en el Stack y punteros en tiempo real')
                : tr('Visualiza cómo tus bloques modifican la memoria RAM y detecta basura o desbordamientos')}
            </p>
          </div>
        </div>

        <Button
          variant={isOpen ? 'secondary' : 'primary'}
          size="sm"
          onClick={() => onToggle?.(!isOpen)}
        >
          {isOpen ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              {tr('Ocultar Inspector')}
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              {tr('Inspector de Memoria C')}
            </>
          )}
        </Button>
      </div>

      {/* Body */}
      {isOpen ? (
        <div className="space-y-4 bg-slate-950 p-4 animate-fade-in">
          {loading && !trace ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              <span>{tr('Simulando estado de la pila (Stack) en C...')}</span>
            </div>
          ) : !trace ? (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-6 text-center text-xs text-slate-400">
              {tr('No hay traza de memoria disponible todavía. Modifica un bloque o envía tu solución para inspeccionar el Stack.')}
            </div>
          ) : (
            <>
              {/* Hazard Alert Banner */}
              {hasHazard && (
                <div className="flex items-start gap-3 rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs text-rose-100 shadow-lg shadow-rose-950/30">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="space-y-0.5">
                    <div className="font-bold text-rose-200">
                      {tr('Alerta de Seguridad de Memoria en C')}
                    </div>
                    <p className="leading-relaxed text-rose-200/90">{hazardText}</p>
                  </div>
                </div>
              )}

              {/* Memory Cells Grid */}
              {cells.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {cells.map((cell, idx) => {
                    const statusKey = STATUS_STYLES[cell.status] ? cell.status : 'normal';
                    const style = STATUS_STYLES[statusKey];
                    const currentVal =
                      cell.currentValue !== undefined ? cell.currentValue : cell.value;
                    const hasInitialDiff =
                      cell.initialValue !== undefined &&
                      String(cell.initialValue) !== String(currentVal);
                    const pointerTarget = cell.pointsTo || cell.targetAddress || null;
                    const isHighlighted = Boolean(
                      cell.blockId && activeBlockId && cell.blockId === activeBlockId
                    );

                    return (
                      <div
                        key={`${cell.address || idx}-${cell.name || idx}`}
                        onMouseEnter={() => cell.blockId && onHoverBlock?.(cell.blockId)}
                        onMouseLeave={() => cell.blockId && onHoverBlock?.(null)}
                        className={`rounded-xl border p-3 transition-all ${style.card} ${
                          isHighlighted ? 'ring-2 ring-indigo-400/80' : ''
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-cyan-300/90">
                            {cell.address || `0x7ffd${String(idx * 4).padStart(2, '0')}`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                              {cell.type || 'int'}
                            </span>
                            {statusKey !== 'normal' && (
                              <Badge tone={style.badge}>{style.label}</Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-white">
                            {cell.name}
                          </span>
                          <div className="flex items-center gap-1.5 font-mono text-xs">
                            {hasInitialDiff && (
                              <>
                                <span className="text-slate-500 line-through">
                                  {String(cell.initialValue)}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-500" />
                              </>
                            )}
                            <span className={`font-bold ${style.valueText}`}>
                              {currentVal !== undefined && currentVal !== null
                                ? String(currentVal)
                                : '???'}
                            </span>
                          </div>
                        </div>

                        {pointerTarget && (
                          <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                            <span>→ apunta a {pointerTarget}</span>
                          </div>
                        )}

                        {cell.note && (
                          <p className="mt-2 text-[11px] leading-snug text-slate-400">
                            {cell.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Collapsible Execution Steps */}
              {steps.length > 0 && (
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/50">
                  <button
                    type="button"
                    onClick={() => setStepsOpen((prev) => !prev)}
                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800/40"
                  >
                    <span className="flex items-center gap-2">
                      <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                      {tr('Traza paso a paso (')}{steps.length} pasos)
                    </span>
                    {stepsOpen ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {stepsOpen && (
                    <div className="divide-y divide-slate-800/70 border-t border-slate-800/80">
                      {steps.map((step, i) => {
                        const isSynced = Boolean(
                          step.blockId && activeBlockId && step.blockId === activeBlockId
                        );
                        return (
                          <div
                            key={step.id || i}
                            onMouseEnter={() => step.blockId && onHoverBlock?.(step.blockId)}
                            onMouseLeave={() => step.blockId && onHoverBlock?.(null)}
                            className={`flex items-start gap-3 px-3.5 py-2 text-xs transition-colors ${
                              isSynced
                                ? 'bg-indigo-500/15 text-indigo-100'
                                : step.blockId
                                  ? 'cursor-pointer text-slate-300 hover:bg-slate-800/45'
                                  : 'text-slate-400'
                            }`}
                          >
                            <span className="mt-0.5 w-5 shrink-0 font-mono text-[10px] font-bold text-slate-500">
                              #{i + 1}
                            </span>
                            <div className="flex-1">
                              <span>{step.description || step.label || step.action || String(step)}</span>
                              {step.detail && (
                                <span className="ml-2 font-mono text-[11px] text-cyan-300/80">
                                  {step.detail}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 px-4 py-3 text-xs text-slate-400">
          <span>
            {tr('Inspecciona el Stack de C en vivo: direcciones de memoria, variables sin inicializar y punteros.')}
          </span>
          <button
            type="button"
            onClick={() => onToggle?.(true)}
            className="cursor-pointer font-semibold text-emerald-300 underline-offset-4 hover:text-emerald-200 hover:underline"
          >
            {tr('Abrir Inspector de Memoria →')}
          </button>
        </div>
      )}
    </div>
  );
}
