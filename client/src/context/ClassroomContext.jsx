import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, setActiveClassroomIdProvider } from '../api/client';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

const ClassroomContext = createContext(null);

function storageKey(userId) {
  return `codementor_classroom_${userId}`;
}

function readStoredClassroomId(userId) {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredClassroomId(userId, classroomId) {
  if (!userId) return;
  try {
    if (classroomId) localStorage.setItem(storageKey(userId), String(classroomId));
    else localStorage.removeItem(storageKey(userId));
  } catch {
    // Almacenamiento no disponible (modo privado)
  }
}

function pickActiveId(list, candidates = []) {
  for (const candidate of candidates) {
    if (candidate !== null && candidate !== undefined && list.some((c) => Number(c.id) === Number(candidate))) {
      return Number(candidate);
    }
  }
  return list[0] ? Number(list[0].id) : null;
}

export function ClassroomProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { subscribe } = useSocket();

  const [classrooms, setClassrooms] = useState([]);
  const [activeClassroomId, setActiveClassroomIdState] = useState(null);
  const [loadedForUserId, setLoadedForUserId] = useState(null);

  const activeIdRef = useRef(null);
  const userIdRef = useRef(user?.id ?? null);
  userIdRef.current = user?.id ?? null;

  const commitActiveId = useCallback((nextId, explicitUserId) => {
    const normalized = nextId ? Number(nextId) : null;
    activeIdRef.current = normalized;
    setActiveClassroomIdProvider(() => activeIdRef.current);
    const uid = explicitUserId ?? userIdRef.current;
    if (uid) writeStoredClassroomId(uid, normalized);
    setActiveClassroomIdState(normalized);
    return normalized;
  }, []);

  // Registra el proveedor síncronamente antes de que se disparen los useEffect de los hijos
  useLayoutEffect(() => {
    setActiveClassroomIdProvider(() => activeIdRef.current);
    return () => setActiveClassroomIdProvider(null);
  }, []);

  const refreshClassrooms = useCallback(
    async (preferredId = null) => {
      const uid = userIdRef.current;
      if (!uid) return [];
      const data = await api.getMyClassrooms();
      if (userIdRef.current !== uid) return [];
      const list = data?.classrooms || [];
      const nextId = pickActiveId(list, [preferredId, activeIdRef.current, readStoredClassroomId(uid)]);
      commitActiveId(nextId, uid);
      setClassrooms(list);
      setLoadedForUserId(uid);
      return list;
    },
    [commitActiveId]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      activeIdRef.current = null;
      setClassrooms([]);
      setActiveClassroomIdState(null);
      setLoadedForUserId(null);
      return undefined;
    }

    let cancelled = false;
    const uid = user.id;
    const stored = readStoredClassroomId(uid);
    activeIdRef.current = stored;
    setActiveClassroomIdProvider(() => activeIdRef.current);

    api
      .getMyClassrooms()
      .then((data) => {
        if (cancelled) return;
        const list = data?.classrooms || [];
        const nextId = pickActiveId(list, [stored]);
        commitActiveId(nextId, uid);
        setClassrooms(list);
      })
      .catch(() => {
        if (cancelled) return;
        commitActiveId(null, uid);
        setClassrooms([]);
      })
      .finally(() => {
        if (!cancelled) setLoadedForUserId(uid);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, commitActiveId]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    let timer = null;
    const unsub = subscribe('classroom:updated', () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        refreshClassrooms().catch(() => {});
      }, 200);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, [isAuthenticated, user?.id, subscribe, refreshClassrooms]);

  const setActiveClassroomId = useCallback(
    (id) => {
      commitActiveId(id);
    },
    [commitActiveId]
  );

  const joinByCode = useCallback(
    async (code) => {
      const res = await api.joinClassroom(code);
      const joinedId = res?.classroom?.id ?? null;
      await refreshClassrooms(joinedId);
      return res;
    },
    [refreshClassrooms]
  );

  const leaveClassroom = useCallback(
    async (id) => {
      await api.leaveClassroom(id);
      if (Number(id) === Number(activeIdRef.current)) {
        activeIdRef.current = null;
      }
      await refreshClassrooms();
      return true;
    },
    [refreshClassrooms]
  );

  const loadingClassrooms = Boolean(isAuthenticated && user?.id && loadedForUserId !== user.id);

  const activeClassroom = useMemo(
    () => classrooms.find((c) => Number(c.id) === Number(activeClassroomId)) || null,
    [classrooms, activeClassroomId]
  );

  const value = useMemo(
    () => ({
      classrooms,
      activeClassroom,
      activeClassroomId,
      loadingClassrooms,
      setActiveClassroomId,
      refreshClassrooms,
      joinByCode,
      leaveClassroom,
    }),
    [
      classrooms,
      activeClassroom,
      activeClassroomId,
      loadingClassrooms,
      setActiveClassroomId,
      refreshClassrooms,
      joinByCode,
      leaveClassroom,
    ]
  );

  return <ClassroomContext.Provider value={value}>{children}</ClassroomContext.Provider>;
}

export function useClassroom() {
  const ctx = useContext(ClassroomContext);
  if (!ctx) {
    throw new Error('useClassroom debe usarse dentro de <ClassroomProvider>');
  }
  return ctx;
}
