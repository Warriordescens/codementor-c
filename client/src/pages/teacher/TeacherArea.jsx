import { useEffect, useRef } from 'react';
import {
  Award,
  ClipboardList,
  FolderOpen,
  Loader2,
  MessagesSquare,
  Plus,
  Radio,
  School,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClassroom } from '../../context/ClassroomContext';
import { useUnreadMessages } from '../../hooks/useUnreadMessages';
import Button from '../../components/ui/Button';
import Navbar from '../../components/ui/Navbar';
import MessagesPage from '../shared/MessagesPage';
import TeacherDashboard from '../TeacherDashboard';
import ClassroomsPage from './ClassroomsPage';
import StudentsPage from './StudentsPage';
import TasksPage from './TasksPage';
import TeacherGradesPage from './TeacherGradesPage';
import TopicsPage from './TopicsPage';
import { t as tr } from '../../i18n';

const SECTIONS = ['aula', 'clases', 'alumnos', 'temas', 'tareas', 'notas', 'mensajes'];

function NoClassroomPrompt({ navigate }) {
  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="glass-panel rounded-2xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
          <School className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-white">
          {tr('Crea tu primera clase')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          {tr(
            'Aún no tienes ninguna clase activa. Crea una en "Mis clases" para obtener un código de invitación, añadir alumnos y publicar tareas.'
          )}
        </p>
        <div className="mt-6 flex justify-center">
          <Button size="md" onClick={() => navigate('/profesor/clases')}>
            <Plus className="h-4 w-4" />
            {tr('Ir a Mis clases')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function TeacherArea({ segments, navigate }) {
  const { role } = useAuth();
  const { classrooms, activeClassroomId, loadingClassrooms } = useClassroom();
  const unread = useUnreadMessages();
  const section = segments[1] || 'aula';
  const prevClassroomIdRef = useRef(activeClassroomId);

  useEffect(() => {
    if (!SECTIONS.includes(section)) navigate('/profesor/aula');
  }, [section, navigate]);

  // Al cambiar de clase activa, salir de vistas de detalle específicas de la clase anterior
  useEffect(() => {
    const prev = prevClassroomIdRef.current;
    prevClassroomIdRef.current = activeClassroomId;
    if (prev && activeClassroomId && Number(prev) !== Number(activeClassroomId)) {
      if (section === 'temas' && segments[2]) navigate('/profesor/temas');
      if (section === 'notas' && segments[2]) navigate('/profesor/notas');
    }
  }, [activeClassroomId, section, segments, navigate]);

  const tabs = [
    ...(role === 'admin'
      ? [{ id: 'admin', label: tr('Administración'), href: '#/admin/cuentas', icon: ShieldCheck }]
      : []),
    { id: 'aula', label: tr('Aula en vivo'), href: '#/profesor/aula', icon: Radio },
    { id: 'clases', label: tr('Mis clases'), href: '#/profesor/clases', icon: School },
    { id: 'alumnos', label: tr('Alumnos'), href: '#/profesor/alumnos', icon: Users },
    { id: 'temas', label: tr('Temas'), href: '#/profesor/temas', icon: FolderOpen },
    { id: 'tareas', label: tr('Tareas'), href: '#/profesor/tareas', icon: ClipboardList },
    { id: 'notas', label: tr('Notas'), href: '#/profesor/notas', icon: Award },
    {
      id: 'mensajes',
      label: tr('Mensajes'),
      href: '#/profesor/mensajes',
      icon: MessagesSquare,
      badge: unread || null,
    },
  ];

  const needsActiveClassroom = section !== 'clases';

  let body;
  if (section === 'clases') {
    body = (
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        <ClassroomsPage navigate={navigate} />
      </main>
    );
  } else if (loadingClassrooms) {
    body = (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        <span className="text-xs">{tr('Cargando tus clases...')}</span>
      </div>
    );
  } else if (needsActiveClassroom && classrooms.length === 0) {
    body = (
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        <NoClassroomPrompt navigate={navigate} />
      </main>
    );
  } else if (section === 'aula') {
    body = <TeacherDashboard key={activeClassroomId} />;
  } else {
    body = (
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {section === 'alumnos' && <StudentsPage key={activeClassroomId} />}
        {section === 'temas' && (
          <TopicsPage
            key={activeClassroomId}
            topicId={segments[2] ? Number(segments[2]) : null}
            navigate={navigate}
          />
        )}
        {section === 'tareas' && <TasksPage key={activeClassroomId} />}
        {section === 'notas' && (
          <TeacherGradesPage
            key={activeClassroomId}
            assignmentId={segments[2] ? Number(segments[2]) : null}
            navigate={navigate}
          />
        )}
        {section === 'mensajes' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {tr('Mensajes')}
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">{tr('Conversaciones con tus alumnos.')}</p>
            </div>
            <MessagesPage
              key={activeClassroomId}
              selectedId={segments[2] ? Number(segments[2]) : null}
              onSelect={(id) => navigate(id ? `/profesor/mensajes/${id}` : '/profesor/mensajes')}
              emptyHint={tr('Elige un alumno para escribirle.')}
            />
          </div>
        )}
      </main>
    );
  }

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={section} showClassroomSwitcher />
      {body}
    </div>
  );
}
