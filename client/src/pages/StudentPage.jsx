import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getBehaviorMeta, getPedagogyMeta, updateBlockField } from '../utils/formatters';
import BlockEditor from '../components/blocks/BlockEditor';
import ChallengeInfo from '../components/challenge/ChallengeInfo';
import ChallengeSelector from '../components/challenge/ChallengeSelector';
import TestResults from '../components/challenge/TestResults';
import ChatPanel from '../components/chat/ChatPanel';
import CodeViewer from '../components/code/CodeViewer';
import MemoryVisualizer from '../components/code/MemoryVisualizer';

function cloneBlocks(blocks) {
  return JSON.parse(JSON.stringify(blocks || []));
}

export default function StudentPage() {
  const { user, globalPedagogyMode } = useAuth();
  const { subscribe } = useSocket();

  const [challenges, setChallenges] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [changedBlocksCount, setChangedBlocksCount] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState(null);

  const [showCCode, setShowCCode] = useState(false);
  const [viewedCCodeSession, setViewedCCodeSession] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryTrace, setMemoryTrace] = useState(null);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const [evaluation, setEvaluation] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);

  const [loadingChallenges, setLoadingChallenges] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [toast, setToast] = useState(null);
  const [pedagogyNotice, setPedagogyNotice] = useState(null);

  const effectivePedagogyMode =
    user?.pedagogyMode || globalPedagogyMode || user?.effectivePedagogyMode || 'socratic';

  const currentChallenge = useMemo(
    () => challenges.find((c) => String(c.id) === String(selectedId)) || null,
    [challenges, selectedId]
  );

  const currentIndex = useMemo(
    () => challenges.findIndex((c) => String(c.id) === String(selectedId)),
    [challenges, selectedId]
  );

  const showToast = useCallback((message, tone = 'indigo') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 4500);
  }, []);

  // Load challenge list
  const loadChallenges = useCallback(async () => {
    setLoadingChallenges(true);
    setErrorMsg(null);
    try {
      const data = await api.getChallenges();
      const list = data.challenges || [];
      setChallenges(list);
      setSelectedId((prev) => {
        if (prev && list.some((c) => String(c.id) === String(prev))) return prev;
        const firstIncomplete = list.find((c) => !c.completed);
        return (firstIncomplete || list[0])?.id ?? null;
      });
    } catch (err) {
      setErrorMsg(err.message || 'No se pudieron cargar los retos.');
    } finally {
      setLoadingChallenges(false);
    }
  }, []);

  useEffect(() => {
    loadChallenges();
  }, [loadChallenges]);

  // Load selected challenge details (latest submission + chat history)
  useEffect(() => {
    if (!selectedId) return;
    let active = true;

    async function fetchDetail() {
      setLoadingDetail(true);
      setErrorMsg(null);
      setChangedBlocksCount(0);
      setActiveBlockId(null);
      setViewedCCodeSession(false);

      try {
        const data = await api.getChallenge(selectedId);
        if (!active) return;

        const ch = data.challenge;
        const initial = ch?.latestBlocks?.length
          ? ch.latestBlocks
          : data.latestSubmission?.blocks?.length
            ? data.latestSubmission.blocks
            : ch?.initialBlocks || [];

        setBlocks(cloneBlocks(initial));
        setChatMessages(data.chatHistory || []);
        setAnalytics(
          ch
            ? {
                behaviorStatus: ch.behaviorStatus || ch.behavior_status || null,
                attempts: ch.attempts ?? 0,
              }
            : null
        );

        if (data.latestSubmission) {
          setEvaluation({
            passed: Boolean(data.latestSubmission.passed),
            score: data.latestSubmission.score ?? 0,
            errorTag: data.latestSubmission.errorTag || data.latestSubmission.error_tag,
            errorLabel: data.latestSubmission.errorLabel,
            errorSummary: data.latestSubmission.errorSummary || data.latestSubmission.error_summary,
            testResults: data.latestSubmission.testResults || data.latestSubmission.test_results || [],
          });
        } else {
          setEvaluation(null);
        }
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Error al cargar el reto seleccionado.');
      } finally {
        if (active) setLoadingDetail(false);
      }
    }

    fetchDetail();
    return () => {
      active = false;
    };
  }, [selectedId]);

  // Live C memory & pointer trace preview (debounced 200ms when inspector is open)
  useEffect(() => {
    if (!showMemory || !selectedId || !blocks.length) return;
    let cancelled = false;
    setLoadingTrace(true);

    const timer = setTimeout(async () => {
      try {
        const res = await api.previewTrace({ challengeId: selectedId, blocks });
        if (!cancelled) {
          setMemoryTrace(res?.memoryTrace || res?.trace || res || null);
        }
      } catch {
        // Non-blocking preview
      } finally {
        if (!cancelled) setLoadingTrace(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showMemory, selectedId, blocks]);

  // Real-time Socket.IO subscriptions (live teacher hints + pedagogy changes)
  useEffect(() => {
    const unsubChat = subscribe('chat:new', (msg) => {
      if (!msg) return;
      if (String(msg.userId) !== String(user?.id)) return;
      if (String(msg.challengeId) !== String(selectedId)) {
        if (msg.sender === 'teacher') {
          showToast(
            `El profesor te envió una pista en "${msg.challengeTitle || 'otro reto'}"`,
            'amber'
          );
        }
        return;
      }

      setChatMessages((prev) => {
        if (msg.id && prev.some((m) => String(m.id) === String(msg.id))) return prev;
        return [...prev, msg];
      });

      if (msg.sender === 'teacher') {
        showToast('¡Nueva pista directa del profesor en el chat!', 'amber');
      }
    });

    const unsubPedagogy = subscribe('pedagogy:updated', (payload) => {
      if (!payload) return;
      const appliesToMe =
        payload.target === 'global' ||
        String(payload.userId) === String(user?.id) ||
        String(payload.target) === String(user?.id);

      if (appliesToMe) {
        const modeKey = payload.pedagogyMode || payload.globalPedagogyMode || 'socratic';
        const pedMeta = getPedagogyMeta(modeKey);
        const notice = `El profesor actualizó el enfoque del Mentor a: ${pedMeta.label}`;
        setPedagogyNotice(notice);
        showToast(notice, 'cyan');
        setTimeout(() => setPedagogyNotice(null), 7000);
      }
    });

    return () => {
      unsubChat();
      unsubPedagogy();
    };
  }, [subscribe, user?.id, selectedId, showToast]);

  const handleReorder = (nextBlocks) => {
    setBlocks(nextBlocks);
    setChangedBlocksCount((c) => c + 1);
  };

  const handleFieldChange = (blockId, fieldKey, newValue) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? updateBlockField(b, fieldKey, newValue) : b))
    );
    setChangedBlocksCount((c) => c + 1);
  };

  const handleResetBlocks = () => {
    if (!currentChallenge?.initialBlocks) return;
    setBlocks(cloneBlocks(currentChallenge.initialBlocks));
    setChangedBlocksCount(0);
    setEvaluation(null);
  };

  const handleToggleCode = async (nextOpen) => {
    setShowCCode(nextOpen);
    if (nextOpen) setViewedCCodeSession(true);
    if (!selectedId) return;
    try {
      const res = await api.toggleCodeView({ challengeId: selectedId, open: nextOpen });
      if (res?.analytics) {
        setAnalytics(res.analytics);
      }
    } catch {
      // Non-blocking analytics call
    }
  };

  const handleSubmitSolution = async () => {
    if (!selectedId || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const data = await api.submitSolution({
        challengeId: selectedId,
        blocks,
        viewedCCode: showCCode || viewedCCodeSession,
        changedBlocksCount,
      });

      setEvaluation(data.evaluation || null);
      if (data.evaluation?.memoryTrace) {
        setMemoryTrace(data.evaluation.memoryTrace);
      }
      setAnalytics(data.analytics || null);
      setChangedBlocksCount(0);

      // Update completion & attempt badge in selector
      setChallenges((prev) =>
        prev.map((ch) =>
          String(ch.id) === String(selectedId)
            ? {
                ...ch,
                completed: Boolean(ch.completed || data.evaluation?.passed),
                attempts: (ch.attempts || 0) + 1,
                latestBlocks: cloneBlocks(blocks),
              }
            : ch
        )
      );

      if (data.evaluation?.passed) {
        showToast('¡Excelente! Solución verificada con éxito.', 'emerald');
      }
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo evaluar tu solución.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendChat = async (messageText) => {
    if (!selectedId || sendingChat) return;
    setSendingChat(true);
    const optimisticId = `temp-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId,
      sender: 'student',
      message: messageText,
      createdAt: new Date().toISOString(),
    };

    setChatMessages((prev) => [...prev, optimisticMsg]);

    try {
      const data = await api.sendChat({
        challengeId: selectedId,
        message: messageText,
        blocks,
      });

      setChatMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== optimisticId);
        const next = [...withoutTemp];
        const appendUnique = (msg) => {
          if (!msg) return;
          if (msg.id && next.some((m) => String(m.id) === String(msg.id))) return;
          next.push(msg);
        };
        appendUnique(data.studentMessage);
        appendUnique(data.aiMessage);
        return next;
      });
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setErrorMsg(err.message || 'Error al enviar tu pregunta al Mentor IA.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleNextChallenge = () => {
    if (currentIndex >= 0 && currentIndex < challenges.length - 1) {
      setSelectedId(challenges[currentIndex + 1].id);
    }
  };

  const behaviorStatus = analytics?.behaviorStatus || analytics?.behavior_status;
  const behaviorMeta = behaviorStatus ? getBehaviorMeta(behaviorStatus) : null;

  if (loadingChallenges) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
        <span className="text-sm">Cargando tus retos de programación en C...</span>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
      {/* Live toast banner */}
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

      {/* Challenge Selector */}
      <ChallengeSelector
        challenges={challenges}
        selectedId={selectedId}
        onSelect={(id) => setSelectedId(id)}
      />

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main 2-column workspace: Left (Challenge + Blocks + C Viewer + Tests), Right (Socratic Chat) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <ChallengeInfo challenge={currentChallenge} />

          {/* Gentle coaching nudge if guessing detected */}
          {behaviorStatus === 'guessing' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 animate-fade-in">
              <span>
                💡 <strong>Consejo:</strong> Estás probando muy rápido. Abre el{' '}
                <strong>Código C</strong> o pregunta al <strong>Mentor IA</strong> para analizar
                por qué falla el caso límite.
              </span>
              {behaviorMeta && (
                <span className="shrink-0 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] text-rose-200">
                  {behaviorMeta.shortLabel}
                </span>
              )}
            </div>
          )}

          {loadingDetail ? (
            <div className="glass-panel flex h-64 items-center justify-center rounded-2xl text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-400" />
              <span className="text-xs">Preparando editor de bloques...</span>
            </div>
          ) : (
            <>
              <BlockEditor
                blocks={blocks}
                activeBlockId={activeBlockId}
                changedBlocksCount={changedBlocksCount}
                submitting={submitting}
                onReorder={handleReorder}
                onFieldChange={handleFieldChange}
                onReset={handleResetBlocks}
                onSubmit={handleSubmitSolution}
                onHoverBlock={setActiveBlockId}
              />

              <CodeViewer
                challenge={currentChallenge}
                blocks={blocks}
                isOpen={showCCode}
                activeBlockId={activeBlockId}
                onToggle={handleToggleCode}
                onHoverBlock={setActiveBlockId}
              />

              <MemoryVisualizer
                trace={memoryTrace}
                isOpen={showMemory}
                loading={loadingTrace}
                activeBlockId={activeBlockId}
                onToggle={setShowMemory}
                onHoverBlock={setActiveBlockId}
              />

              <TestResults
                evaluation={evaluation}
                hasNextChallenge={currentIndex >= 0 && currentIndex < challenges.length - 1}
                onNextChallenge={handleNextChallenge}
                onAskCoach={(prompt) => handleSendChat(prompt)}
              />
            </>
          )}
        </div>

        {/* Right Sidebar: Socratic AI Chat */}
        <div className="lg:col-span-4 lg:sticky lg:top-[76px] lg:self-start">
          <ChatPanel
            messages={chatMessages}
            pedagogyMode={effectivePedagogyMode}
            sending={sendingChat}
            onSendMessage={handleSendChat}
            pedagogyNotice={pedagogyNotice}
          />
        </div>
      </div>
    </main>
  );
}
