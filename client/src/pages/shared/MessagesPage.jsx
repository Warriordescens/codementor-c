import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Loader2, MessagesSquare, Search, Send } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatClockTime, formatRelativeTime, ROLE_META } from '../../utils/formatters';
import { t as tr } from '../../i18n';

/**
 * Mensajes directos: lista de contactos + conversación en tiempo real.
 * `selectedId` y `onSelect` vienen de la ruta (#/alumno/mensajes/:id).
 */
export default function MessagesPage({ selectedId, onSelect, emptyHint }) {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [thread, setThread] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const bottomRef = useRef(null);

  const loadContacts = useCallback(async () => {
    try {
      const data = await api.getContacts();
      setContacts(data.contacts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingContacts(false);
    }
  }, []);

  const loadThread = useCallback(async (id) => {
    if (!id) {
      setThread(null);
      return;
    }
    setLoadingThread(true);
    setError(null);
    try {
      const data = await api.getThread(id);
      setThread(data);
      setContacts((prev) => prev.map((c) => (c.id === Number(id) ? { ...c, unread: 0 } : c)));
      window.dispatchEvent(new Event('codementor:messages-read'));
    } catch (err) {
      setError(err.message);
      setThread(null);
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    loadThread(selectedId);
  }, [selectedId, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [thread?.messages?.length]);

  useEffect(
    () =>
      subscribe('dm:new', (msg) => {
        if (!msg) return;
        const otherId = Number(msg.senderId) === Number(user?.id) ? Number(msg.recipientId) : Number(msg.senderId);
        if (Number(selectedId) === otherId) {
          setThread((prev) =>
            prev && !prev.messages.some((m) => m.id === msg.id)
              ? { ...prev, messages: [...prev.messages, msg] }
              : prev
          );
          if (Number(msg.recipientId) === Number(user?.id)) loadThread(otherId);
        }
        loadContacts();
      }),
    [subscribe, selectedId, user?.id, loadContacts, loadThread]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.name} ${c.username}`.toLowerCase().includes(q));
  }, [contacts, query]);

  const onSend = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !selectedId || sending) return;
    setSending(true);
    try {
      const { message } = await api.sendMessage({ to: Number(selectedId), body });
      setDraft('');
      setThread((prev) =>
        prev && !prev.messages.some((m) => m.id === message.id)
          ? { ...prev, messages: [...prev.messages, message] }
          : prev
      );
      loadContacts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const contactList = (
    <div className={`glass-panel flex flex-col rounded-2xl ${selectedId ? 'hidden md:flex' : 'flex'}`}>
      <div className="border-b border-slate-800/80 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Buscar...')}
            className="w-full rounded-lg border border-slate-800 bg-slate-950/60 py-2 pr-3 pl-8 text-xs text-white outline-none placeholder:text-slate-500 focus:border-indigo-500/60"
          />
        </div>
      </div>
      <div className="max-h-[65vh] flex-1 overflow-y-auto p-2">
        {loadingContacts ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-slate-500">{tr('No hay contactos.')}</p>
        ) : (
          filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(c.id)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                Number(selectedId) === c.id ? 'bg-indigo-500/15 ring-1 ring-indigo-500/30' : 'hover:bg-slate-800/60'
              }`}
            >
              <UserAvatar
                name={c.name}
                username={c.username}
                avatarUrl={c.avatarUrl}
                avatarColor={c.avatarColor}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-100">{c.name}</span>
                  {c.lastMessage && (
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {formatRelativeTime(c.lastMessage.createdAt)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-slate-400">
                    {c.lastMessage
                      ? `${c.lastMessage.fromMe ? 'Tú: ' : ''}${c.lastMessage.body}`
                      : `${ROLE_META[c.role]?.shortLabel || c.role}${c.classGroup && c.role === 'student' ? ` · ${c.classGroup}` : ''}`}
                  </span>
                  {c.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold leading-4 text-white">
                      {c.unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  const conversation = (
    <div className={`glass-panel flex min-h-[60vh] flex-col rounded-2xl ${selectedId ? 'flex' : 'hidden md:flex'}`}>
      {!selectedId ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-slate-400">
          <MessagesSquare className="h-8 w-8 text-slate-600" />
          <p className="text-sm">{emptyHint || tr('Elige una conversación.')}</p>
        </div>
      ) : loadingThread && !thread ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : thread ? (
        <>
          <div className="flex items-center gap-3 border-b border-slate-800/80 px-4 py-3">
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white md:hidden"
              aria-label={tr('Volver')}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <UserAvatar
              name={thread.contact.name}
              username={thread.contact.username}
              avatarUrl={thread.contact.avatarUrl}
              avatarColor={thread.contact.avatarColor}
              size="md"
            />
            <div>
              <div className="text-sm font-semibold text-white">{thread.contact.name}</div>
              <div className="text-[11px] text-slate-400">{ROLE_META[thread.contact.role]?.shortLabel}</div>
            </div>
          </div>

          <div className="max-h-[55vh] flex-1 space-y-2 overflow-y-auto px-4 py-4">
            {thread.messages.length === 0 && (
              <p className="py-10 text-center text-xs text-slate-500">
                {tr('Aún no hay mensajes. ¡Escribe el primero!')}
              </p>
            )}
            {thread.messages.map((m) => {
              const mine = Number(m.senderId) === Number(user?.id);
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                      mine
                        ? 'rounded-br-md bg-indigo-500/90 text-white'
                        : 'rounded-bl-md border border-slate-700/80 bg-slate-800/80 text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-1 text-right text-[10px] ${mine ? 'text-indigo-100/80' : 'text-slate-500'}`}>
                      {formatClockTime(m.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={onSend} className="flex items-end gap-2 border-t border-slate-800/80 p-3">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) onSend(e);
              }}
              rows={1}
              maxLength={2000}
              placeholder={tr('Escribe un mensaje...')}
              className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400/70"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-indigo-500 text-slate-950 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={tr('Enviar')}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-3">
      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        {contactList}
        {conversation}
      </div>
    </div>
  );
}
