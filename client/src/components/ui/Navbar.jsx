import { LogOut, Radio, Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { getInitials, ROLE_META } from '../../utils/formatters';
import Button from './Button';
import { t as tr } from '../../i18n';

/**
 * Barra superior del aula. `tabs` = [{ id, label, href, icon, badge? }].
 */
export default function Navbar({ tabs = [], activeTab }) {
  const { user, role, logout } = useAuth();
  const { connected } = useSocket();
  const roleInfo = ROLE_META[role] || ROLE_META.student;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:px-5">
        <a href="#/" className="flex shrink-0 items-center font-mono text-sm text-slate-200 sm:text-base">
          <span className="text-indigo-400">~/</span>
          <span className="font-semibold">codementor</span>
          <span className="text-indigo-400">.c</span>
        </a>

        <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            title={connected ? tr('Conectado en tiempo real') : 'Reconectando...'}
            className={`hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-medium md:flex ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Radio className={`h-3 w-3 shrink-0 ${connected ? 'animate-pulse' : ''}`} />
            <span>{connected ? tr('En vivo') : 'Offline'}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2 py-1.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ring-1 ring-white/10 avatar-soft"
              style={{ backgroundColor: user?.avatarColor || '#6366f1' }}
            >
              {getInitials(user?.name || user?.username)}
            </div>
            <div className="hidden text-left leading-tight lg:block">
              <div className="max-w-[160px] truncate text-xs font-semibold text-slate-100">
                {user?.name || user?.username}
              </div>
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-slate-400">
                <span>{roleInfo.shortLabel}</span>
                {user?.classGroup && role !== 'admin' && (
                  <>
                    <span>·</span>
                    <span>{user.classGroup}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <a
            href="#/configuracion"
            title={tr('Configuración')}
            className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </a>

          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            title={tr('Cerrar sesión')}
            className="shrink-0 whitespace-nowrap px-2 text-slate-400 hover:text-rose-300 lg:px-3"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="hidden lg:inline">{tr('Salir')}</span>
          </Button>
        </div>
      </div>

      {tabs.length > 0 && (
        <nav className="mx-auto max-w-[1600px] overflow-x-auto px-3 sm:px-5">
          <div className="flex min-w-max items-center gap-1 pb-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <a
                  key={tab.id}
                  href={tab.href}
                  title={tab.label}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-indigo-500/20 text-indigo-100 ring-1 ring-indigo-500/40'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className={active || !Icon ? '' : 'hidden sm:inline'}>{tab.label}</span>
                  {tab.badge ? (
                    <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold leading-4 text-white">
                      {tab.badge}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
