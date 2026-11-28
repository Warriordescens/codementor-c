import { BookOpen, Cpu, Target } from 'lucide-react';
import Badge from '../ui/Badge';
import { t as tr } from '../../i18n';

const DIFFICULTY_TONE = {
  Inicial: 'emerald',
  Básico: 'emerald',
  Intermedio: 'amber',
  Avanzado: 'rose',
  easy: 'emerald',
  medium: 'amber',
  hard: 'rose',
};

export default function ChallengeInfo({ challenge }) {
  if (!challenge) return null;

  const diffLabel =
    challenge.difficulty === 'easy'
      ? 'Inicial'
      : challenge.difficulty === 'medium'
        ? 'Intermedio'
        : challenge.difficulty === 'hard'
          ? 'Avanzado'
          : challenge.difficulty || tr('Práctica C');

  return (
    <div className="glass-panel rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="indigo">
            <Cpu className="h-3 w-3" />
            {challenge.concept}
          </Badge>
          <Badge tone={DIFFICULTY_TONE[challenge.difficulty] || 'cyan'}>{tr(diffLabel)}</Badge>
        </div>
        {challenge.subtitle && (
          <span className="text-xs font-medium text-slate-400">{challenge.subtitle}</span>
        )}
      </div>

      <h2 className="mt-3 text-lg font-bold tracking-tight text-white sm:text-xl">
        {challenge.title}
      </h2>

      <p className="mt-2 text-sm leading-relaxed text-slate-300">{challenge.description}</p>

      {challenge.goalSummary && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.08] px-3.5 py-2.5">
          <Target className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
          <div className="text-xs leading-relaxed text-indigo-100/90">
            <span className="font-semibold text-indigo-300">{tr('Objetivo:')} </span>
            {challenge.goalSummary}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
        <BookOpen className="h-3.5 w-3.5 text-slate-500" />
        <span>
          {tr('Ajusta los bloques y pulsa')} <strong className="text-slate-200">{tr('Enviar solución')}</strong>{' '}
          {tr('cuando estés listo para validar todos los casos de prueba.')}
        </span>
      </div>
    </div>
  );
}
