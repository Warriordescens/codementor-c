import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Bell, CheckCircle2, Code2, Loader2, Lock } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { describeBlock, getBehaviorMeta, getPedagogyMeta, updateBlockField } from '../../utils/formatters';
import BlockEditor from '../../components/blocks/BlockEditor';
import ChallengeInfo from '../../components/challenge/ChallengeInfo';
import TestResults from '../../components/challenge/TestResults';
import ChatPanel from '../../components/chat/ChatPanel';
import CodeViewer from '../../components/code/CodeViewer';
import MemoryVisualizer from '../../components/code/MemoryVisualizer';
import Badge from '../../components/ui/Badge';
import { ACTIVITY_MODES } from '../../utils/activityModes';
import { getLanguageMeta } from '../../utils/languages';
import { t as tr } from '../../i18n';

function cloneBlocks(blocks) {
  return JSON.parse(JSON.stringify(blocks || []));
}

function LockedCode({ langName }) {
  return (
    <div className="glass-panel flex items-center gap-3 rounded-2xl px-5 py-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400">
        <Lock className="h-4 w-4" />
      </div>
      <div>
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-200">
          <Code2 className="h-4 w-4 text-indigo-300" /> {tr('Código {0} bloqueado', [langName])}
        </div>
        <p className="text-xs text-slate-400">
          {tr('En modo corrección verás el código {0} cuando arregles el programa y pase todas las pruebas.', [langName])}
        </p>
      </div>
    </div>
  );
}

