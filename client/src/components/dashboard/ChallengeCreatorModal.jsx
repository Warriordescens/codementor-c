import { useState } from 'react';
import { AlertCircle, Plus, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

const TEMPLATES = [
  {
    id: 'condition_guard',
    name: 'Condicional con Umbral',
    desc: 'Un filtro if que compara una variable contra un umbral (ej. edad >= 18).',
    defaults: {
      variableName: 'edad',
      threshold: '18',
      initialOperator: '>',
      expectedOperator: '>=',
    },
    operators: ['>', '>=', '<', '<=', '==', '!='],
  },
  {
    id: 'loop_accumulator',
    name: 'Bucle Acumulador',
    desc: 'Un bucle for que acumula valores hasta un límite N (ej. suma de 1 a N).',
    defaults: {
      variableName: 'suma',
      threshold: '5',
      initialOperator: '<',
      expectedOperator: '<=',
    },
    operators: ['<', '<=', '>', '>='],
  },
];

export default function ChallengeCreatorModal({ open, onClose, onCreated }) {
  const [template, setTemplate] = useState('condition_guard');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState('medio');
  const [variableName, setVariableName] = useState('edad');
  const [threshold, setThreshold] = useState('18');
  const [initialOperator, setInitialOperator] = useState('>');
  const [expectedOperator, setExpectedOperator] = useState('>=');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const activeTemplate = TEMPLATES.find((t) => t.id === template) || TEMPLATES[0];

  const handleTemplateSelect = (nextId) => {
    setTemplate(nextId);
    const tpl = TEMPLATES.find((t) => t.id === nextId);
    if (tpl) {
      setVariableName(tpl.defaults.variableName);
      setThreshold(tpl.defaults.threshold);
      setInitialOperator(tpl.defaults.initialOperator);
      setExpectedOperator(tpl.defaults.expectedOperator);
    }
    setError(null);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setDifficulty('medio');
    handleTemplateSelect('condition_guard');
    setError(null);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError('Introduce un título y una descripción para el reto.');
      return;
    }
    const parsedThreshold = Number(threshold);
    if (Number.isNaN(parsedThreshold)) {
      setError('El umbral debe ser un número válido.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createCustomChallenge({
        template,
        title: title.trim(),
        description: description.trim(),
        difficulty,
        variableName: variableName.trim() || activeTemplate.defaults.variableName,
        threshold: parsedThreshold,
        initialOperator,
        expectedOperator,
      });
      resetForm();
      onCreated?.(res?.challenge || res);
      onClose?.();
    } catch (err) {
      setError(err.message || 'No se pudo crear el reto personalizado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title="Crear Reto Personalizado en C"
      subtitle="Genera al instante un reto jugable con bloques, código C y tests automáticos."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} loading={submitting}>
            <Plus className="h-3.5 w-3.5" />
            Publicar Reto
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Template selector */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-300">
            Plantilla pedagógica
          </label>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {TEMPLATES.map((tpl) => {
              const selected = tpl.id === template;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateSelect(tpl.id)}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                    selected
                      ? 'border-indigo-400/70 bg-indigo-500/15 text-white'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Sparkles
                      className={`h-3.5 w-3.5 ${selected ? 'text-indigo-300' : 'text-slate-500'}`}
                    />
                    {tpl.name}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">{tpl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title & Difficulty */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Título del reto
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Control de Temperatura Crítica"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">Dificultad</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs text-white focus:border-indigo-400 focus:outline-none"
            >
              <option value="facil">Fácil</option>
              <option value="medio">Medio</option>
              <option value="dificil">Difícil</option>
            </select>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Enunciado para el alumno
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe el caso límite que el alumno debe corregir..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
            required
          />
        </div>

        {/* Variable, Threshold & Operators */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Variable C principal
            </label>
            <input
              type="text"
              value={variableName}
              onChange={(e) => setVariableName(e.target.value)}
              placeholder="edad"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 font-mono text-xs text-cyan-200 placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Umbral / Límite numérico
            </label>
            <input
              type="number"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 font-mono text-xs text-cyan-200 focus:border-indigo-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Operador inicial (con error)
            </label>
            <select
              value={initialOperator}
              onChange={(e) => setInitialOperator(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 font-mono text-xs text-amber-300 focus:border-indigo-400 focus:outline-none"
            >
              {activeTemplate.operators.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Operador esperado (solución)
            </label>
            <select
              value={expectedOperator}
              onChange={(e) => setExpectedOperator(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 font-mono text-xs text-emerald-300 focus:border-indigo-400 focus:outline-none"
            >
              {activeTemplate.operators.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>
    </Modal>
  );
}
