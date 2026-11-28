import { useEffect, useRef, useState } from 'react';
import { BrainCircuit, Loader2, MousePointerClick, Send, Sparkles, X } from 'lucide-react';
import { getPedagogyMeta } from '../../utils/formatters';
import ChatMessage from './ChatMessage';
import { t as tr } from '../../i18n';

const QUICK_CHIPS = [
  tr('¿Qué hace esta línea?'),
  tr('¿Por qué falla el caso límite?'),
  tr('No entiendo el bucle'),
];

// Sugerencias cuando el alumno tiene un bloque seleccionado en el diagrama.
const BLOCK_CHIPS = [
  tr('¿Qué hace este bloque?'),
  tr('¿Está bien colocado este bloque?'),
  tr('¿Qué valor debería elegir aquí?'),
];

export default function ChatPanel({
  messages = [],
  pedagogyMode = 'socratic',
  sending = false,
  onSendMessage,
  pedagogyNotice = null,
  selectedBlockText = '',
  onClearSelectedBlock,
}) {
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);
  const pedMeta = getPedagogyMeta(pedagogyMode);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const submitMessage = async (text) => {
    const trimmed = String(text || '').trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage?.(trimmed);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitMessage(input);
  };

  return (
    <aside className="glass-panel flex h-[600px] flex-col overflow-hidden rounded-2xl lg:h-[calc(100vh-6rem)]">
      {/* Header */}
      <div className="border-b border-slate-800/90 bg-slate-900/75 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl text-indigo-300 ring-1 ring-indigo-400/35 bg-indigo-500/30">
              <BrainCircuit className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">{tr('Mentor IA Socrático')}</h3>
              <p className="text-[11px] text-slate-400">{tr('Guía tus dudas sin darte la solución')}</p>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${pedMeta.badgeClass}`}
          >
            <Sparkles className="h-3 w-3" />
            {tr('Estilo activo:')} {pedMeta.label}
          </span>
        </div>

        {pedagogyNotice && (
          <div className="mt-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] text-cyan-200 animate-fade-in">
            {pedagogyNotice}
          </div>
        )}
      </div>

      {/* Messages Stream */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-3">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-white">{tr('¿Atascado en alguna línea?')}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {tr('Pregúntame sobre tus bloques actuales o sobre un caso límite. Te haré preguntas guía en modo')} <strong className="text-indigo-300">{pedMeta.label}</strong>.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessage
              key={msg.id || `${msg.sender}-${msg.createdAt}-${msg.message?.slice(0, 12)}`}
              message={msg}
              onPickSuggestion={(q) => submitMessage(q)}
            />
          ))
        )}

        {sending && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-400 animate-fade-in">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            <span>{tr('El mentor está analizando tus bloques...')}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick chips + Input */}
      <div className="border-t border-slate-800/90 bg-slate-950/60 p-3">
        {selectedBlockText && (
          <div className="mb-2.5 flex items-start gap-2 rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-2.5 py-2 animate-fade-in">
            <MousePointerClick className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">{tr('Preguntando sobre el bloque')}</p>
              <p className="mt-0.5 break-words font-mono text-[11px] text-slate-100">{selectedBlockText}</p>
            </div>
            <button
              type="button"
              onClick={onClearSelectedBlock}
              aria-label={tr('Quitar bloque seleccionado')}
              title={tr('Quitar bloque seleccionado')}
              className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {(selectedBlockText ? BLOCK_CHIPS : QUICK_CHIPS).map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={sending}
              onClick={() => submitMessage(chip)}
              className="cursor-pointer rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/15 hover:text-indigo-200 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={selectedBlockText ? tr('Pregunta sobre el bloque seleccionado...') : tr('Escribe tu duda sobre este reto...')}
            disabled={sending}
            className="w-full rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label={tr('Enviar pregunta')}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-indigo-500 text-slate-950 shadow-md transition-all hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </aside>
  );
}
