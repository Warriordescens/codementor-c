import { useEffect, useState } from 'react';
import { Bot, GraduationCap, MessageSquareText, Send, Sparkles, User } from 'lucide-react';
import { formatClockTime, getPedagogyMeta } from '../../utils/formatters';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import { t as tr } from '../../i18n';

const HINT_TEMPLATES = [
  tr('Fíjate en la diferencia entre asignar (=) y comparar (==) dentro del if.'),
  tr('Traza paso a paso el último valor de i en el bucle for: ¿llega a incluirse n?'),
  tr('¿Qué valor inicial tiene maximo si todas las notas del array son negativas?'),
];

export default function ChatTracker({
  recentChats = [],
  students = [],
  challenges = [],
  selectedStudent = null,
  studentChats = [],
  sendingHint = false,
  onSendHint,
}) {
  const [viewMode, setViewMode] = useState('all'); // 'all' | 'student'
  const [targetUserId, setTargetUserId] = useState('');
  const [targetChallengeId, setTargetChallengeId] = useState('');
  const [hintText, setHintText] = useState('');

  useEffect(() => {
    if (selectedStudent) {
      setTargetUserId(String(selectedStudent.id));
      if (selectedStudent.currentChallengeId) {
        setTargetChallengeId(String(selectedStudent.currentChallengeId));
      } else if (challenges[0]?.id) {
        setTargetChallengeId(String(challenges[0].id));
      }
      setViewMode('student');
    } else if (students[0] && !targetUserId) {
      setTargetUserId(String(students[0].id));
    }
  }, [selectedStudent, students, challenges, targetUserId]);

  useEffect(() => {
    if (!targetChallengeId && challenges[0]?.id) {
      setTargetChallengeId(String(challenges[0].id));
    }
  }, [challenges, targetChallengeId]);

  const displayedChats = viewMode === 'student' && selectedStudent ? studentChats : recentChats;

  const handleSubmitHint = async (e) => {
    e.preventDefault();
    const trimmed = hintText.trim();
    if (!trimmed || !targetUserId || !targetChallengeId || sendingHint) return;
    const ok = await onSendHint?.({
      userId: Number(targetUserId) || targetUserId,
      challengeId: Number(targetChallengeId) || targetChallengeId,
      message: trimmed,
    });
    if (ok !== false) {
      setHintText('');
    }
  };

  return (
    <div className="glass-panel flex flex-col overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
            <MessageSquareText className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Consultas IA y pistas directas')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Sigue las dudas en vivo y envía una pista dorada al chat del alumno')}
            </p>
          </div>
        </div>

        <div className="flex rounded-lg border border-slate-800 bg-slate-950/60 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setViewMode('all')}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === 'all'
                ? 'bg-indigo-500/20 text-indigo-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tr('Aula (')}{recentChats.length})
          </button>
          <button
            type="button"
            disabled={!selectedStudent}
            onClick={() => setViewMode('student')}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors disabled:opacity-40 ${
              viewMode === 'student' && selectedStudent
                ? 'bg-indigo-500/20 text-indigo-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {selectedStudent ? selectedStudent.name.split(' ')[0] : tr('Alumno')}
          </button>
        </div>
      </div>

      {/* Chat feed */}
      <div className="max-h-[320px] space-y-2.5 overflow-y-auto p-4">
        {displayedChats.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
            {tr('No hay mensajes registrados todavía.')}
          </div>
        ) : (
          displayedChats.map((msg) => {
            const isTeacher = msg.sender === 'teacher';
            const isStudent = msg.sender === 'student';
            const pedMeta = msg.pedagogyMode ? getPedagogyMeta(msg.pedagogyMode) : null;

            return (
              <div
                key={msg.id || `${msg.sender}-${msg.createdAt}-${msg.message?.slice(0, 10)}`}
                className={`rounded-xl border p-3 text-xs ${
                  isTeacher
                    ? 'border-amber-400/45 bg-amber-500/12'
                    : isStudent
                      ? 'border-indigo-500/30 bg-indigo-500/10'
                      : 'border-slate-800 bg-slate-900/75'
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isTeacher ? (
                      <GraduationCap className="h-3.5 w-3.5 text-amber-300" />
                    ) : isStudent ? (
                      <User className="h-3.5 w-3.5 text-indigo-300" />
                    ) : (
                      <Bot className="h-3.5 w-3.5 text-cyan-300" />
                    )}
                    <span className="font-semibold text-white">
                      {isTeacher
                        ? tr('Pista de {0}', [msg.senderName || 'Profesor'])
                        : isStudent
                          ? msg.userName || selectedStudent?.name || tr('Alumno')
                          : tr('Mentor IA')}
                    </span>
                    {msg.challengeTitle && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {msg.challengeTitle}
                      </span>
                    )}
                    {!isStudent && !isTeacher && pedMeta && (
                      <Badge tone="cyan" className="py-0 text-[10px]">
                        {pedMeta.shortLabel}
                      </Badge>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {formatClockTime(msg.createdAt)}
                  </span>
                </div>

                <p className="leading-relaxed text-slate-200">{msg.message}</p>

                {msg.diagnosis?.misconception && (
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-slate-950/70 px-2 py-0.5 text-[10px] text-indigo-300">
                    <Sparkles className="h-2.5 w-2.5" />
                    {tr('Diagnóstico:')} {msg.diagnosis.misconception}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Inline Teacher Direct Hint Form */}
      <form
        onSubmit={handleSubmitHint}
        className="space-y-2.5 border-t border-slate-800/90 bg-slate-950/65 p-4"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <GraduationCap className="h-3.5 w-3.5" />
            {tr('Enviar pista directa al alumno (en tiempo real)')}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <select
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
          >
            <option value="">{tr('Seleccionar alumno...')}</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.classGroup || '1º DAW'})
              </option>
            ))}
          </select>

          <select
            value={targetChallengeId}
            onChange={(e) => setTargetChallengeId(e.target.value)}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
          >
            {challenges.length === 0 ? (
              <option value="1">{tr('Reto 1')}</option>
            ) : (
              challenges.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {tr('Reto')} {ch.orderIndex}: {ch.title}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Quick hint presets */}
        <div className="flex flex-wrap gap-1">
          {HINT_TEMPLATES.map((tpl, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setHintText(tpl)}
              className="cursor-pointer rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200 transition-colors hover:border-amber-400/50 hover:bg-amber-500/20"
            >
              {tr('Plantilla #')}{i + 1}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={hintText}
            onChange={(e) => setHintText(e.target.value)}
            placeholder={tr('Escribe una pista socrática directa para este alumno...')}
            disabled={sendingHint}
            className="flex-1 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
          />
          <Button
            type="submit"
            variant="amber"
            size="sm"
            loading={sendingHint}
            disabled={!hintText.trim() || !targetUserId}
          >
            <Send className="h-3.5 w-3.5" />
            {tr('Enviar pista')}
          </Button>
        </div>
      </form>
    </div>
  );
}
