import { CheckCircle2, CircleDot, Lock, Sparkles } from 'lucide-react';

export default function ChallengeSelector({ challenges = [], selectedId, onSelect }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {challenges.map((ch, idx) => {
        const isSelected = String(ch.id) === String(selectedId);
        const completed = Boolean(ch.completed);
        const order = ch.orderIndex || ch.order_index || idx + 1;

        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => onSelect(ch.id)}
            className={`group relative flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-150 ${
              isSelected
                ? 'border-indigo-400/60 bg-indigo-500/12 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-400/30'
                : 'border-slate-800/90 bg-slate-900/65 hover:border-slate-700 hover:bg-slate-900/95'
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
                completed
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : isSelected
                    ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40'
                    : 'bg-slate-800 text-slate-400'
              }`}
            >
              {completed ? <CheckCircle2 className="h-4 w-4" /> : `0${order}`}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300/90">
                  Reto {order}
                </span>
                {completed ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Superado
                  </span>
                ) : ch.attempts > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    <CircleDot className="h-2.5 w-2.5 text-amber-400" />
                    {ch.attempts} {ch.attempts === 1 ? 'intento' : 'intentos'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <Sparkles className="h-2.5 w-2.5" /> Nuevo
                  </span>
                )}
              </div>

              <div className="mt-0.5 truncate text-sm font-bold text-white">{ch.title}</div>
              <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                {ch.concept || ch.subtitle}
              </div>
            </div>

            {ch.locked && <Lock className="h-4 w-4 text-slate-600" />}
          </button>
        );
      })}
    </div>
  );
}
