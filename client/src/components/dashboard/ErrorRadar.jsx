import { AlertOctagon, Radar, Users } from 'lucide-react';
import { getErrorTagMeta } from '../../utils/formatters';
import Badge from '../ui/Badge';
import { t as tr } from '../../i18n';

export default function ErrorRadar({ errorRadar = [] }) {
  const maxCount = Math.max(1, ...errorRadar.map((e) => e.count || 0));

  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30">
            <Radar className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Radar de Errores Conceptuales')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Errores más frecuentes en el aula ordenados por impacto')}
            </p>
          </div>
        </div>
        <Badge tone="rose">{errorRadar.length} patrones</Badge>
      </div>

      {errorRadar.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
          {tr('Aún no se han registrado errores conceptuales en el aula.')}
        </div>
      ) : (
        <div className="space-y-3.5">
          {errorRadar.map((item, idx) => {
            const meta = getErrorTagMeta(item.errorTag);
            const widthPct = Math.max(10, Math.round(((item.count || 0) / maxCount) * 100));
            const studentNames = Array.isArray(item.students) ? item.students : [];

            return (
              <div
                key={item.errorTag || idx}
                className="rounded-xl border border-slate-800/85 bg-slate-900/60 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span className="truncate text-xs font-bold text-white">
                        {item.label || meta?.label || item.errorTag}
                      </span>
                    </div>
                    {item.concept && (
                      <p className="mt-0.5 text-[11px] text-slate-400">{tr('Concepto:')} {item.concept}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge tone="amber">{item.count} fallos</Badge>
                    <Badge tone="slate">
                      <Users className="h-2.5 w-2.5" />
                      {item.studentCount ?? studentNames.length}
                    </Badge>
                  </div>
                </div>

                {/* Frequency bar */}
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className="h-full rounded-full transition-all duration-300 bg-rose-500"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>

                {/* Affected student pills */}
                {studentNames.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {studentNames.map((s, sIdx) => {
                      const label = typeof s === 'string' ? s : s?.name || s?.username || tr('Alumno');
                      const key = typeof s === 'string' ? s : s?.id ?? `${label}-${sIdx}`;
                      return (
                        <span
                          key={key}
                          className="rounded-md border border-slate-700/80 bg-slate-950/70 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
