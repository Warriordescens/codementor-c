import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  DoorOpen,
  LogOut,
  Plus,
  Radio,
  School,
  Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClassroom } from '../../context/ClassroomContext';
import { useSocket } from '../../context/SocketContext';
import { ROLE_META } from '../../utils/formatters';
import Button from './Button';
import Modal from './Modal';
import UserAvatar from './UserAvatar';
import { t as tr } from '../../i18n';

/**
 * Barra superior del aula. `tabs` = [{ id, label, href, icon, badge? }].
 */
export default function Navbar({ tabs = [], activeTab, showClassroomSwitcher }) {
  const { user, role, logout } = useAuth();
  const {
    classrooms,
    activeClassroom,
    activeClassroomId,
    loadingClassrooms,
    setActiveClassroomId,
    joinByCode,
    leaveClassroom,
  } = useClassroom();
  const { connected } = useSocket();

  const [menuOpen, setMenuOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState(null);
  const menuRef = useRef(null);

  const roleInfo = ROLE_META[role] || ROLE_META.student;
  const inTeacherHash = typeof window !== 'undefined' && window.location.hash.startsWith('#/profesor');
  const canShowSwitcher =
    showClassroomSwitcher ?? (role === 'student' || role === 'teacher' || (role === 'admin' && inTeacherHash));

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onMouseDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleJoin = async (e) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setJoining(true);
    setJoinError(null);
    try {
      await joinByCode(clean);
      setJoinCode('');
      setJoinOpen(false);
    } catch (err) {
      setJoinError(err.data?.details?.[0]?.message || err.message || tr('No se pudo unir a la clase.'));
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!leaveTarget) return;
    setLeaving(true);
    setLeaveError(null);
    try {
      await leaveClassroom(leaveTarget.id);
      setLeaveTarget(null);
    } catch (err) {
      setLeaveError(err.message || tr('No se pudo salir de la clase.'));
    } finally {
      setLeaving(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:px-5">
          <a href="#/" className="flex shrink-0 items-center font-mono text-sm text-slate-200 sm:text-base">
            <span className="text-indigo-400">~/</span>
            <span className="font-semibold">codementor</span>
            <span className="text-indigo-400">.c</span>
          </a>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            {canShowSwitcher && (
              <div ref={menuRef} className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  title={tr('Cambiar de clase')}
                  className="flex max-w-[160px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/45 hover:text-white sm:max-w-[220px]"
                >
                  <School className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  <span className="truncate">
                    {loadingClassrooms
                      ? tr('Cargando...')
                      : activeClassroom
                        ? activeClassroom.name
                        : tr('Sin clase')}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition ${menuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {role === 'student' && (
                  <button
                    type="button"
                    onClick={() => {
                      setJoinError(null);
                      setJoinOpen(true);
                    }}
                    title={tr('Unirse a una clase con código')}
                    className="hidden cursor-pointer items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20 md:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{tr('Unirse con código')}</span>
                  </button>
                )}

                {menuOpen && (
                  <div className="glass-panel absolute top-full right-0 z-50 mt-1.5 w-72 overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950/95 p-1.5 shadow-2xl">
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                        {role === 'admin' ? tr('Clases activas') : tr('Mis clases')}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">{classrooms.length}</span>
                    </div>

                    {classrooms.length === 0 ? (
                      <p className="px-2.5 py-3 text-xs text-slate-500">
                        {role === 'student'
                          ? tr('Todavía no perteneces a ninguna clase.')
                          : tr('Todavía no tienes ninguna clase.')}
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-0.5 overflow-y-auto">
                        {classrooms.map((c) => {
                          const isActive = Number(c.id) === Number(activeClassroomId);
                          return (
                            <div
                              key={c.id}
                              className={`flex items-center gap-1 rounded-xl transition ${
                                isActive
                                  ? 'bg-indigo-500/15 ring-1 ring-indigo-500/35'
                                  : 'hover:bg-slate-800/70'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveClassroomId(c.id);
                                  setMenuOpen(false);
                                }}
                                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left"
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-slate-100">
                                    {c.name}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                    <span>{tr('{0} alumnos', [c.studentCount ?? 0])}</span>
                                    {c.joinCode && (
                                      <>
                                        <span>·</span>
                                        <span className="font-mono text-indigo-300/90">{c.joinCode}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-300" />}
                              </button>

                              {role === 'student' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMenuOpen(false);
                                    setLeaveError(null);
                                    setLeaveTarget(c);
                                  }}
                                  title={tr('Salir de esta clase')}
                                  className="mr-1 cursor-pointer rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                                >
                                  <DoorOpen className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-1.5 border-t border-slate-800/90 pt-1.5">
                      {role === 'student' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setJoinError(null);
                            setJoinOpen(true);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/15"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {tr('Unirse con código')}
                        </button>
                      ) : (
                        <a
                          href="#/profesor/clases"
                          onClick={() => setMenuOpen(false)}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/15"
                        >
                          <School className="h-3.5 w-3.5" />
                          {tr('Gestionar mis clases')}
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div
              title={connected ? tr('Conectado en tiempo real') : tr('Reconectando...')}
              className={`hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-medium xl:flex ${
                connected
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Radio className={`h-3 w-3 shrink-0 ${connected ? 'animate-pulse' : ''}`} />
              <span>{connected ? tr('En vivo') : 'Offline'}</span>
            </div>

            <a
              href="#/perfil"
              title={tr('Mi perfil')}
              className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2 py-1.5 transition hover:border-indigo-500/45 hover:bg-slate-800/70"
            >
              <UserAvatar
                name={user?.name}
                username={user?.username}
                avatarUrl={user?.avatarUrl}
                avatarColor={user?.avatarColor}
                size="md"
              />
              <div className="hidden text-left leading-tight lg:block">
                <div className="max-w-[150px] truncate text-xs font-semibold text-slate-100">
                  {user?.name || user?.username}
                </div>
                <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-slate-400">
                  <span>{roleInfo.shortLabel}</span>
                  {activeClassroom && role !== 'admin' && (
                    <>
                      <span>·</span>
                      <span className="max-w-[90px] truncate">{activeClassroom.name}</span>
                    </>
                  )}
                </div>
              </div>
            </a>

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

      {/* Modal: Unirse a una clase con código */}
      <Modal
        open={joinOpen}
        onClose={() => !joining && setJoinOpen(false)}
        maxWidth="max-w-md"
        title={tr('Unirse a una clase')}
        subtitle={tr('Introduce el código de invitación que te ha dado tu profesor.')}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setJoinOpen(false)} disabled={joining}>
              {tr('Cancelar')}
            </Button>
            <Button
              size="sm"
              onClick={handleJoin}
              loading={joining}
              disabled={joinCode.trim().length < 4}
            >
              {!joining && <Plus className="h-3.5 w-3.5" />}
              {tr('Unirme a la clase')}
            </Button>
          </>
        }
      >
        <form onSubmit={handleJoin} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-300">
              {tr('Código de invitación')}
            </span>
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="DAW2026"
              maxLength={12}
              autoFocus
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2.5 font-mono text-base tracking-[0.2em] text-white uppercase outline-none placeholder:tracking-normal placeholder:text-slate-600 focus:border-indigo-400/70"
            />
          </label>
          {joinError && <p className="text-xs text-rose-300">{joinError}</p>}
        </form>
      </Modal>

      {/* Modal: Confirmar salir de una clase */}
      <Modal
        open={Boolean(leaveTarget)}
        onClose={() => !leaving && setLeaveTarget(null)}
        maxWidth="max-w-md"
        title={tr('Salir de la clase')}
        subtitle={leaveTarget?.name}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setLeaveTarget(null)} disabled={leaving}>
              {tr('Cancelar')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleLeave} loading={leaving}>
              <DoorOpen className="h-3.5 w-3.5" />
              {tr('Salir de la clase')}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <p className="text-sm text-slate-300">
            {tr(
              'Dejarás de ver las actividades y tareas de "{0}". Podrás volver a unirte más adelante si tienes el código.',
              [leaveTarget?.name || '']
            )}
          </p>
          {leaveError && <p className="text-xs text-rose-300">{leaveError}</p>}
        </div>
      </Modal>
    </>
  );
}
