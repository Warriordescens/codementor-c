import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { t as tr } from '../i18n';

const SocketContext = createContext(null);

const EVENTS = [
  'submission:new',
  'analytics:updated',
  'chat:new',
  'pedagogy:updated',
  'dm:new',
  'dm:updated',
  'dm:deleted',
  'classroom:updated',
];

export function SocketProvider({ children }) {
  const { isAuthenticated, user, getAccessToken, setGlobalPedagogyMode, updateUserPedagogy } =
    useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);

  const listenersRef = useRef(new Map());

  const subscribe = useCallback((eventName, handler) => {
    if (!listenersRef.current.has(eventName)) {
      listenersRef.current.set(eventName, new Set());
    }
    listenersRef.current.get(eventName).add(handler);
    return () => {
      listenersRef.current.get(eventName)?.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    let active = true;
    let instance = null;

    async function connect() {
      const token = await getAccessToken();
      if (!active || !token) return;

      instance = io('/', {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      });

      instance.on('connect', () => {
        if (active) setConnected(true);
      });

      instance.on('disconnect', () => {
        if (active) setConnected(false);
      });

      instance.on('connect_error', () => {
        if (active) setConnected(false);
      });

      EVENTS.forEach((evt) => {
        instance.on(evt, (payload) => {
          if (!active) return;
          setLastEvent({ event: evt, payload, receivedAt: Date.now() });

          if (evt === 'pedagogy:updated' && payload) {
            if (payload.globalPedagogyMode) {
              setGlobalPedagogyMode(payload.globalPedagogyMode);
            }
            if (payload.target === 'global' || payload.scope === 'global') {
              if (payload.pedagogyMode) setGlobalPedagogyMode(payload.pedagogyMode);
            } else if (
              (payload.target && String(payload.target) === String(user.id)) ||
              (payload.userId && String(payload.userId) === String(user.id))
            ) {
              const nextOverride =
                'overridePedagogyMode' in payload
                  ? payload.overridePedagogyMode
                  : payload.pedagogyMode;
              if (nextOverride !== undefined) {
                updateUserPedagogy(nextOverride, payload.globalPedagogyMode);
              }
            }
          }

          const handlers = listenersRef.current.get(evt);
          if (handlers) {
            handlers.forEach((fn) => {
              try {
                fn(payload);
              } catch (e) {
                console.error(tr('Error en listener {0}:', [evt]), e);
              }
            });
          }
        });
      });

      if (active) setSocket(instance);
    }

    connect();

    return () => {
      active = false;
      if (instance) {
        instance.removeAllListeners();
        instance.disconnect();
      }
      setSocket(null);
      setConnected(false);
    };
  }, [isAuthenticated, user?.id, getAccessToken, setGlobalPedagogyMode, updateUserPedagogy]);

  const value = useMemo(
    () => ({
      socket,
      connected,
      lastEvent,
      subscribe,
    }),
    [socket, connected, lastEvent, subscribe]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket debe usarse dentro de <SocketProvider>');
  }
  return ctx;
}
