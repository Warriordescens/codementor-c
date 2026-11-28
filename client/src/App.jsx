import { useEffect } from 'react';
import { GraduationCap, Loader2, ShieldCheck, Terminal, Users } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useHashRoute } from './hooks/useHashRoute';
import Navbar from './components/ui/Navbar';
import AdminPage from './pages/AdminPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentPage from './pages/StudentPage';
import TeacherDashboard from './pages/TeacherDashboard';

const HOME_BY_ROLE = {
  student: '/alumno',
  teacher: '/profesor',
  admin: '/admin',
};

export default function App() {
  const { role, isAuthenticated, isLoading } = useAuth();
  const { route, segments, navigate } = useHashRoute();

  const area = segments[0];
  const allowedAreas = role === 'admin' ? ['admin', 'profesor'] : role ? [HOME_BY_ROLE[role].slice(1)] : [];
  const areaAllowed = allowedAreas.includes(area);

  // Con sesión: las rutas públicas y las de otros roles llevan al inicio del rol
  useEffect(() => {
    if (isAuthenticated && role && !areaAllowed) navigate(HOME_BY_ROLE[role]);
  }, [isAuthenticated, role, areaAllowed, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  if (isLoading) {
    return (
      <div className="bg-ide-grid flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-xl shadow-indigo-500/30 animate-pulse-ring">
          <Terminal className="h-6 w-6 text-white" />
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          <span>Cargando CodeMentor C...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (segments[0] === 'login') return <LoginPage />;
    if (segments[0] === 'registro') return <RegisterPage />;
    return <LandingPage />;
  }

  if (!areaAllowed) return null;

  const tabs =
    role === 'admin'
      ? [
          { id: 'admin', label: 'Administración', href: '#/admin', icon: ShieldCheck },
          { id: 'profesor', label: 'Vista profesor', href: '#/profesor', icon: Users },
        ]
      : role === 'teacher'
        ? [{ id: 'profesor', label: 'Aula', href: '#/profesor', icon: Users }]
        : [{ id: 'alumno', label: 'Actividades', href: '#/alumno', icon: GraduationCap }];

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar tabs={tabs} activeTab={area} />
      {area === 'admin' && <AdminPage />}
      {area === 'profesor' && <TeacherDashboard />}
      {area === 'alumno' && <StudentPage />}
    </div>
  );
}
