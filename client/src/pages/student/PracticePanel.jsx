import { useEffect, useState } from 'react';
import { BookOpen, Loader2, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/ui/Button';
import LanguagePicker from '../../components/ui/LanguagePicker';
import { t as tr } from '../../i18n';

const selectClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400/70';

/**
 * "Practicar con IA": el alumno elige un tema de su profesor y la IA le crea
 * un ejercicio de aprendizaje personal basado en los apuntes de ese tema.
 */
export default function PracticePanel({ onCreated }) {
  const [topics, setTopics] = useState(null);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState('Básico');
  const [language, setLanguage] = useState('c');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .getPracticeTopics()
      .then((data) => {
        setTopics(data.topics || []);
        setAiConfigured(Boolean(data.aiConfigured));
        if (data.topics?.[0]) setTopicId(String(data.topics[0].id));
      })
      .catch((err) => {
        setTopics([]);
        setError(err.message);
      });
  }, []);

  const generate = async () => {
    if (!topicId || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.createPractice({ topicId: Number(topicId), difficulty, language });
      onCreated(res.assignmentId);
    } catch (err) {
      setError(err.message || tr('No se pudo generar el ejercicio.'));
    } finally {
      setLoading(false);
    }
  };

  const selected = topics?.find((it) => String(it.id) === topicId);

  return (
    <section className="rounded-2xl border border-indigo-500/30 p-4 bg-indigo-500/10">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-200">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-white">{tr('Practicar con IA')}</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            {tr('Elige un tema y un lenguaje (C, Java o Python) y la IA te creará un ejercicio nuevo a partir de los apuntes de tu profesor. Se corrige al enviarlo.')}
          </p>
        </div>
      </div>

      {topics === null ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> {tr('Cargando temas...')}
        </div>
      ) : topics.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-700 px-3 py-3 text-xs text-slate-400">
          {tr('Tu profesor todavía no ha creado temas para practicar.')}
        </p>
      ) : !aiConfigured ? (
        <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-xs text-amber-200">
          {tr('La IA no está disponible ahora mismo. Avisa a tu profesor.')}
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_220px_150px_auto] lg:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Tema')}</span>
            <select className={selectClass} value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={loading}>
              {topics.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.title}
                </option>
              ))}
            </select>
          </label>
          <LanguagePicker value={language} onChange={setLanguage} disabled={loading} />
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Dificultad')}</span>
            <select className={selectClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={loading}>
              <option value='Básico'>{tr('Básico')}</option>
              <option value='Intermedio'>{tr('Intermedio')}</option>
              <option value='Avanzado'>{tr('Avanzado')}</option>
            </select>
          </label>
          <Button onClick={generate} loading={loading} className="w-full sm:w-auto">
            {!loading && <Sparkles className="h-4 w-4" />}
            {loading ? tr('Creando ejercicio...') : tr('Generar ejercicio')}
          </Button>
        </div>
      )}

      {selected?.description && !loading && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
          <BookOpen className="h-3 w-3" /> {selected.description}
        </p>
      )}
      {loading && <p className="mt-2 text-[11px] text-indigo-200">{tr('La IA está leyendo los apuntes y preparando tu ejercicio (suele tardar 10-30 s)...')}</p>}
      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
    </section>
  );
}
