import { useEffect } from 'react';
import { Award, ClipboardList, FolderOpen, MessagesSquare, Radio, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUnreadMessages } from '../../hooks/useUnreadMessages';
import Navbar from '../../components/ui/Navbar';
import MessagesPage from '../shared/MessagesPage';
import TeacherDashboard from '../TeacherDashboard';
import StudentsPage from './StudentsPage';
import TasksPage from './TasksPage';
import TeacherGradesPage from './TeacherGradesPage';
import TopicsPage from './TopicsPage';

const SECTIONS = ['aula', 'alumnos', 'temas', 'tareas', 'notas', 'mensajes'];

export default function TeacherArea({ segments, navigate }) {
  const { role } = useAuth();
  const unread = useUnreadMessages();
  const section = segments[1] || 'aula';

  useEffect(() => {
    if (!SECTIONS.includes(section)) navigate('/profesor/aula');
  }, [section, navigate]);

  const tabs = [
    ...(role === 'admin' ? [{ id: 'admin', label: 'Administración', href: '#/admin/cuentas', icon: ShieldCheck }] : []),
    { id: 'aula', label: 'Aula en vivo', href: '#/profesor/aula', icon: Radio },
    { id: 'alumnos', label: 'Alumnos', href: '#/profesor/alumnos', icon: Users },
    { id: 'temas', label: 'Temas', href: '#/profesor/temas', icon: FolderOpen },
    { id: 'tareas', label: 'Tareas', href: '#/profesor/tareas', icon: ClipboardList },
    { id: 'notas', label: 'Notas', href: '#/profesor/notas', icon: Award },
    { id: 'mensajes', label: 'Mensajes', href: '#/profesor/mensajes', icon: MessagesSquare, badge: unread || null },
  ];

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={section} />
      {section === 'aula' ? (
        <TeacherDashboard />
      ) : (
        <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
          {section === 'alumnos' && <StudentsPage />}
          {section === 'temas' && <TopicsPage topicId={segments[2] ? Number(segments[2]) : null} navigate={navigate} />}
          {section === 'tareas' && <TasksPage />}
          {section === 'notas' && (
            <TeacherGradesPage assignmentId={segments[2] ? Number(segments[2]) : null} navigate={navigate} />
          )}
          {section === 'mensajes' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">Mensajes</h1>
                <p className="mt-0.5 text-xs text-slate-400">Conversaciones con tus alumnos.</p>
              </div>
              <MessagesPage
                selectedId={segments[2] ? Number(segments[2]) : null}
                onSelect={(id) => navigate(id ? `/profesor/mensajes/${id}` : '/profesor/mensajes')}
                emptyHint="Elige un alumno para escribirle."
              />
            </div>
          )}
        </main>
      )}
    </div>
  );
}
