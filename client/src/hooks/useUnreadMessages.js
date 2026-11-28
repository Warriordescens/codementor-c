import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

/** Número de mensajes directos sin leer, actualizado en tiempo real. */
export function useUnreadMessages() {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const data = await api.getUnreadCount();
      setUnread(Number(data?.unread || 0));
    } catch {
      // No bloquea la interfaz
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(
    () => {
      const unsubscribeNew = subscribe('dm:new', (msg) => {
        if (msg && Number(msg.recipientId) === Number(user?.id)) refresh();
      });
      const unsubscribeDeleted = subscribe('dm:deleted', (msg) => {
        if (msg && Number(msg.recipientId) === Number(user?.id)) refresh();
      });
      return () => {
        unsubscribeNew();
        unsubscribeDeleted();
      };
    },
    [subscribe, refresh, user?.id]
  );

  useEffect(() => {
    const onRead = () => refresh();
    window.addEventListener('codementor:messages-read', onRead);
    return () => window.removeEventListener('codementor:messages-read', onRead);
  }, [refresh]);

  return unread;
}
