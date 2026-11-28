import { useCallback, useEffect, useState } from 'react';
import { Award, BookOpen, Loader2, MessagesSquare, Users } from 'lucide-react';
import { api } from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import { useUnreadMessages } from '../../hooks/useUnreadMessages';
import Navbar from '../../components/ui/Navbar';
import MessagesPage from '../shared/MessagesPage';
import ActivitiesPage from './ActivitiesPage';
import ActivityWorkspace from './ActivityWorkspace';
import ClassmatesPage from './ClassmatesPage';
import GradesPage from './GradesPage';

export default function StudentArea({ segments, navigate }) {
  const { subscribe } = useSocket();
  const unread = useUnreadMessages();
  const section = segments[1] || 'actividades';

  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [activitiesError, setActivitiesError] = useState(null);

  const loadActivities = useCallback(async () => {
    try {
      const data = await api.getActivities();
      setActivities(data.activities || []);
      setActivitiesError(null);
    } catch (err) {
      setActivitiesError(err.message || 'No se pudieron cargar las actividades.');
    } finally {
      setLoadingActivities(false);
    }
  }, []);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  // Secciones desconocidas vuelven a actividades
  useEffect(() => {
    if (!['actividades', 'notas', 'companeros', 'mensajes'].includes(section)) navigate('/alumno/actividades');
  }, [section, navigate]);

  // Nuevas tareas o notas publicadas por el profesor
  useEffect(() => subscribe('classroom:updated', () => loadActivities()), [subscribe, loadActivities]);

  const tabs = [
    { id: 'actividades', label: 'Actividades', href: '#/alumno/actividades', icon: BookOpen },
    { id: 'notas', label: 'Notas', href: '#/alumno/notas', icon: Award },
    { id: 'companeros', label: 'Compañeros', href: '#/alumno/companeros', icon: Users },
    { id: 'mensajes', label: 'Mensajes', href: '#/alumno/mensajes', icon: MessagesSquare, badge: unread || null },
  ];

  let content;
  if (section === 'actividades') {
    const sub = segments[2];
    if (sub && sub !== 'modo') {
      const activity = activities.find((a) => String(a.assignmentId) === String(sub));
      content = loadingActivities ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : activity ? (
        <ActivityWorkspace
          key={activity.assignmentId}
          activity={activity}
          activities={activities}
          onActivityUpdated={loadActivities}
        />
      ) : (
        <div className="glass-panel rounded-2xl px-6 py-14 text-center text-sm text-slate-400">
          Esta actividad no existe o no está publicada para ti.{' '}
          <a href="#/alumno/actividades" className="font-semibold text-indigo-300">
            Volver a actividades
          </a>
        </div>
      );
    } else {
      content = (
        <ActivitiesPage
          activities={activities}
          loading={loadingActivities}
          error={activitiesError}
          modeSlug={sub === 'modo' ? segments[3] : 'aprendizaje'}
          onPracticeCreated={async (assignmentId) => {
            await loadActivities();
            navigate(`/alumno/actividades/${assignmentId}`);
          }}
        />
      );
    }
  } else if (section === 'notas') {
    content = <GradesPage />;
  } else if (section === 'companeros') {
    content = <ClassmatesPage />;
  } else if (section === 'mensajes') {
    content = (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">Mensajes</h1>
          <p className="mt-0.5 text-xs text-slate-400">Habla con tu profesor.</p>
        </div>
        <MessagesPage
          selectedId={segments[2] ? Number(segments[2]) : null}
          onSelect={(id) => navigate(id ? `/alumno/mensajes/${id}` : '/alumno/mensajes')}
          emptyHint="Elige un profesor para escribirle."
        />
      </div>
    );
  } else {
    content = null;
  }

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={section} />
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">{content}</main>
    </div>
  );
}
