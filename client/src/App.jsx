import { useEffect } from 'react';
import { Loader2, Terminal } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useHashRoute } from './hooks/useHashRoute';
import AdminArea from './pages/admin/AdminArea';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentArea from './pages/student/StudentArea';
import TeacherArea from './pages/teacher/TeacherArea';

const HOME_BY_ROLE = {
  student: '/alumno',
  teacher: '/profesor',
  admin: '/admin',
};

const AREAS_BY_ROLE = {
  student: ['alumno'],
  teacher: ['profesor'],
  admin: ['admin', 'profesor'],
};

export default function App() {
  const { role, isAuthenticated, isLoading } = useAuth();
  const { route, segments, navigate } = useHashRoute();

  const area = segments[0];
  const areaAllowed = Boolean(role && AREAS_BY_ROLE[role]?.includes(area));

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
    if (area === 'login') return <LoginPage />;
    if (area === 'registro') return <RegisterPage />;
    return <LandingPage />;
  }

  if (!areaAllowed) return null;
  if (area === 'alumno') return <StudentArea segments={segments} navigate={navigate} />;
  if (area === 'profesor') return <TeacherArea segments={segments} navigate={navigate} />;
  return <AdminArea segments={segments} navigate={navigate} />;
}
