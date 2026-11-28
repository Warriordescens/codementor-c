import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Loader2, MessagesSquare, Pencil, Search, Send, Trash2, X } from 'lucide-react';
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
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingMessageId, setSavingMessageId] = useState(null);
  const [deletingMessageId, setDeletingMessageId] = useState(null);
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

  useEffect(
    () =>
      subscribe('dm:updated', (msg) => {
        if (!msg) return;
        const otherId = Number(msg.senderId) === Number(user?.id) ? Number(msg.recipientId) : Number(msg.senderId);
        if (Number(selectedId) === otherId) {
          setThread((prev) =>
            prev
              ? { ...prev, messages: prev.messages.map((message) => (message.id === msg.id ? msg : message)) }
              : prev
          );
        }
        loadContacts();
      }),
    [subscribe, selectedId, user?.id, loadContacts]
  );

  useEffect(
    () =>
      subscribe('dm:deleted', (msg) => {
        if (!msg) return;
        const otherId = Number(msg.senderId) === Number(user?.id) ? Number(msg.recipientId) : Number(msg.senderId);
        if (Number(selectedId) === otherId) {
          setThread((prev) =>
            prev
              ? { ...prev, messages: prev.messages.filter((message) => message.id !== Number(msg.id)) }
              : prev
          );
        }
        setEditingMessageId((current) => (current === Number(msg.id) ? null : current));
        loadContacts();
      }),
    [subscribe, selectedId, user?.id, loadContacts]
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

  const onSaveEdit = async (e, messageId) => {
    e.preventDefault();
    const body = editDraft.trim();
    if (!body || savingMessageId) return;
    setSavingMessageId(messageId);
    setError(null);
    try {
      const { message } = await api.editMessage(messageId, { body });
      setThread((prev) =>
        prev
          ? { ...prev, messages: prev.messages.map((item) => (item.id === message.id ? message : item)) }
          : prev
      );
      setEditingMessageId(null);
      setEditDraft('');
      loadContacts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingMessageId(null);
    }
  };

  const onDeleteMessage = async (messageId) => {
    if (deletingMessageId || !window.confirm(tr('¿Eliminar este mensaje?'))) return;
    setDeletingMessageId(messageId);
    setError(null);
    try {
      await api.deleteMessage(messageId);
      setThread((prev) =>
        prev ? { ...prev, messages: prev.messages.filter((message) => message.id !== messageId) } : prev
      );
      setEditingMessageId((current) => (current === messageId ? null : current));
      setEditDraft('');
      loadContacts();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingMessageId(null);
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
            <a href={`#/perfil/${thread.contact.id}`} className="flex min-w-0 flex-1 items-center gap-3 group">
              <UserAvatar
                name={thread.contact.name}
                username={thread.contact.username}
                avatarUrl={thread.contact.avatarUrl}
                avatarColor={thread.contact.avatarColor}
                size="md"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white group-hover:text-indigo-200">{thread.contact.name}</div>
                <div className="text-[11px] text-slate-400">{ROLE_META[thread.contact.role]?.shortLabel} · {tr('Ver perfil')}</div>
              </div>
            </a>
          </div>

          <div className="max-h-[55vh] flex-1 space-y-2 overflow-y-auto px-4 py-4">
            {thread.messages.length === 0 && (
              <p className="py-10 text-center text-xs text-slate-500">
                {tr('Aún no hay mensajes. ¡Escribe el primero!')}
              </p>
            )}
            {thread.messages.map((m) => {
              const mine = Number(m.senderId) === Number(user?.id);
              const isEditing = editingMessageId === m.id;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className="flex max-w-[85%] flex-col">
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        mine
                          ? 'rounded-br-md bg-indigo-500/90 text-white'
                          : 'rounded-bl-md border border-slate-700/80 bg-slate-800/80 text-slate-100'
                      }`}
                    >
                      {isEditing ? (
                        <form onSubmit={(e) => onSaveEdit(e, m.id)} className="min-w-[220px] space-y-2">
                          <textarea
                            autoFocus
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            maxLength={2000}
                            rows={3}
                            aria-label={tr('Editar mensaje')}
                            className="w-full resize-y rounded-lg border border-indigo-200/30 bg-slate-950/30 px-2.5 py-2 text-sm text-white outline-none focus:border-indigo-200/70"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(null);
                                setEditDraft('');
                              }}
                              disabled={savingMessageId === m.id}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs text-indigo-100 hover:bg-white/10 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" /> {tr('Cancelar')}
                            </button>
                            <button
                              type="submit"
                              disabled={!editDraft.trim() || savingMessageId === m.id}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-xs font-semibold text-white hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {savingMessageId === m.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              {tr('Guardar')}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      )}
                      <p className={`mt-1 text-right text-[10px] ${mine ? 'text-indigo-100/80' : 'text-slate-500'}`}>
                        {formatClockTime(m.createdAt)}
                      </p>
                    </div>
                    {mine && !isEditing && (
                      <div className="mt-1 flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId(m.id);
                            setEditDraft(m.body);
                            setError(null);
                          }}
                          disabled={Boolean(deletingMessageId)}
                          aria-label={tr('Editar mensaje')}
                          title={tr('Editar mensaje')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
                        >
                          <Pencil className="h-3 w-3" /> {tr('Editar')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(m.id)}
                          disabled={Boolean(deletingMessageId) || savingMessageId === m.id}
                          aria-label={tr('Eliminar mensaje')}
                          title={tr('Eliminar mensaje')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                        >
                          {deletingMessageId === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                          {tr('Eliminar')}
                        </button>
                      </div>
                    )}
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
