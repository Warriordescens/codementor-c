import { useEffect, useState } from 'react';
import { Loader2, Terminal } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import Navbar from './components/ui/Navbar';
import AdminPage from './pages/AdminPage';
import LandingLoginPage from './pages/LandingLoginPage';
import StudentPage from './pages/StudentPage';
import TeacherDashboard from './pages/TeacherDashboard';

export default function App() {
  const { user, role, isAuthenticated, isLoading } = useAuth();
  const [adminView, setAdminView] = useState('admin');

  const effectiveView = role === 'admin' ? adminView : role === 'teacher' ? 'teacher' : 'student';

  useEffect(() => {
    setAdminView('admin');
  }, [user?.id, role]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [isAuthenticated, user?.id, effectiveView]);

  if (isLoading) {
    return (
      <div className="bg-ide-grid flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-xl shadow-indigo-500/30 animate-pulse-ring">
          <Terminal className="h-6 w-6 text-white" />
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          <span>Iniciando sesión en CodeMentor C...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LandingLoginPage />;
  }

  return (
    <div className="bg-ide-grid min-h-screen pb-10">
      <Navbar activeView={effectiveView} onChangeView={setAdminView} />
      {effectiveView === 'admin' && <AdminPage />}
      {effectiveView === 'teacher' && <TeacherDashboard />}
      {effectiveView === 'student' && <StudentPage />}
    </div>
  );
}