export default function ActivityWorkspace({ activity, activities, onActivityUpdated }) {
  const { user, globalPedagogyMode } = useAuth();
  const { subscribe } = useSocket();
  const challengeId = activity.challengeId;
  const isCorrection = activity.mode === 'correction';
  // Modo aprendizaje: el alumno construye el programa sacando al plano los bloques del ejercicio.
  const isBuilder = activity.mode === 'learning';
  const modeMeta = ACTIVITY_MODES[activity.mode] || ACTIVITY_MODES.learning;

  const [challenge, setChallenge] = useState(null);
  const [blocks, setBlocks] = useState([]);
  // IDs de los bloques colocados en el plano, en orden (solo en modo aprendizaje; null = todos).
  const [placedIds, setPlacedIds] = useState(null);
  const [changedBlocksCount, setChangedBlocksCount] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState(null);
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [showCCode, setShowCCode] = useState(false);
  const [viewedCCodeSession, setViewedCCodeSession] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryTrace, setMemoryTrace] = useState(null);
  const [loadingTrace, setLoadingTrace] = useState(false);
  const [evaluation, setEvaluation] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [toast, setToast] = useState(null);
  const [pedagogyNotice, setPedagogyNotice] = useState(null);
  const [solved, setSolved] = useState(activity.status === 'done');

  const effectivePedagogyMode =
    user?.pedagogyMode || globalPedagogyMode || user?.effectivePedagogyMode || 'socratic';

  const codeUnlocked = !isCorrection || solved;
  const langName = getLanguageMeta(challenge?.language || activity.language).name;

  const nextActivity = useMemo(
    () =>
      activities.find(
        (a) => a.mode === activity.mode && a.status !== 'done' && a.assignmentId !== activity.assignmentId
      ) || null,
    [activities, activity]
  );

  // Bloque seleccionado en el diagrama para preguntar al mentor (desaparece si se reinician los bloques).
  const selectedBlock = useMemo(
    () => (selectedBlockId == null ? null : blocks.find((block) => String(block.id) === String(selectedBlockId)) || null),
    [blocks, selectedBlockId]
  );
  const selectedBlockText = selectedBlock ? describeBlock(selectedBlock) : '';

  const workBlocks = useMemo(() => {
    if (!placedIds) return blocks;
    const byId = new Map(blocks.map((b) => [String(b.id), b]));
    return placedIds.map((id) => byId.get(String(id))).filter(Boolean);
  }, [blocks, placedIds]);

  // Bloques que aún no están en el plano, agrupados por tipo (para los botones de la paleta).
  const palette = useMemo(() => {
    if (!placedIds) return null;
    const placed = new Set(placedIds.map(String));
    const counts = {};
    for (const b of blocks) if (!placed.has(String(b.id))) counts[b.category] = (counts[b.category] || 0) + 1;
    return counts;
  }, [blocks, placedIds]);
  const pendingBlocks = palette ? Object.values(palette).reduce((sum, n) => sum + n, 0) : 0;

  const showToast = useCallback((message, tone = 'indigo') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 4500);
  }, []);

  // El estado de la actividad se lee al abrirla. Si después cambia (p. ej. a "hecha" tras un envío
  // correcto) NO se recarga el reto: eso volvería a mostrar el spinner y borraría el estado de la página.
  const initialStatusRef = useRef(activity.status);
  useEffect(() => {
    if (activity.status === 'done') setSolved(true);
  }, [activity.status]);

  useEffect(() => {
    let active = true;
    const doneOnOpen = initialStatusRef.current === 'done';
    setLoading(true);
    setErrorMsg(null);
    setChangedBlocksCount(0);
    setActiveBlockId(null);
    setViewedCCodeSession(false);
    setSolved(doneOnOpen);
    setShowCCode(doneOnOpen && isCorrection);

    api
      .getChallenge(challengeId)
      .then((data) => {
        if (!active) return;
        const ch = data.challenge;
        setChallenge(ch);
        if (isBuilder) {
          const base = cloneBlocks(ch?.initialBlocks || []);
          const latest = cloneBlocks(ch?.latestBlocks || []);
          const latestById = new Map(latest.map((b) => [String(b.id), b]));
          const baseIds = new Set(base.map((b) => String(b.id)));
          setBlocks(base.map((b) => latestById.get(String(b.id)) || b));
          setPlacedIds(latest.map((b) => b.id).filter((id) => baseIds.has(String(id))));
        } else {
          const initial = ch?.latestBlocks?.length ? ch.latestBlocks : ch?.initialBlocks || [];
          setBlocks(cloneBlocks(initial));
          setPlacedIds(null);
        }
        setChatMessages(data.chatHistory || []);
        setAnalytics(ch ? { behaviorStatus: ch.behaviorStatus || null, attempts: ch.attempts ?? 0 } : null);
        if (data.latestSubmission) {
          const s = data.latestSubmission;
          setEvaluation({
            passed: Boolean(s.passed),
            score: s.score ?? 0,
            errorTag: s.errorTag,
            errorLabel: s.errorLabel,
            errorSummary: s.errorSummary,
            testResults: s.testResults || [],
          });
        } else {
          setEvaluation(null);
        }
      })
      .catch((err) => active && setErrorMsg(err.message || tr('No se pudo cargar la actividad.')))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [challengeId, isCorrection, isBuilder]);

  // Traza de memoria en vivo (solo con el inspector abierto)
  useEffect(() => {
    if (!showMemory || !workBlocks.length) return undefined;
    let cancelled = false;
    setLoadingTrace(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.previewTrace({ challengeId, blocks: workBlocks });
        if (!cancelled) setMemoryTrace(res?.memoryTrace || null);
      } catch {
        // Vista previa no bloqueante
      } finally {
        if (!cancelled) setLoadingTrace(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showMemory, challengeId, workBlocks]);

  // Pistas del profesor y cambios de enfoque pedagógico en tiempo real
  useEffect(() => {
    const unsubChat = subscribe('chat:new', (msg) => {
      if (!msg || String(msg.userId) !== String(user?.id)) return;
      if (String(msg.challengeId) !== String(challengeId)) {
        if (msg.sender === 'teacher') showToast(tr('El profesor te envió una pista en "{0}"', [msg.challengeTitle || 'otra actividad']), 'amber');
        return;
      }
      setChatMessages((prev) => (msg.id && prev.some((m) => String(m.id) === String(msg.id)) ? prev : [...prev, msg]));
      if (msg.sender === 'teacher') showToast(tr('¡Nueva pista del profesor en el chat!'), 'amber');
    });
    const unsubPedagogy = subscribe('pedagogy:updated', (payload) => {
      if (!payload) return;
      const appliesToMe =
        payload.target === 'global' || String(payload.userId) === String(user?.id) || String(payload.target) === String(user?.id);
      if (appliesToMe) {
        const pedMeta = getPedagogyMeta(payload.pedagogyMode || payload.globalPedagogyMode || 'socratic');
        const notice = tr('El profesor cambió el enfoque del tutor a: {0}', [pedMeta.label]);
        setPedagogyNotice(notice);
        showToast(notice, 'cyan');
        setTimeout(() => setPedagogyNotice(null), 7000);
      }
    });
    return () => {
      unsubChat();
      unsubPedagogy();
    };
  }, [subscribe, user?.id, challengeId, showToast]);

  const handleReorder = (nextBlocks) => {
    if (placedIds) setPlacedIds(nextBlocks.map((b) => b.id));
    else setBlocks(nextBlocks);
    setChangedBlocksCount((c) => c + 1);
  };

  // Paleta del modo aprendizaje: saca al plano el siguiente bloque pendiente de ese tipo.
  const handleAddBlock = (category) => {
    if (!placedIds) return;
    const placed = new Set(placedIds.map(String));
    const next = blocks.find((b) => b.category === category && !placed.has(String(b.id)));
    if (!next) return;
    setPlacedIds((prev) => [...prev, next.id]);
    setChangedBlocksCount((c) => c + 1);
  };

  // «Restablecer plano» en modo aprendizaje: todos los bloques vuelven a la paleta (se conservan sus valores).
  const handleClearBlocks = () => {
    if (!placedIds) return;
    setPlacedIds([]);
    setSelectedBlockId(null);
    setChangedBlocksCount((c) => c + 1);
  };

  // ✕ en un bloque: lo devuelve a la paleta.
  const handleRemoveBlock = (blockId) => {
    if (!placedIds) return;
    setPlacedIds((prev) => prev.filter((id) => String(id) !== String(blockId)));
    if (String(selectedBlockId) === String(blockId)) setSelectedBlockId(null);
    setChangedBlocksCount((c) => c + 1);
  };

  const handleFieldChange = (blockId, fieldKey, newValue) => {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? updateBlockField(b, fieldKey, newValue) : b)));
    setChangedBlocksCount((c) => c + 1);
  };

  const handleResetBlocks = () => {
    if (!challenge?.initialBlocks) return;
    setBlocks(cloneBlocks(challenge.initialBlocks));
    setPlacedIds(isBuilder ? [] : null);
    setChangedBlocksCount(0);
    setEvaluation(null);
  };

  const handleToggleCode = async (nextOpen) => {
    setShowCCode(nextOpen);
    if (nextOpen) setViewedCCodeSession(true);
    try {
      const res = await api.toggleCodeView({ challengeId, open: nextOpen });
      if (res?.analytics) setAnalytics(res.analytics);
    } catch {
      // Analítica no bloqueante
    }
  };

  const handleSubmitSolution = async () => {
    if (submitting) return;
    if (pendingBlocks > 0) {
      setErrorMsg(tr('Te faltan {0} bloques por colocar en el plano. Usa los botones de colores para añadirlos.', [pendingBlocks]));
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const data = await api.submitSolution({
        challengeId,
        blocks: workBlocks,
        viewedCCode: showCCode || viewedCCodeSession,
        changedBlocksCount,
      });
      setEvaluation(data.evaluation || null);
      if (data.evaluation?.memoryTrace) setMemoryTrace(data.evaluation.memoryTrace);
      setAnalytics(data.analytics || null);
      setChangedBlocksCount(0);
      if (data.evaluation?.passed) {
        setSolved(true);
        if (isCorrection) setShowCCode(true);
        showToast(
          isCorrection ? tr('¡Programa corregido! Ya puedes ver su código en {0}.', [langName]) : tr('¡Excelente! Ejercicio resuelto.'),
          'emerald'
        );
      }
      onActivityUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || tr('No se pudo evaluar tu solución.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Preguntas desde el chat: si hay un bloque seleccionado en el diagrama, la pregunta lo menciona
  // explícitamente para que el mentor (y el profesor que revise el chat) sepan a qué bloque se refiere.
  const handleSendChatFromPanel = (messageText) => {
    if (!selectedBlockText) return handleSendChat(messageText);
    return handleSendChat(`${tr('Sobre el bloque')} «${selectedBlockText}»: ${messageText}`.slice(0, 2000));
  };

  const handleSendChat = async (messageText) => {
    if (sendingChat) return;
    setSendingChat(true);
    const optimisticId = `temp-${Date.now()}`;
    setChatMessages((prev) => [
      ...prev,
      { id: optimisticId, sender: 'student', message: messageText, createdAt: new Date().toISOString() },
    ]);
    try {
      const data = await api.sendChat({ challengeId, message: messageText, blocks: workBlocks });
      setChatMessages((prev) => {
        const next = prev.filter((m) => m.id !== optimisticId);
        for (const msg of [data.studentMessage, data.aiMessage]) {
          if (msg && !(msg.id && next.some((m) => String(m.id) === String(msg.id)))) next.push(msg);
        }
        return next;
      });
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setErrorMsg(err.message || tr('Error al enviar tu pregunta al tutor de IA.'));
    } finally {
      setSendingChat(false);
    }
  };

  const behaviorStatus = analytics?.behaviorStatus || analytics?.behavior_status;
  const behaviorMeta = behaviorStatus ? getBehaviorMeta(behaviorStatus) : null;
  const ModeIcon = modeMeta.icon;

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl animate-fade-in ${
            toast.tone === 'amber'
              ? 'border-amber-400/50 bg-amber-950/95 text-amber-100'
              : toast.tone === 'emerald'
                ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/50 bg-slate-900/95 text-cyan-100'
          }`}
        >
          {toast.tone === 'emerald' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <Bell className="h-4 w-4 shrink-0 text-amber-300" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <a
            href={`#/alumno/actividades/modo/${modeMeta.id}`}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver a')} {modeMeta.short.toLowerCase()}
          </a>
          <h1 className="mt-1 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
            {activity.title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={modeMeta.tone}>
            <ModeIcon className="h-3 w-3" /> {modeMeta.label}
          </Badge>
          {solved && (
            <Badge tone="emerald">
              <CheckCircle2 className="h-3 w-3" /> {tr('Hecha')}
            </Badge>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <ChallengeInfo challenge={challenge} />

          {behaviorStatus === 'guessing' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 animate-fade-in">
              <span>
                💡 <strong>{tr('Consejo:')}</strong> {tr('estás probando muy rápido. Pregunta al')} <strong>{tr('tutor de IA')}</strong> {tr('por qué falla un caso antes de volver a enviar.')}
              </span>
              {behaviorMeta && (
                <span className="shrink-0 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] text-rose-200">
                  {behaviorMeta.shortLabel}
                </span>
              )}
            </div>
          )}

          {loading ? (
            <div className="glass-panel flex h-64 items-center justify-center rounded-2xl text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-400" />
              <span className="text-xs">{tr('Preparando el editor de bloques...')}</span>
            </div>
          ) : (
            <>
              <BlockEditor
                blocks={workBlocks}
                palette={palette}
                onAddBlock={handleAddBlock}
                onRemoveBlock={isBuilder ? handleRemoveBlock : undefined}
                onClearBlocks={isBuilder ? handleClearBlocks : undefined}
                activeBlockId={activeBlockId}
                changedBlocksCount={changedBlocksCount}
                submitting={submitting}
                onReorder={handleReorder}
                onFieldChange={handleFieldChange}
                onReset={handleResetBlocks}
                onSubmit={handleSubmitSolution}
                onHoverBlock={setActiveBlockId}
                selectedBlockId={selectedBlock ? selectedBlockId : null}
                onSelectBlock={setSelectedBlockId}
              />

              {codeUnlocked ? (
                <CodeViewer
                  challenge={challenge}
                  blocks={workBlocks}
                  isOpen={showCCode}
                  activeBlockId={activeBlockId}
                  onToggle={handleToggleCode}
                  onHoverBlock={setActiveBlockId}
                />
              ) : (
                <LockedCode langName={langName} />
              )}

              {!challenge?.aiGenerated && (
                <MemoryVisualizer
                  trace={memoryTrace}
                  isOpen={showMemory}
                  loading={loadingTrace}
                  activeBlockId={activeBlockId}
                  onToggle={setShowMemory}
                  onHoverBlock={setActiveBlockId}
                />
              )}

              <TestResults
                evaluation={evaluation}
                hasNextChallenge={Boolean(nextActivity)}
                onNextChallenge={() => {
                  if (nextActivity) window.location.hash = `#/alumno/actividades/${nextActivity.assignmentId}`;
                }}
                onAskCoach={(prompt) => handleSendChat(prompt)}
              />
            </>
          )}
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-[112px] lg:self-start">
          <ChatPanel
            messages={chatMessages}
            pedagogyMode={effectivePedagogyMode}
            sending={sendingChat}
            onSendMessage={handleSendChatFromPanel}
            pedagogyNotice={pedagogyNotice}
            selectedBlockText={selectedBlockText}
            onClearSelectedBlock={() => setSelectedBlockId(null)}
          />
        </div>
      </div>
    </div>
  );
}
