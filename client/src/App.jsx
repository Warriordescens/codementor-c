import { lazy, Suspense, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useHashRoute } from './hooks/useHashRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import Navbar from './components/ui/Navbar';
import { t as tr } from './i18n';

// Cada área se descarga solo cuando se abre: un alumno no baja el código del panel del profesor
// ni del admin, y la portada/login cargan mucho más rápido.
const AdminArea = lazy(() => import('./pages/admin/AdminArea'));
const StudentArea = lazy(() => import('./pages/student/StudentArea'));
const TeacherArea = lazy(() => import('./pages/teacher/TeacherArea'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function FullScreenLoader() {
  return (
    <div className="bg-ide-grid flex min-h-screen flex-col items-center justify-center gap-4 px-4">
      <div className="font-mono text-lg text-slate-200">
        <span className="text-indigo-400">~/</span>codementor<span className="text-indigo-400">.c</span>
        <span className="caret" aria-hidden="true" />
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
        <span>{tr('Cargando CodeMentor C...')}</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <AppRoutes />
    </Suspense>
  );
}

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

function AppRoutes() {
  const { role, isAuthenticated, isLoading } = useAuth();
  const { route, segments, navigate } = useHashRoute();

  const area = segments[0];
  const areaAllowed =
    area === 'configuracion' ||
    area === 'perfil' ||
    Boolean(role && AREAS_BY_ROLE[role]?.includes(area));

  // Con sesión: las rutas públicas y las de otros roles llevan al inicio del rol
  useEffect(() => {
    if (isAuthenticated && role && !areaAllowed) navigate(HOME_BY_ROLE[role]);
  }, [isAuthenticated, role, areaAllowed, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  if (isLoading) return <FullScreenLoader />;

  if (area === 'configuracion') {
    if (!isAuthenticated) return <SettingsPage />;
    return (
      <div className="bg-ide-grid min-h-screen pb-10">
        <Navbar tabs={[]} />
        <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
          <SettingsPage
            embedded
            backHref={`#${role === 'teacher' ? '/profesor/aula' : role === 'student' ? '/alumno/actividades' : HOME_BY_ROLE[role] || '/'}`}
            backLabel={role === 'teacher' ? tr('Volver al aula en directo') : tr('Volver')}
          />
        </main>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (area === 'login' || area === 'perfil') return <LoginPage />;
    if (area === 'registro') return <RegisterPage />;
    return <LandingPage />;
  }

  if (area === 'perfil') {
    const targetId = segments[1] && /^\d+$/.test(segments[1]) ? Number(segments[1]) : null;
    return (
      <div className="bg-ide-grid min-h-screen pb-10">
        <Navbar tabs={[]} />
        <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
          <ProfilePage homeHref={`#${HOME_BY_ROLE[role] || '/'}`} profileUserId={targetId} />
        </main>
      </div>
    );
  }

  if (!areaAllowed) return null;
  if (area === 'alumno') return <StudentArea segments={segments} navigate={navigate} />;
  if (area === 'profesor') return <TeacherArea segments={segments} navigate={navigate} />;
  return <AdminArea segments={segments} navigate={navigate} />;
}
