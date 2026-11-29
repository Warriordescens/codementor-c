import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { t as tr } from '../../i18n';

export default function TomorrowPlanModal({
  open,
  onClose,
  data,
  loading,
  error,
  creatingDrill,
  drillResult,
  onRegenerate,
  onCreateDrill,
}) {
  const plan = data?.plan;
  const classroomName = data?.classroom?.name || tr('Clase activa');
  const aiMode = data?.aiMode === 'openai' ? 'OpenAI' : tr('Demo local');

  return (
    <Modal
      open={open}
      onClose={() => !creatingDrill && onClose()}
      title={tr('Plan para la clase de mañana')}
      subtitle={`${classroomName} · ${tr('Copiloto pedagógico')} (${aiMode})`}
      maxWidth="max-w-3xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={creatingDrill}>
            {tr('Cerrar')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onRegenerate}
            disabled={loading || creatingDrill}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {tr('Regenerar')}
          </Button>
          {plan?.suggestedDrill && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onCreateDrill(plan.suggestedDrill)}
              loading={creatingDrill}
              disabled={loading}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {tr('Crear borrador de refuerzo')}
            </Button>
          )}
        </>
      }
    >
      {loading && !plan ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          <span className="text-xs">{tr('Analizando bloqueos del aula y preparando guión de mañana...')}</span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      ) : plan ? (
        <div className="space-y-4">
          {/* Resumen ejecutivo */}
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                <CalendarCheck2 className="h-4 w-4 text-indigo-400" />
                {tr('Diagnóstico de grupo')}
              </span>
              <div className="flex items-center gap-1.5 text-[11px]">
                <Badge tone="emerald">🟢 {plan.metrics?.reasoning ?? 0}</Badge>
                <Badge tone="amber">🟡 {plan.metrics?.stuck ?? 0}</Badge>
                <Badge tone="rose">🔴 {plan.metrics?.guessing ?? 0}</Badge>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-200">{plan.summary}</p>
          </div>

          {/* Bloqueos principales */}
          {plan.topBlockers?.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                {tr('Conceptos bloqueantes detectados')}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {plan.topBlockers.map((b) => (
                  <div
                    key={b.errorTag}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{b.label}</span>
                      <Badge tone="amber">{b.affectedPercent}% {tr('clase')}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{b.concept}</p>
                    {b.boardExample && (
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 px-2.5 py-1.5 font-mono text-[10px] text-cyan-300">
                        {b.boardExample}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Guión de 10 minutos */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              {tr('Guión para los primeros 10 minutos')}
            </h3>
            <div className="space-y-2">
              {(plan.tenMinuteWarmup || []).map((step, idx) => (
                <div
                  key={`${step.minutes}-${idx}`}
                  className="flex gap-3 rounded-xl border border-slate-800/90 bg-slate-900/50 p-3"
                >
                  <span className="shrink-0 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-cyan-300">
                    {step.minutes}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{step.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{step.action}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Agrupación de alumnos */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-amber-200">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  {tr('Refuerzo prioritario')}
                </span>
                <span>{plan.interventionGroups?.needsSupport?.length ?? 0}</span>
              </div>
              {plan.interventionGroups?.needsSupport?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {plan.interventionGroups.needsSupport.map((s) => (
                    <span
                      key={s.id}
                      className="rounded-lg border border-amber-500/30 bg-slate-950/60 px-2 py-1 text-[11px] text-amber-100"
                      title={s.errorLabel}
                    >
                      {s.status === 'guessing' ? '🔴' : '🟡'} {s.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">{tr('Ningún alumno en bloqueo crítico ahora.')}</p>
              )}
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-200">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {tr('Listos para reto extra')}
                </span>
                <span>{plan.interventionGroups?.readyForExtension?.length ?? 0}</span>
              </div>
              {plan.interventionGroups?.readyForExtension?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {plan.interventionGroups.readyForExtension.map((s) => (
                    <span
                      key={s.id}
                      className="rounded-lg border border-emerald-500/30 bg-slate-950/60 px-2 py-1 text-[11px] text-emerald-100"
                    >
                      🟢 {s.name} ({s.completedChallenges})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">{tr('Aún consolidando los retos base.')}</p>
              )}
            </div>
          </div>

          {/* Micro-ejercicio sugerido + feedback de creación */}
          {plan.suggestedDrill && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  {tr('Micro-refuerzo sugerido:')} {plan.suggestedDrill.title}
                </div>
                <Badge tone="cyan">{plan.suggestedDrill.concept}</Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{plan.suggestedDrill.description}</p>
              {drillResult && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <span>
                    {tr('Borrador creado:')} <strong>{drillResult.challenge?.title}</strong>
                  </span>
                  <a
                    href="#/profesor/tareas"
                    onClick={onClose}
                    className="font-semibold text-emerald-300 underline hover:text-white"
                  >
                    {tr('Revisar y publicar en Tareas')}
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
