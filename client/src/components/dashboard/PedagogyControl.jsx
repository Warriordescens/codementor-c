import { useState } from 'react';
import { BrainCircuit, Check, Cpu, Globe2, Lightbulb, Sparkles, User } from 'lucide-react';
import { PEDAGOGY_MODES } from '../../utils/formatters';
import Badge from '../ui/Badge';
import { t as tr } from '../../i18n';

const MODE_LIST = [
  {
    ...PEDAGOGY_MODES.analogies,
    icon: Lightbulb,
    ringActive: 'border-cyan-400/70 bg-cyan-500/15 ring-1 ring-cyan-400/40',
    iconClass: 'text-cyan-300',
  },
  {
    ...PEDAGOGY_MODES.socratic,
    icon: BrainCircuit,
    ringActive: 'border-indigo-400/70 bg-indigo-500/15 ring-1 ring-indigo-400/40',
    iconClass: 'text-indigo-300',
  },
  {
    ...PEDAGOGY_MODES.c_memory,
    icon: Cpu,
    ringActive: 'border-violet-400/70 bg-violet-500/15 ring-1 ring-violet-400/40',
    iconClass: 'text-violet-300',
  },
];

export default function PedagogyControl({
  globalPedagogyMode = 'socratic',
  selectedStudent = null,
  saving = false,
  onApplyPedagogy,
}) {
  const [scope, setScope] = useState('global'); // 'global' | 'student'

  const effectiveScope = scope === 'student' && selectedStudent ? 'student' : 'global';
  const activeMode =
    effectiveScope === 'student'
      ? selectedStudent?.pedagogyMode || selectedStudent?.effectivePedagogyMode || globalPedagogyMode
      : globalPedagogyMode;

  const handleSelectMode = async (modeKey) => {
    if (saving) return;
    const target = effectiveScope === 'student' && selectedStudent ? selectedStudent.id : 'global';
    await onApplyPedagogy?.({ target, pedagogyMode: modeKey });
  };

  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Control Pedagógico de la IA')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Cambia en vivo cómo responde el Mentor IA en toda la clase o a un alumno')}
            </p>
          </div>
        </div>
        <Badge tone="cyan">{tr('Tiempo real')}</Badge>
      </div>

      {/* Scope Switcher */}
      <div className="mb-3.5 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-1">
        <button
          type="button"
          onClick={() => setScope('global')}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
            effectiveScope === 'global'
              ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Globe2 className="h-3.5 w-3.5" />
          {tr('Toda la clase')}
        </button>

        <button
          type="button"
          disabled={!selectedStudent}
          onClick={() => setScope('student')}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
            effectiveScope === 'student'
              ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          <span className="truncate">
            {selectedStudent ? selectedStudent.name.split(' ')[0] : tr('Selecciona alumno')}
          </span>
        </button>
      </div>

      {/* Mode Cards */}
      <div className="space-y-2">
        {MODE_LIST.map((mode) => {
          const Icon = mode.icon;
          const isActive = activeMode === mode.key;

          return (
            <button
              key={mode.key}
              type="button"
              disabled={saving}
              onClick={() => handleSelectMode(mode.key)}
              className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-all disabled:opacity-60 ${
                isActive
                  ? mode.ringActive
                  : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-900/90'
              }`}
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950/70 ring-1 ring-white/10">
                <Icon className={`h-4 w-4 ${mode.iconClass}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{mode.label}</span>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                      <Check className="h-3 w-3" /> {tr('Activo')}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  {mode.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
