import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { getErrorTagMeta } from '../../utils/formatters';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import { t as tr } from '../../i18n';

export default function TestResults({ evaluation, hasNextChallenge, onNextChallenge, onAskCoach }) {
  if (!evaluation) return null;

  const {
    passed,
    score = 0,
    passedCount,
    totalCount,
    errorTag,
    errorLabel,
    errorSummary,
    testResults = [],
  } = evaluation;

  const passedTotal = passedCount ?? testResults.filter((it) => it.passed).length;
  const total = totalCount ?? testResults.length;
  const tagMeta = getErrorTagMeta(errorTag);

  return (
    <div className="glass-panel overflow-hidden rounded-2xl animate-fade-in">
      {/* Summary Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 ${
          passed
            ? 'border-emerald-500/30 bg-emerald-500/10'
            : 'border-amber-500/30 bg-amber-500/[0.08]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              passed
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
            }`}
          >
            {passed ? <Trophy className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-white sm:text-base">
                {passed
                  ? tr('¡Reto superado! Todos los casos han pasado')
                  : tr('Revisa tu lógica: algunos casos fallaron')}
              </h3>
              <Badge tone={passed ? 'emerald' : 'amber'}>
                {passedTotal}/{total} pruebas · {score}%
              </Badge>
              {!passed && (errorLabel || tagMeta?.label) && (
                <Badge tone="rose">{errorLabel || tagMeta?.label}</Badge>
              )}
            </div>

            {errorSummary && !passed && (
              <p className="mt-1.5 text-xs leading-relaxed text-amber-100/90">{errorSummary}</p>
            )}
            {passed && (
              <p className="mt-1 text-xs text-emerald-200/85">
                {tr('Tu solución en C maneja correctamente tanto los casos normales como los casos límite.')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!passed && onAskCoach && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onAskCoach(
                  tr('¿Por qué falla mi solución en los casos de prueba? Ayúdame a razonarlo sin darme la respuesta.')
                )
              }
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              {tr('Preguntar al Mentor IA')}
            </Button>
          )}
          {passed && hasNextChallenge && onNextChallenge && (
            <Button variant="success" size="sm" onClick={onNextChallenge}>
              {tr('Siguiente reto')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Individual Test Cases */}
      <div className="divide-y divide-slate-800/75 p-4">
        {testResults.map((tc, idx) => (
          <div
            key={tc.id || idx}
            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              {tc.passed ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-white">
                    {tc.name || `Caso ${idx + 1}`}
                  </span>
                  {tc.isEdgeCase && (
                    <Badge tone="violet" className="py-0 text-[10px]">
                      <FlaskConical className="h-2.5 w-2.5" />
                      {tr('Caso límite')}
                    </Badge>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-slate-300">
                    {tr('Entrada:')} <strong className="text-white">{tc.inputLabel ?? tc.input}</strong>
                  </span>
                  <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-slate-300">
                    {tr('Esperado:')} <strong className="text-emerald-300">{String(tc.expected)}</strong>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 ${
                      tc.passed
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {tr('Obtenido:')} <strong>{String(tc.actual)}</strong>
                  </span>
                </div>

                {tc.explanation && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{tc.explanation}</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
