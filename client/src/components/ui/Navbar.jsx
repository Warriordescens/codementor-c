import {
  Code2,
  GraduationCap,
  LogOut,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { getInitials, ROLE_META } from '../../utils/formatters';
import Badge from './Badge';
import Button from './Button';

export default function Navbar({ activeView, onChangeView }) {
  const { user, role, isDemoMode, aiMode, logout } = useAuth();
  const { connected } = useSocket();
  const roleInfo = ROLE_META[role] || ROLE_META.student;

  const adminTabs = [
    { id: 'admin', label: 'Administración', icon: ShieldCheck },
    { id: 'teacher', label: 'Panel Profesor', icon: Users },
    { id: 'student', label: 'Vista Alumno', icon: GraduationCap },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b101d]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-lg shadow-indigo-500/25">
            <Terminal className="h-5 w-5 text-white" />
          </div>
          <div className="shrink-0">
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap text-sm font-bold tracking-tight text-white sm:text-base">
                CodeMentor <span className="text-indigo-400">C</span>
              </span>
              <Badge
                tone={isDemoMode ? 'amber' : 'emerald'}
                className="hidden 2xl:inline-flex"
              >
                {isDemoMode ? 'Modo Demo' : 'Auth0'}
              </Badge>
              <Badge
                tone={aiMode === 'openai' ? 'cyan' : 'violet'}
                className="hidden 2xl:inline-flex"
              >
                <Sparkles className="h-3 w-3" />
                {aiMode === 'openai' ? 'OpenAI' : 'IA Socrática Demo'}
              </Badge>
            </div>
            <p className="hidden whitespace-nowrap text-[11px] text-slate-400 2xl:block">
              Laboratorio interactivo de lógica en C con diagnóstico en tiempo real
            </p>
          </div>
        </div>

        {/* Center Navigation (Admin view switcher or active role pill) */}
        <nav className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-900/75 p-1">
          {role === 'admin' ? (
            adminTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeView(tab.id)}
                  className={`flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all lg:px-3 ${
                    active
                      ? 'bg-indigo-500/20 text-indigo-200 shadow-inner ring-1 ring-indigo-500/40'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })
          ) : (
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap px-3 py-1 text-xs font-medium text-slate-200">
              {role === 'teacher' ? (
                <>
                  <Users className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>Panel de Aula en Vivo</span>
                </>
              ) : (
                <>
                  <Code2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  <span>Espacio de Retos C</span>
                </>
              )}
            </div>
          )}
        </nav>

        {/* Right: WebSocket indicator + User info + Logout */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div
            title={connected ? 'WebSocket conectado en tiempo real' : 'Reconectando WebSocket...'}
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium lg:flex ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Radio className={`h-3 w-3 shrink-0 ${connected ? 'animate-pulse' : ''}`} />
            <span>{connected ? 'En vivo' : 'Offline'}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-1.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-slate-700 to-slate-800 text-xs font-bold text-indigo-200 ring-1 ring-slate-600/60">
              {getInitials(user?.name || user?.username)}
            </div>
            <div className="hidden text-left leading-tight xl:block">
              <div className="max-w-[140px] truncate text-xs font-semibold text-slate-100">
                {user?.name || user?.username}
              </div>
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-slate-400">
                <span>{roleInfo.shortLabel}</span>
                {user?.classGroup && (
                  <>
                    <span>·</span>
                    <span>{user.classGroup}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            title={isDemoMode ? 'Cambiar rol / Cerrar sesión demo' : 'Cerrar sesión'}
            className="shrink-0 whitespace-nowrap text-slate-400 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="hidden xl:inline">{isDemoMode ? 'Cambiar rol' : 'Salir'}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
