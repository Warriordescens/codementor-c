import { Bot, GraduationCap, Lightbulb, Sparkles, User } from 'lucide-react';
import { formatClockTime, getPedagogyMeta } from '../../utils/formatters';

export default function ChatMessage({ message, onPickSuggestion }) {
  const sender = message.sender || 'ai';
  const time = formatClockTime(message.createdAt);

  if (sender === 'teacher') {
    return (
      <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/18 via-amber-500/10 to-orange-500/10 p-3.5 shadow-lg shadow-amber-500/10 animate-fade-in">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <GraduationCap className="h-4 w-4" />
            <span>Pista del Profesor</span>
            {message.senderName && (
              <span className="font-normal text-amber-200/80">· {message.senderName}</span>
            )}
          </div>
          {time && <span className="text-[10px] text-amber-200/70">{time}</span>}
        </div>
        <p className="whitespace-pre-wrap text-xs leading-relaxed text-amber-50">
          {message.message}
        </p>
      </div>
    );
  }

  if (sender === 'student') {
    return (
      <div className="flex justify-end animate-fade-in">
        <div className="max-w-[88%] rounded-2xl rounded-br-md border border-indigo-400/35 bg-indigo-500/20 px-3.5 py-2.5">
          <div className="mb-1 flex items-center justify-end gap-1.5 text-[10px] text-indigo-200/75">
            <span>Tú</span>
            {time && <span>· {time}</span>}
            <User className="h-3 w-3" />
          </div>
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-indigo-50">
            {message.message}
          </p>
        </div>
      </div>
    );
  }

  // AI Socratic Message
  const pedMeta = message.pedagogyMode ? getPedagogyMeta(message.pedagogyMode) : null;
  const concept = message.diagnosis?.concept;

  return (
    <div className="flex items-start gap-2.5 animate-fade-in">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/30 to-cyan-500/30 text-cyan-300 ring-1 ring-cyan-400/30">
        <Bot className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-slate-700/75 bg-slate-900/85 px-3.5 py-2.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-cyan-300">Mentor IA</span>
            {pedMeta && (
              <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${pedMeta.badgeClass}`}>
                {pedMeta.shortLabel}
              </span>
            )}
            {concept && (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                <Sparkles className="h-2.5 w-2.5 text-indigo-400" />
                {concept}
              </span>
            )}
          </div>
          {time && <span className="text-[10px] text-slate-500">{time}</span>}
        </div>

        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
          {message.message}
        </p>

        {message.suggestedQuestion && onPickSuggestion && (
          <button
            type="button"
            onClick={() => onPickSuggestion(message.suggestedQuestion)}
            className="mt-2.5 flex w-full cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1.5 text-left text-[11px] text-indigo-200 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/20"
          >
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="line-clamp-2">{message.suggestedQuestion}</span>
          </button>
        )}
      </div>
    </div>
  );
}
