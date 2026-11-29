import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, BookOpen, Loader2, MessagesSquare, Plus, School, Users } from 'lucide-react';
import { api } from '../../api/client';
import { useClassroom } from '../../context/ClassroomContext';
import { useSocket } from '../../context/SocketContext';
import { useUnreadMessages } from '../../hooks/useUnreadMessages';
import Button from '../../components/ui/Button';
import Navbar from '../../components/ui/Navbar';
import MessagesPage from '../shared/MessagesPage';
import ActivitiesPage from './ActivitiesPage';
import ActivityWorkspace from './ActivityWorkspace';
import ClassmatesPage from './ClassmatesPage';
import GradesPage from './GradesPage';
import { t as tr } from '../../i18n';

function JoinFirstClassroom({ onJoined }) {
  const { joinByCode } = useClassroom();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      await joinByCode(clean);
      setCode('');
      onJoined?.();
    } catch (err) {
      setError(err.data?.details?.[0]?.message || err.message || tr('No se pudo unir a la clase.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="glass-panel rounded-2xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
          <School className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-white">
          {tr('Únete a tu primera clase')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          {tr('Todavía no perteneces a ninguna clase. Pide a tu profesor el código de invitación e introdúcelo aquí para empezar.')}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3 text-left">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-300">
              {tr('Código de clase')}
            </span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="DAW2026"
              maxLength={12}
              autoFocus
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.25em] text-white uppercase outline-none placeholder:tracking-normal placeholder:text-slate-600 focus:border-indigo-400/70"
            />
          </label>
          {error && <p className="text-center text-xs text-rose-300">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={loading} disabled={code.trim().length < 4}>
            {!loading && <Plus className="h-4 w-4" />}
            {tr('Unirme a la clase')}
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function StudentArea({ segments, navigate }) {
  const { classrooms, activeClassroomId, loadingClassrooms } = useClassroom();
  const { subscribe } = useSocket();
  const unread = useUnreadMessages();
  const section = segments[1] || 'actividades';
  const prevClassroomIdRef = useRef(activeClassroomId);

  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [activitiesError, setActivitiesError] = useState(null);

  // `silent`: refresco en segundo plano (tras un envío o un evento en vivo). No muestra el spinner,
  // así ActivityWorkspace no se desmonta y no se pierden el toast, el inspector ni el zoom del diagrama.
  const loadActivities = useCallback(async ({ silent = false } = {}) => {
    if (!activeClassroomId) {
      setActivities([]);
      setActivitiesError(null);
      setLoadingActivities(false);
      return;
    }
    if (!silent) setLoadingActivities(true);
    try {
      const data = await api.getActivities();
      setActivities(data.activities || []);
      setActivitiesError(null);
    } catch (err) {
      setActivitiesError(err.message || tr('No se pudieron cargar las actividades.'));
    } finally {
      setLoadingActivities(false);
    }
  }, [activeClassroomId]);

  useEffect(() => {
    if (loadingClassrooms) return;
    loadActivities();
  }, [loadingClassrooms, loadActivities]);

  // Si cambia de clase mientras está dentro de una actividad concreta, vuelve al listado de la nueva clase
  useEffect(() => {
    const prev = prevClassroomIdRef.current;
    prevClassroomIdRef.current = activeClassroomId;
    if (prev && activeClassroomId && Number(prev) !== Number(activeClassroomId)) {
      if (section === 'actividades' && segments[2] && segments[2] !== 'modo') {
        navigate('/alumno/actividades');
      }
    }
  }, [activeClassroomId, section, segments, navigate]);

  // Secciones desconocidas vuelven a actividades
  useEffect(() => {
    if (!['actividades', 'notas', 'companeros', 'mensajes'].includes(section)) {
      navigate('/alumno/actividades');
    }
  }, [section, navigate]);

  // Nuevas tareas o notas publicadas por el profesor
  useEffect(() => {
    if (!activeClassroomId) return undefined;
    return subscribe('classroom:updated', () => loadActivities({ silent: true }));
  }, [subscribe, activeClassroomId, loadActivities]);

  const tabs = [
    { id: 'actividades', label: tr('Actividades'), href: '#/alumno/actividades', icon: BookOpen },
    { id: 'notas', label: tr('Notas'), href: '#/alumno/notas', icon: Award },
    { id: 'companeros', label: tr('Compañeros'), href: '#/alumno/companeros', icon: Users },
    { id: 'mensajes', label: tr('Mensajes'), href: '#/alumno/mensajes', icon: MessagesSquare, badge: unread || null },
  ];

  let content;
  if (loadingClassrooms) {
    content = (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        <span className="text-xs">{tr('Cargando tus clases...')}</span>
      </div>
    );
  } else if (classrooms.length === 0) {
    content = <JoinFirstClassroom onJoined={() => navigate('/alumno/actividades')} />;
  } else if (section === 'actividades') {
    const sub = segments[2];
    if (sub && sub !== 'modo') {
      const activity = activities.find((a) => String(a.assignmentId) === String(sub));
      content = loadingActivities ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : activity ? (
        <ActivityWorkspace
          key={`${activeClassroomId}-${activity.assignmentId}`}
          activity={activity}
          activities={activities}
          onActivityUpdated={() => loadActivities({ silent: true })}
        />
      ) : (
        <div className="glass-panel rounded-2xl px-6 py-14 text-center text-sm text-slate-400">
          {tr('Esta actividad no existe o no está publicada para ti.')}{' '}
          <a href="#/alumno/actividades" className="font-semibold text-indigo-300">
            {tr('Volver a actividades')}
          </a>
        </div>
      );
    } else {
      content = (
        <ActivitiesPage
          key={activeClassroomId}
          activities={activities}
          loading={loadingActivities}
          error={activitiesError}
          modeSlug={sub === 'modo' ? segments[3] : 'aprendizaje'}
          gameSlug={sub === 'modo' && segments[3] === 'juego' ? segments[4] : undefined}
          onPracticeCreated={async (assignmentId) => {
            await loadActivities();
            navigate(`/alumno/actividades/${assignmentId}`);
          }}
        />
      );
    }
  } else if (section === 'notas') {
    content = <GradesPage key={activeClassroomId} />;
  } else if (section === 'companeros') {
    content = <ClassmatesPage key={activeClassroomId} />;
  } else if (section === 'mensajes') {
    content = (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Mensajes')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">{tr('Habla con tu profesor.')}</p>
        </div>
        <MessagesPage
          key={activeClassroomId}
          selectedId={segments[2] ? Number(segments[2]) : null}
          onSelect={(id) => navigate(id ? `/alumno/mensajes/${id}` : '/alumno/mensajes')}
          emptyHint={tr('Elige un profesor para escribirle.')}
        />
      </div>
    );
  } else {
    content = null;
  }

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={section} showClassroomSwitcher />
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">{content}</main>
    </div>
  );
}
