import { useCallback, useEffect, useMemo, useState } from 'react';
import hljs from 'highlight.js/lib/core';
import cLang from 'highlight.js/lib/languages/c';
import {
  Activity,
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Code2,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import {
  formatRelativeTime,
  getBehaviorMeta,
  getErrorTagMeta,
  getPedagogyMeta,
} from '../utils/formatters';
import ChatTracker from '../components/dashboard/ChatTracker';
import ErrorRadar from '../components/dashboard/ErrorRadar';
import PedagogyControl from '../components/dashboard/PedagogyControl';
import StudentList from '../components/dashboard/StudentList';
import TomorrowPlanModal from '../components/dashboard/TomorrowPlanModal';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import UserAvatar from '../components/ui/UserAvatar';
import { t as tr } from '../i18n';

hljs.registerLanguage('c', cLang);

const JURY_TOUR_CARDS = [
  {
    step: '01',
    title: tr('Telemetría Cognitiva (🟢/🟡/🔴)'),
    description: tr('Distingue reflexión real vs prueba y error a voleo sin vigilar pantallas.'),
    accent: 'border-emerald-500/30 bg-emerald-500/[0.06]',
    badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  },
  {
    step: '02',
    title: tr('Radar de Errores de Clase'),
    description: tr('Agrupa automáticamente qué conceptos de C fallan en toda el aula (= vs ==, off-by-one, memoria sin inicializar, punteros *).'),
    accent: 'border-amber-500/30 bg-amber-500/[0.06]',
    badge: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  },
  {
    step: '03',
    title: tr('Pedagogía Adaptativa en Vivo'),
    description: tr('Cambia al instante cómo razona la IA (Socrático, Analogías, Memoria C) para toda la clase o un alumno concreto.'),
    accent: 'border-indigo-500/30 bg-indigo-500/[0.06]',
    badge: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30',
  },
  {
    step: '04',
    title: tr('Pistas Socráticas Directas'),
    description: tr('Inspecciona el código C de cualquier alumno y envíale una pista dorada en tiempo real por WebSocket.'),
    accent: 'border-cyan-500/30 bg-cyan-500/[0.06]',
    badge: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
  },
];

export default function TeacherDashboard() {
  const { connected, subscribe } = useSocket();

  const [overview, setOverview] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [studentDetail, setStudentDetail] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingPedagogy, setSavingPedagogy] = useState(false);
  const [sendingHint, setSendingHint] = useState(false);
  const [showJuryTour, setShowJuryTour] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [classPlanData, setClassPlanData] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState(null);
  const [creatingDrill, setCreatingDrill] = useState(false);
  const [drillResult, setDrillResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [liveTicker, setLiveTicker] = useState(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, chRes] = await Promise.all([
        api.getDashboardOverview(),
        api.getChallenges().catch(() => ({ challenges: [] })),
      ]);
      setOverview(ov);
      if (chRes?.challenges?.length) setChallenges(chRes.challenges);
    } catch (err) {
      setErrorMsg(err.message || tr('No se pudo cargar el panel del profesor.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadStudentDetail = useCallback(async (userId, silent = false) => {
    if (!userId) {
      setStudentDetail(null);
      return;
    }
    if (!silent) setLoadingDetail(true);
    try {
      const data = await api.getDashboardStudent(userId);
      setStudentDetail(data);
    } catch {
      // Keep previous view if transient
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (selectedStudentId) {
      loadStudentDetail(selectedStudentId);
    } else {
      setStudentDetail(null);
    }
  }, [selectedStudentId, loadStudentDetail]);

  const pulseTicker = useCallback((text) => {
    setLiveTicker({ text, time: Date.now() });
  }, []);

  // Live Socket.IO updates (250ms debounce to coalesce simultaneous events)
  useEffect(() => {
    let refreshTimer = null;

    const refreshAll = (label) => {
      if (label) pulseTicker(label);
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        loadOverview(true);
        if (selectedStudentId) loadStudentDetail(selectedStudentId, true);
      }, 250);
    };

    const unsubs = [
      subscribe('submission:new', (payload) => {
        const who = payload?.userName || payload?.studentName || tr('Un alumno');
        const passed = payload?.passed ?? payload?.evaluation?.passed;
        refreshAll(
          tr('{0} envió una solución ({1})', [who, passed ? tr('✅ Superado') : tr('⚠️ Con errores')])
        );
      }),
      subscribe('analytics:updated', (payload) => {
        const beh = payload?.behaviorStatus ? getBehaviorMeta(payload.behaviorStatus).shortLabel : '';
        refreshAll(
          payload?.userName
            ? tr('Telemetría actualizada: {0} {1}', [payload.userName, beh])
            : tr('Telemetría del aula actualizada en tiempo real')
        );
      }),
      subscribe('chat:new', (msg) => {
        if (msg?.sender === 'student') {
          refreshAll(tr('{0} preguntó al Mentor IA', [msg.userName || tr('Un alumno')]));
        } else if (msg?.sender === 'teacher') {
          refreshAll(tr('Pista directa enviada a {0}', [msg.userName || 'alumno']));
        } else {
          refreshAll();
        }
      }),
      subscribe('pedagogy:updated', (payload) => {
        const ped = getPedagogyMeta(payload?.pedagogyMode || payload?.globalPedagogyMode);
        refreshAll(tr('Enfoque pedagógico actualizado a {0}', [ped.label]));
      }),
    ];

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubs.forEach((fn) => fn());
    };
  }, [subscribe, loadOverview, loadStudentDetail, selectedStudentId, pulseTicker]);

  const students = overview?.students || [];
  const summary = overview?.summary || {};
  const errorRadar = overview?.errorRadar || [];
  const recentChats = overview?.recentChats || [];
  const globalPedagogyMode = overview?.globalPedagogyMode || 'socratic';

  // Depende de overview (estable entre renders) y no de `students`, que se recrea como [] cada vez.
  const selectedStudent = useMemo(
    () => (overview?.students || []).find((s) => String(s.id) === String(selectedStudentId)) || null,
    [overview, selectedStudentId]
  );

  const handleApplyPedagogy = async ({ target, pedagogyMode }) => {
    setSavingPedagogy(true);
    try {
      await api.setPedagogy({ target, pedagogyMode });
      const label = getPedagogyMeta(pedagogyMode).label;
      pulseTicker(
        target === 'global'
          ? tr('Pedagogía global cambiada a "{0}"', [label])
          : tr('Pedagogía de {0} cambiada a "{1}"', [selectedStudent?.name || 'alumno', label])
      );
      await loadOverview(true);
      if (selectedStudentId) await loadStudentDetail(selectedStudentId, true);
    } catch (err) {
      setErrorMsg(err.message || tr('No se pudo actualizar la pedagogía.'));
    } finally {
      setSavingPedagogy(false);
    }
  };

  const handleSendHint = async ({ userId, challengeId, message }) => {
    setSendingHint(true);
    try {
      await api.sendTeacherHint({ userId, challengeId, message });
      pulseTicker(tr('Pista directa enviada al chat del alumno'));
      await loadOverview(true);
      if (selectedStudentId) await loadStudentDetail(selectedStudentId, true);
      return true;
    } catch (err) {
      setErrorMsg(err.message || tr('No se pudo enviar la pista.'));
      return false;
    } finally {
      setSendingHint(false);
    }
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    setErrorMsg(null);
    try {
      await api.resetClassroomDemo();
      setSelectedStudentId(null);
      setStudentDetail(null);
      setResetModalOpen(false);
      await loadOverview(true);
      pulseTicker(tr('Demo del aula reiniciada al estado inicial'));
    } catch (err) {
      setErrorMsg(err.message || tr('No se pudo reiniciar la demo del aula.'));
    } finally {
      setResettingDemo(false);
    }
  };

  const fetchTomorrowPlan = useCallback(async () => {
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const res = await api.getTomorrowClassPlan();
      setClassPlanData(res);
    } catch (err) {
      setPlanError(err.message || tr('No se pudo generar el plan para mañana.'));
    } finally {
      setLoadingPlan(false);
    }
  }, []);

  const handleOpenTomorrowPlan = () => {
    setDrillResult(null);
    setPlanModalOpen(true);
    fetchTomorrowPlan();
  };

  const handleCreateDrill = async (suggestedDrill) => {
    setCreatingDrill(true);
    setPlanError(null);
    try {
      const res = await api.createDrillFromPlan(suggestedDrill);
      setDrillResult(res);
      pulseTicker(tr('Borrador de refuerzo creado en Tareas'));
    } catch (err) {
      setPlanError(err.message || tr('No se pudo crear el borrador de refuerzo.'));
    } finally {
      setCreatingDrill(false);
    }
  };

  const latestSubmission = studentDetail?.submissions?.[0] || null;
  const latestCCodeHtml = useMemo(() => {
    const code = latestSubmission?.generatedCCode || latestSubmission?.generated_c_code || '';
    if (!code) return '';
    return hljs.highlight(code, { language: 'c', ignoreIllegals: true }).value;
  }, [latestSubmission]);

  if (loading && !overview) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
        <span className="text-sm">{tr('Conectando con la telemetría del aula...')}</span>
      </div>
    );
  }

  const kpis = [
    {
      label: tr('Total Alumnos'),
      value: summary.totalStudents ?? students.length,
      sub: tr('{0}% progreso medio', [summary.avgProgressPercent ?? 0]),
      tone: 'indigo',
      icon: Users,
    },
    {
      label: tr('🟢 Razonando'),
      value: summary.reasoning ?? 0,
      sub: tr('Avance reflexivo'),
      tone: 'emerald',
    },
    {
      label: tr('🟡 Atascados'),
      value: summary.stuck ?? 0,
      sub: tr('Repiten el mismo error'),
      tone: 'amber',
    },
    {
      label: tr('🔴 A voleo'),
      value: summary.guessing ?? 0,
      sub: tr('Intentos muy rápidos'),
      tone: 'rose',
    },
    {
      label: tr('Retos Completados'),
      value: summary.completedChallenges ?? 0,
      sub: tr('{0} envíos totales', [summary.totalAttempts ?? 0]),
      tone: 'cyan',
      icon: Trophy,
    },
  ];

  return (
    <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
      {/* Live Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {tr('Panel de Aula en Tiempo Real')}
            </h1>
            <Badge tone={connected ? 'emerald' : 'amber'} dot pulse={connected}>
              <Radio className="h-3 w-3" />
              {connected ? tr('WebSocket En Vivo') : tr('Reconectando')}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {tr('Supervisa el proceso cognitivo de tu clase, detecta errores conceptuales y adapta la IA al instante.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {liveTicker && (
            <div className="hidden items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200 xl:flex animate-fade-in">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              <span>{liveTicker.text}</span>
            </div>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenTomorrowPlan}
            title={tr('Generar guión y refuerzo para la clase de mañana')}
          >
            <CalendarCheck2 className="h-3.5 w-3.5" />
            {tr('Plan para mañana')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              window.location.hash = '#/profesor/tareas';
            }}
            title={tr('Crear y publicar tareas para tus alumnos')}
          >
            <Plus className="h-3.5 w-3.5" />
            {tr('Crear tarea')}
          </Button>
          <Button
            variant={showJuryTour ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowJuryTour((prev) => !prev)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {tr('Guía Jurado')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setResetModalOpen(true)}
            title={tr('Reiniciar datos del aula al estado inicial de la demo')}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {tr('Reiniciar Demo')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => loadOverview(true)}>
            <RefreshCw className="h-3.5 w-3.5" />
            {tr('Actualizar')}
          </Button>
        </div>
      </div>

      {/* Dismissible Guided Jury Tour */}
      {showJuryTour && (
        <section className="glass-panel relative overflow-hidden rounded-2xl border border-indigo-500/35 p-4 animate-fade-in bg-indigo-950/40">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-300" />
              <h2 className="text-sm font-bold text-white">
                {tr('Guía Rápida para el Jurado — 4 claves de CodeMentor C')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowJuryTour(false)}
              className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              aria-label={tr('Cerrar guía jurado')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {JURY_TOUR_CARDS.map((card) => (
              <div
                key={card.step}
                className={`rounded-xl border p-3.5 transition-colors ${card.accent}`}
              >
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${card.badge}`}
                  >
                    {card.step}
                  </span>
                  <h3 className="text-xs font-bold text-white">{card.title}</h3>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">{card.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const borderTone = {
            indigo: 'border-indigo-500/25 hover:border-indigo-400/45',
            emerald: 'border-emerald-500/25 hover:border-emerald-400/45',
            amber: 'border-amber-500/25 hover:border-amber-400/45',
            rose: 'border-rose-500/25 hover:border-rose-400/45',
            cyan: 'border-cyan-500/25 hover:border-cyan-400/45',
          }[kpi.tone];

          return (
            <div
              key={kpi.label}
              className={`glass-panel rounded-2xl border p-4 transition-colors ${borderTone}`}
            >
              <div className="text-xs font-medium text-slate-400">{kpi.label}</div>
              <div className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Main Grid */}
      <div className="grid items-start gap-5 xl:grid-cols-12">
        {/* Left 7 cols: Student List + Selected Student Inspector */}
        <div className="space-y-5 xl:col-span-7">
          <StudentList
            students={students}
            selectedStudentId={selectedStudentId}
            filterStatus={filterStatus}
            onFilterChange={setFilterStatus}
            onSelectStudent={(s) =>
              setSelectedStudentId((prev) => (String(prev) === String(s.id) ? null : s.id))
            }
          />

          {/* Selected Student Inspector */}
          {selectedStudent && (
            <div className="glass-panel overflow-hidden rounded-2xl border border-indigo-500/35 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-indigo-500/10 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <UserAvatar
                    name={selectedStudent.name}
                    username={selectedStudent.username}
                    avatarUrl={selectedStudent.avatarUrl}
                    avatarColor={selectedStudent.avatarColor}
                    size="md"
                  />
                  <h3 className="text-sm font-bold text-white">
                    {tr('Inspector:')} {selectedStudent.name}
                  </h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      getBehaviorMeta(selectedStudent.behaviorStatus).badgeClass
                    }`}
                  >
                    {getBehaviorMeta(selectedStudent.behaviorStatus).shortLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudentId(null)}
                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label={tr('Cerrar inspector')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {loadingDetail && !studentDetail ? (
                <div className="flex items-center justify-center p-8 text-xs text-slate-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
                  {tr('Cargando historial de entregas...')}
                </div>
              ) : (
                <div className="space-y-4 p-4">
                  {/* Latest C code snapshot */}
                  {latestSubmission ? (
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-white">
                          <Code2 className="h-4 w-4 text-cyan-400" />
                          <span>
                            {tr('Último envío (')}{latestSubmission.challengeTitle || `Reto ${latestSubmission.challengeId}`})
                          </span>
                          {latestSubmission.passed ? (
                            <Badge tone="emerald">
                              <CheckCircle2 className="h-3 w-3" /> {tr('Superado (')}{latestSubmission.score}%)
                            </Badge>
                          ) : (
                            <Badge tone="rose">
                              <XCircle className="h-3 w-3" />{' '}
                              {latestSubmission.errorLabel ||
                                getErrorTagMeta(latestSubmission.errorTag)?.short ||
                                'Fallido'}
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatRelativeTime(latestSubmission.createdAt)}
                        </span>
                      </div>

                      {latestCCodeHtml && (
                        <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed">
                          <code
                            className="hljs language-c"
                            dangerouslySetInnerHTML={{ __html: latestCCodeHtml }}
                          />
                        </pre>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {tr('Este alumno aún no ha enviado ninguna solución.')}
                    </p>
                  )}

                  {/* Recent submissions mini timeline */}
                  {studentDetail?.submissions?.length > 1 && (
                    <div>
                      <h4 className="mb-2 text-xs font-semibold text-slate-300">
                        {tr('Historial reciente (')}{studentDetail.submissions.length} envíos)
                      </h4>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {studentDetail.submissions.slice(0, 6).map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/65 px-3 py-2 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              {sub.passed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                              )}
                              <span className="truncate text-slate-200">
                                {sub.challengeTitle || `Reto ${sub.challengeId}`}
                              </span>
                            </div>
                            <span className="ml-2 shrink-0 text-slate-400">
                              {sub.passed
                                ? `${sub.score}%`
                                : getErrorTagMeta(sub.errorTag)?.short || 'Error'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Error Radar */}
          <ErrorRadar errorRadar={errorRadar} />
        </div>

        {/* Right 5 cols: Pedagogy Control + Chat Tracker & Direct Hints */}
        <div className="space-y-5 xl:col-span-5">
          <PedagogyControl
            globalPedagogyMode={globalPedagogyMode}
            selectedStudent={selectedStudent}
            saving={savingPedagogy}
            onApplyPedagogy={handleApplyPedagogy}
          />

          <ChatTracker
            recentChats={recentChats}
            students={students}
            challenges={challenges}
            selectedStudent={selectedStudent}
            studentChats={studentDetail?.chats || []}
            sendingHint={sendingHint}
            onSendHint={handleSendHint}
          />
        </div>
      </div>


      {/* 1-Click Classroom Demo Reset Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => !resettingDemo && setResetModalOpen(false)}
        title={tr('Reiniciar datos de la demo')}
        subtitle={tr('Restaura el aula al estado inicial preparado para la presentación.')}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setResetModalOpen(false)}
              disabled={resettingDemo}
            >
              {tr('Cancelar')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleResetDemo}
              loading={resettingDemo}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr('Sí, reiniciar aula')}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          {tr('Se restablecerán los envíos, la telemetría cognitiva, el radar de errores y el historial de chat de los alumnos de demostración para que puedas repetir el flujo en vivo desde cero.')}
        </p>
      </Modal>

      <TomorrowPlanModal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        data={classPlanData}
        loading={loadingPlan}
        error={planError}
        creatingDrill={creatingDrill}
        drillResult={drillResult}
        onRegenerate={fetchTomorrowPlan}
        onCreateDrill={handleCreateDrill}
      />
    </main>
  );
}
