import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  Layers,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import LanguagePicker from '../ui/LanguagePicker';
import Modal from '../ui/Modal';
import { Field, ModeBadge, ModePicker } from './ExerciseModals';
import { fieldClass } from './fieldStyles';
import { BLOCK_CATEGORY_STYLE, normalizeOption } from '../../utils/formatters';
import { getLanguageMeta, highlightCode } from '../../utils/languages';
import { t as tr } from '../../i18n';

const PLACEHOLDER_RE = /\{\{([a-zA-Z_][a-zA-Z0-9_]*)\}\}/g;
const CATEGORIES = ['init', 'condition', 'loop', 'action', 'output'];

const DEFAULT_WRAPPERS = {
  c: {
    top: '#include <stdio.h>\n\nint main() {',
    bottom: '}',
    bodyIndent: 1,
  },
  java: {
    top: 'public class Main {\n    public static void main(String[] args) {',
    bottom: '    }\n}',
    bodyIndent: 2,
  },
  python: {
    top: 'def resolver():',
    bottom: '',
    bodyIndent: 1,
  },
};

const QUICK_OPTION_SETS = [
  { label: '= / == / !=', value: '=, ==, !=, >=' },
  { label: '< / <= / >', value: '<, <=, >, >=' },
  { label: '+= / -= / =', value: '+=, -=, =' },
  { label: '0 / 1 / -1', value: '0, 1, -1' },
];

let uidCounter = 1;
function nextLocalId() {
  uidCounter += 1;
  return `blk_${Date.now().toString(36)}_${uidCounter}`;
}

function extractPlaceholders(text) {
  const seen = new Set();
  const keys = [];
  const str = String(text || '');
  let match;
  PLACEHOLDER_RE.lastIndex = 0;
  while ((match = PLACEHOLDER_RE.exec(str)) !== null) {
    const key = match[1];
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function parseOptionsText(text) {
  const raw = String(text || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(raw)].slice(0, 8);
}

function suggestOptionsForLine(code) {
  const lower = String(code || '').toLowerCase();
  if (/\b(if|elif|while)\b/.test(lower)) return '=, ==, !=, >=';
  if (/\bfor\b/.test(lower)) return '<, <=, >, !=';
  if (/\breturn\b/.test(lower)) return '0, 1, resultado';
  return '0, 1, 2';
}

function createFieldDraft(optionsText = '=, ==, !=', correct, initial, hint = '', explanation = '') {
  const opts = parseOptionsText(optionsText);
  const safeCorrect = opts.includes(correct) ? correct : opts[0] || '';
  const safeInitial = opts.includes(initial)
    ? initial
    : opts.find((o) => o !== safeCorrect) ?? safeCorrect;
  return {
    optionsText,
    correct: safeCorrect,
    initial: safeInitial,
    hint,
    explanation,
  };
}

function createEmptyBlock(overrides = {}) {
  return {
    uid: nextLocalId(),
    category: 'action',
    indent: 0,
    code: '',
    label: '',
    fields: {},
    ...overrides,
  };
}

function getBodyIndent(language, wrapperTop) {
  if (!String(wrapperTop || '').trim()) return 0;
  return DEFAULT_WRAPPERS[language]?.bodyIndent ?? 1;
}

function isDefaultWrapper(top, bottom) {
  return Object.values(DEFAULT_WRAPPERS).some(
    (w) => w.top === top && w.bottom === bottom
  );
}

function makePreset(presetId, currentLanguage = 'c') {
  if (presetId === 'c_ifelse') {
    return {
      mode: 'correction',
      language: 'c',
      title: 'Control de temperatura',
      subtitle: 'Corrige la condición del sensor térmico en C',
      concept: 'Condicionales if / else',
      difficulty: 'Básico',
      description:
        'El sensor debe devolver "ALERTA" cuando la temperatura sea mayor o igual que 30 grados, y "NORMAL" en cualquier otro caso. Ahora mismo siempre salta la alerta.',
      goalSummary:
        'Sustituye el operador de asignación por el comparador adecuado y comprueba los mensajes de cada rama.',
      cWrapperTop: '#include <stdio.h>\n\nconst char* comprobar_temp(int temp) {',
      cWrapperBottom: '}',
      blocks: [
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: 'if (temp {{op}} 30) {',
          label: 'Si temp {{op}} 30 entonces {',
          fields: {
            op: createFieldDraft(
              '=, ==, >=, <',
              '>=',
              '=',
              'Recuerda: un solo "=" asigna un valor en lugar de comparar. Además, 30 también activa la alerta.'
            ),
          },
        }),
        createEmptyBlock({
          category: 'output',
          indent: 1,
          code: 'return {{msgAlto}};',
          label: 'Devolver {{msgAlto}}',
          fields: {
            msgAlto: createFieldDraft(
              '"ALERTA", "NORMAL"',
              '"ALERTA"',
              '"NORMAL"',
              'Piensa qué mensaje corresponde cuando se supera o iguala el límite de 30 grados.'
            ),
          },
        }),
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: '} else {',
          label: '} Si no {',
          fields: {},
        }),
        createEmptyBlock({
          category: 'output',
          indent: 1,
          code: 'return "NORMAL";',
          label: 'Devolver "NORMAL"',
          fields: {},
        }),
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: '}',
          label: '}',
          fields: {},
        }),
      ],
    };
  }

  if (presetId === 'py_loop') {
    return {
      mode: 'learning',
      language: 'python',
      title: 'Contar aprobados',
      subtitle: 'Recorre una lista de notas y cuenta los aprobados',
      concept: 'Bucles for y condicionales',
      difficulty: 'Básico',
      description:
        'Completa la función para contar cuántas notas de la lista son iguales o superiores a 5 y devolver el total.',
      goalSummary:
        'Inicializa el contador, configura la condición de aprobado y actualiza el total en cada vuelta.',
      cWrapperTop: 'def contar_aprobados(notas):',
      cWrapperBottom: '',
      blocks: [
        createEmptyBlock({
          category: 'init',
          indent: 0,
          code: 'total = {{ini}}',
          label: 'Iniciar contador total = {{ini}}',
          fields: {
            ini: createFieldDraft(
              '0, 1, 5',
              '0',
              '1',
              'Antes de revisar ninguna nota, ¿cuántos aprobados llevamos contados?'
            ),
          },
        }),
        createEmptyBlock({
          category: 'loop',
          indent: 0,
          code: 'for nota in notas:',
          label: 'Para cada nota en notas:',
          fields: {},
        }),
        createEmptyBlock({
          category: 'condition',
          indent: 1,
          code: 'if nota {{cmp}} 5:',
          label: 'Si nota {{cmp}} 5:',
          fields: {
            cmp: createFieldDraft(
              '>, >=, ==, <',
              '>=',
              '>',
              'Si un alumno saca exactamente un 5, ¿está aprobado?'
            ),
          },
        }),
        createEmptyBlock({
          category: 'action',
          indent: 2,
          code: 'total {{acc}} 1',
          label: 'Actualizar contador: total {{acc}} 1',
          fields: {
            acc: createFieldDraft(
              '+=, =, -=',
              '+=',
              '=',
              'Queremos sumar 1 al valor que ya tenía total, no sobrescribirlo.'
            ),
          },
        }),
        createEmptyBlock({
          category: 'output',
          indent: 0,
          code: 'return total',
          label: 'Devolver total',
          fields: {},
        }),
      ],
    };
  }

  if (presetId === 'java_cond') {
    return {
      mode: 'correction',
      language: 'java',
      title: 'Descuento en tienda',
      subtitle: 'Aplica un 10% de descuento a pedidos desde 100 €',
      concept: 'Condicionales en Java',
      difficulty: 'Intermedio',
      description:
        'El método debe aplicar un 10% de descuento (multiplicar por 0.9) si el importe total es de 100 € o más. Corrige la condición y el cálculo.',
      goalSummary:
        'Asegúrate de incluir el importe exacto de 100 € y devolver el precio rebajado.',
      cWrapperTop: 'public class Main {\n    public static double aplicarDescuento(double total) {',
      cWrapperBottom: '    }\n}',
      blocks: [
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: 'if (total {{op}} 100) {',
          label: 'Si total {{op}} 100 entonces {',
          fields: {
            op: createFieldDraft(
              '>=, >, ==, <=',
              '>=',
              '>',
              'Comprueba qué ocurre cuando el pedido cuesta exactamente 100 €.'
            ),
          },
        }),
        createEmptyBlock({
          category: 'output',
          indent: 1,
          code: 'return total * {{factor}};',
          label: 'Devolver total * {{factor}}',
          fields: {
            factor: createFieldDraft(
              '0.9, 0.1, 1.1',
              '0.9',
              '0.1',
              'Si descuentas un 10%, ¿qué porcentaje del precio original paga el cliente?'
            ),
          },
        }),
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: '} else {',
          label: '} Si no {',
          fields: {},
        }),
        createEmptyBlock({
          category: 'output',
          indent: 1,
          code: 'return total;',
          label: 'Devolver total sin descuento',
          fields: {},
        }),
        createEmptyBlock({
          category: 'condition',
          indent: 0,
          code: '}',
          label: '}',
          fields: {},
        }),
      ],
    };
  }

  // Plantilla vacía (en el lenguaje elegido)
  const w = DEFAULT_WRAPPERS[currentLanguage] || DEFAULT_WRAPPERS.c;
  const starterCode =
    currentLanguage === 'python'
      ? 'resultado = {{valor}}'
      : 'int resultado = {{valor}};';
  const starterReturn = currentLanguage === 'python' ? 'return resultado' : 'return resultado;';
  return {
    mode: 'learning',
    language: currentLanguage,
    title: '',
    subtitle: '',
    concept: '',
    difficulty: 'Básico',
    description: '',
    goalSummary: '',
    cWrapperTop: w.top,
    cWrapperBottom: w.bottom,
    blocks: [
      createEmptyBlock({
        category: 'init',
        indent: 0,
        code: starterCode,
        label: '',
        fields: {
          valor: createFieldDraft('0, 1, 10', '0', '1', ''),
        },
      }),
      createEmptyBlock({
        category: 'output',
        indent: 0,
        code: starterReturn,
        label: '',
        fields: {},
      }),
    ],
  };
}

function hydrateFromExercise(exercise) {
  const language = ['c', 'java', 'python'].includes(exercise.language) ? exercise.language : 'c';
  const rawBlocks = Array.isArray(exercise.initialBlocks) ? exercise.initialBlocks : [];
  const solution = exercise.evalSpec?.solution || {};
  const hints = exercise.evalSpec?.hints || {};

  // Presentar los bloques en el orden lógico de la solución cuando exista
  const byId = new Map(rawBlocks.map((b) => [b.id, b]));
  const orderedIds = Array.isArray(solution.order) && solution.order.length > 0
    ? [
        ...solution.order.filter((id) => byId.has(id)),
        ...rawBlocks.map((b) => b.id).filter((id) => !solution.order.includes(id)),
      ]
    : rawBlocks.map((b) => b.id);

  const blocks = orderedIds.map((id) => {
    const b = byId.get(id);
    const trimmedCode = String(b.cTemplate || '').trim();
    const labelText = String(b.label || '').trim();
    const rawFields = b.fields && typeof b.fields === 'object' ? b.fields : {};
    const fieldDrafts = {};

    const keys = extractPlaceholders(trimmedCode);
    for (const key of keys) {
      const f = Array.isArray(rawFields)
        ? rawFields.find((item) => (item.key || item.name) === key)
        : rawFields[key];
      const opts = (f?.options || []).map((o) => normalizeOption(o).value).filter(Boolean);
      const solVal = solution.fields?.[b.id]?.[key];
      const initVal = f?.value !== undefined ? String(f.value) : opts[0] || '';
      const mergedOpts = [...new Set([...opts, solVal, initVal].filter((v) => v !== undefined && v !== ''))];
      const optionsText = mergedOpts.length >= 2 ? mergedOpts.join(', ') : suggestOptionsForLine(trimmedCode);
      const hintObj = hints?.[b.id]?.[key] || {};
      fieldDrafts[key] = createFieldDraft(
        optionsText,
        solVal !== undefined ? String(solVal) : mergedOpts[0],
        initVal,
        hintObj.hint || '',
        hintObj.explanation || ''
      );
    }

    return {
      uid: nextLocalId(),
      category: CATEGORIES.includes(b.category) ? b.category : 'action',
      indent: Math.min(Math.max(Number(b.indent) || 0, 0), 3),
      code: trimmedCode,
      label: labelText === trimmedCode ? '' : labelText,
      fields: fieldDrafts,
    };
  });

  return {
    mode: exercise.mode === 'learning' ? 'learning' : 'correction',
    language,
    title: exercise.title || '',
    subtitle: exercise.subtitle || '',
    concept: exercise.concept || '',
    difficulty: ['Básico', 'Intermedio', 'Avanzado'].includes(exercise.difficulty)
      ? exercise.difficulty
      : 'Intermedio',
    description: exercise.description || '',
    goalSummary: exercise.goalSummary || '',
    cWrapperTop: exercise.cWrapperTop ?? DEFAULT_WRAPPERS[language].top,
    cWrapperBottom: exercise.cWrapperBottom ?? DEFAULT_WRAPPERS[language].bottom,
    blocks: blocks.length ? blocks : [createEmptyBlock()],
  };
}

/** Construye el payload exacto `ai_blocks` y devuelve errores de validación si los hay. */
function compileExerciseDraft(draft) {
  const errors = [];
  const title = draft.title.trim();
  const description = draft.description.trim();
  const concept = draft.concept.trim() || tr('Programación en {0}', [getLanguageMeta(draft.language).name]);
  const subtitle =
    draft.subtitle.trim() ||
    (draft.mode === 'learning' ? tr('Construye el programa con bloques') : tr('Encuentra y corrige los errores'));
  const goalSummary = draft.goalSummary.trim() || tr('Configura los bloques para resolver el enunciado.');

  if (title.length < 3) errors.push(tr('El título debe tener al menos 3 caracteres.'));
  if (description.length < 5) errors.push(tr('El enunciado debe tener al menos 5 caracteres.'));
  if (!draft.blocks.length) errors.push(tr('Añade al menos un bloque de código.'));

  const bodyIndent = getBodyIndent(draft.language, draft.cWrapperTop);
  const initialBlocks = [];
  const solutionOrder = [];
  const solutionFields = {};
  const hints = {};
  let totalFields = 0;
  let differsFromSolution = false;

  draft.blocks.forEach((b, idx) => {
    const blockId = `b${idx + 1}`;
    const code = String(b.code || '').trim();
    if (!code) {
      errors.push(tr('El bloque #{0} no puede tener la línea de código vacía.', [idx + 1]));
      return;
    }

    const keys = extractPlaceholders(code);
    const pad = '    '.repeat((Number(b.indent) || 0) + bodyIndent);
    const fieldsObj = {};
    const customLabel = String(b.label || '').trim();

    if (customLabel) {
      const missingInLabel = keys.filter((k) => !customLabel.includes(`{{${k}}}`));
      if (missingInLabel.length) {
        errors.push(
          tr('En el bloque #{0}, la etiqueta legible debe incluir: {1}', [
            idx + 1,
            missingInLabel.map((k) => `{{${k}}}`).join(', '),
          ])
        );
      }
    }

    keys.forEach((key) => {
      totalFields += 1;
      const cfg = b.fields?.[key] || createFieldDraft();
      const opts = parseOptionsText(cfg.optionsText);
      if (opts.length < 2) {
        errors.push(tr('El hueco "{{{0}}}" del bloque #{1} necesita al menos 2 opciones.', [key, idx + 1]));
      }
      const correct = opts.includes(cfg.correct) ? cfg.correct : opts[0] || '';
      const initial = opts.includes(cfg.initial) ? cfg.initial : opts[0] || '';
      if (initial !== correct) differsFromSolution = true;

      fieldsObj[key] = {
        value: initial,
        options: opts.map((o) => ({ value: o, label: o })),
      };
      if (!solutionFields[blockId]) solutionFields[blockId] = {};
      solutionFields[blockId][key] = correct;

      const hintText = String(cfg.hint || '').trim();
      const explanationText = String(cfg.explanation || '').trim();
      if (hintText || explanationText) {
        if (!hints[blockId]) hints[blockId] = {};
        hints[blockId][key] = {
          ...(hintText ? { hint: hintText } : {}),
          ...(explanationText ? { explanation: explanationText } : {}),
        };
      }
    });

    solutionOrder.push(blockId);
    initialBlocks.push({
      id: blockId,
      category: CATEGORIES.includes(b.category) ? b.category : 'action',
      indent: Math.min(Math.max(Number(b.indent) || 0, 0), 3),
      editable: keys.length > 0,
      label: customLabel || code,
      cTemplate: `${pad}${code}`,
      fields: fieldsObj,
    });
  });

  if (draft.blocks.length > 0 && totalFields === 0 && draft.blocks.length < 2) {
    errors.push(tr('Añade al menos un hueco ({{hueco}}) o varios bloques para que el alumno pueda resolver el ejercicio.'));
  }

  const payload = {
    mode: draft.mode,
    language: draft.language,
    title,
    subtitle,
    concept,
    difficulty: draft.difficulty,
    description,
    goalSummary,
    cWrapperTop: draft.cWrapperTop,
    cWrapperBottom: draft.cWrapperBottom,
    initialBlocks,
    evalSpec: {
      templateType: 'ai_blocks',
      solution: {
        order: solutionOrder,
        fields: solutionFields,
      },
      hints,
    },
  };

  return {
    payload,
    errors,
    stats: {
      blockCount: initialBlocks.length,
      fieldCount: totalFields,
      differsFromSolution,
    },
  };
}

function renderStudentPreviewLine(template, fields, previewValues, onPreviewChange, blockId) {
  const parts = String(template || '').split(/(\{\{[a-zA-Z_][a-zA-Z0-9_]*\}\})/g);
  return parts.map((part, idx) => {
    const m = part.match(/^\{\{([a-zA-Z_][a-zA-Z0-9_]*)\}\}$/);
    if (!m) return <span key={idx}>{part}</span>;
    const key = m[1];
    const field = fields?.[key];
    const opts = field?.options || [];
    const current = previewValues?.[`${blockId}:${key}`] ?? field?.value ?? '';
    if (!opts.length) {
      return (
        <span
          key={idx}
          className="mx-1 inline-flex items-center rounded-md border border-indigo-400/50 bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-200"
        >
          {`{{${key}}}`}
        </span>
      );
    }
    return (
      <select
        key={idx}
        value={current}
        aria-label={key}
        onChange={(e) => onPreviewChange?.(`${blockId}:${key}`, e.target.value)}
        className="mx-1 inline-block cursor-pointer rounded-md border border-indigo-400/50 bg-indigo-950/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-100 outline-none focus:border-indigo-300"
      >
        {opts.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-slate-900 text-slate-100">
            {opt.label}
          </option>
        ))}
      </select>
    );
  });
}

function LivePreviewPane({ draft, compiled, compact = false }) {
  const [previewTab, setPreviewTab] = useState('both');
  const [previewValues, setPreviewValues] = useState({});
  const langMeta = getLanguageMeta(draft.language);

  const handlePreviewChange = (compositeKey, val) => {
    setPreviewValues((prev) => ({ ...prev, [compositeKey]: val }));
  };

  const hasPreviewEdits = Object.keys(previewValues).length > 0;

  const solutionCode = useMemo(() => {
    const { payload } = compiled;
    const byId = new Map(payload.initialBlocks.map((b) => [b.id, b]));
    const bodyLines = payload.evalSpec.solution.order.map((id) => {
      const blk = byId.get(id);
      if (!blk) return '';
      return String(blk.cTemplate || '').replace(PLACEHOLDER_RE, (_, k) => payload.evalSpec.solution.fields[id]?.[k] ?? '');
    });
    const parts = [];
    if (String(payload.cWrapperTop || '').trim()) parts.push(payload.cWrapperTop);
    parts.push(...bodyLines);
    if (String(payload.cWrapperBottom || '').trim()) parts.push(payload.cWrapperBottom);
    return parts.join('\n');
  }, [compiled]);

  const highlightedLines = useMemo(
    () =>
      solutionCode.split('\n').map((line, i) => ({
        num: i + 1,
        html: highlightCode(line, langMeta.id),
      })),
    [solutionCode, langMeta.id]
  );

  const showBlocks = !compact || previewTab === 'both' || previewTab === 'blocks';
  const showSolution = !compact || previewTab === 'both' || previewTab === 'solution';

  const blocksCard = showBlocks && (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Layers className="h-3.5 w-3.5 text-cyan-300" />
          {tr('Bloques iniciales (vista alumno)')}
        </span>
        <div className="flex items-center gap-1.5">
          {hasPreviewEdits && (
            <button
              type="button"
              onClick={() => setPreviewValues({})}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-2.5 w-2.5" /> {tr('Reiniciar')}
            </button>
          )}
          <Badge tone="slate">{compiled.stats.blockCount} {tr('bloques')}</Badge>
        </div>
      </div>
      {compiled.payload.initialBlocks.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500">{tr('Añade bloques para previsualizar el ejercicio.')}</p>
      ) : (
        <div className="space-y-1.5">
          {compiled.payload.initialBlocks.map((blk, i) => {
            const cat = BLOCK_CATEGORY_STYLE[blk.category] || BLOCK_CATEGORY_STYLE.action;
            return (
              <div
                key={blk.id}
                style={{ marginLeft: `${(blk.indent || 0) * 14}px` }}
                className={`flex items-center gap-2 rounded-lg border border-slate-800/90 border-l-4 px-2.5 py-1.5 font-mono text-xs text-slate-100 ${cat.border} ${cat.bg}`}
              >
                <span className="w-4 shrink-0 text-[10px] text-slate-500">{i + 1}</span>
                <div className="min-w-0 flex-1 flex-wrap leading-relaxed">
                  {renderStudentPreviewLine(blk.label, blk.fields, previewValues, handlePreviewChange, blk.id)}
                </div>
                <span className={`hidden shrink-0 rounded border px-1 py-0.5 text-[9px] font-bold sm:inline-block ${cat.badge}`}>
                  {cat.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const solutionCard = showSolution && (
    <div className="rounded-xl border border-emerald-500/25 bg-slate-950/85 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
          <Code2 className="h-3.5 w-3.5" />
          {tr('Código solución final')} ({langMeta.name})
        </span>
        <span className="font-mono text-[10px] text-slate-500">{langMeta.label}</span>
      </div>
      <div className="max-h-72 overflow-auto font-mono text-xs leading-6">
        {highlightedLines.map((line) => (
          <div key={line.num} className="flex items-baseline gap-3">
            <span className="w-5 shrink-0 select-none text-right text-[10px] text-slate-600">{line.num}</span>
            <pre className="m-0 flex-1 whitespace-pre">
              <code className={`hljs language-${langMeta.hljs}`} dangerouslySetInnerHTML={{ __html: line.html }} />
            </pre>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {compact && (
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <Eye className="h-3.5 w-3.5 text-indigo-300" />
            {tr('Vista previa en vivo')}
          </span>
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5 text-[11px]">
            {[
              ['both', tr('Ambos')],
              ['blocks', tr('Bloques')],
              ['solution', tr('Solución')],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreviewTab(id)}
                className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
                  previewTab === id ? 'bg-indigo-500/25 text-indigo-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {compact ? (
        <div className="space-y-3">
          {blocksCard}
          {solutionCard}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {blocksCard}
          {solutionCard}
        </div>
      )}

      {compiled.stats.fieldCount > 0 && !compiled.stats.differsFromSolution && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {tr('Aviso: todos los huecos empiezan ya con la opción correcta. Cambia el valor inicial de al menos uno para que el alumno tenga que resolverlo.')}
          </span>
        </div>
      )}
    </div>
  );
}

export default function FreeExerciseModal({ open, exercise = null, onClose, onSaved }) {
  const isEditing = Boolean(exercise);
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState(() => (exercise ? hydrateFromExercise(exercise) : makePreset('blank', 'c')));
  const [wrappersOpen, setWrappersOpen] = useState(false);
  const [expandedFields, setExpandedFields] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const codeInputRefs = useRef({});

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStep(1);
    setExpandedFields({});
    if (exercise) {
      setDraft(hydrateFromExercise(exercise));
      setWrappersOpen(false);
    } else {
      setDraft(makePreset('blank', 'c'));
      setWrappersOpen(false);
    }
  }, [open, exercise]);

  const compiled = useMemo(() => compileExerciseDraft(draft), [draft]);

  const setMeta = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLanguageChange = (nextLang) => {
    setDraft((prev) => {
      const nextWrap = DEFAULT_WRAPPERS[nextLang] || DEFAULT_WRAPPERS.c;
      const shouldSwapWrap =
        !isEditing &&
        (isDefaultWrapper(prev.cWrapperTop, prev.cWrapperBottom) ||
          (!prev.cWrapperTop.trim() && !prev.cWrapperBottom.trim()));
      return {
        ...prev,
        language: nextLang,
        ...(shouldSwapWrap ? { cWrapperTop: nextWrap.top, cWrapperBottom: nextWrap.bottom } : {}),
      };
    });
  };

  const applyPreset = (presetId) => {
    const next = makePreset(presetId, draft.language);
    setDraft(next);
    setError(null);
    // Abrir el primer hueco del primer bloque editable para mostrar cómo se configura
    const firstEditable = next.blocks.find((b) => Object.keys(b.fields).length > 0);
    if (firstEditable) {
      const firstKey = Object.keys(firstEditable.fields)[0];
      setExpandedFields({ [`${firstEditable.uid}:${firstKey}`]: true });
    }
    if (presetId !== 'blank') setStep(2);
  };

  const updateBlock = (uid, updater) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.uid === uid ? (typeof updater === 'function' ? updater(b) : { ...b, ...updater }) : b)),
    }));
  };

  const handleCodeChange = (uid, nextCode) => {
    updateBlock(uid, (b) => {
      const keys = extractPlaceholders(nextCode);
      const nextFields = { ...b.fields };
      keys.forEach((k) => {
        if (!nextFields[k]) {
          nextFields[k] = createFieldDraft(suggestOptionsForLine(nextCode));
        }
      });
      return { ...b, code: nextCode, fields: nextFields };
    });
  };

  const insertPlaceholder = (block) => {
    const existingKeys = new Set(extractPlaceholders(block.code));
    let n = 1;
    let key = 'hueco1';
    while (existingKeys.has(key)) {
      n += 1;
      key = `hueco${n}`;
    }
    const token = `{{${key}}}`;
    const input = codeInputRefs.current[block.uid];
    const current = String(block.code || '');
    let nextCode;
    if (input && typeof input.selectionStart === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd ?? start;
      nextCode = `${current.slice(0, start)}${token}${current.slice(end)}`;
    } else {
      nextCode = current ? `${current} ${token}` : token;
    }

    updateBlock(block.uid, (b) => {
      const nextLabel = b.label.trim() ? `${b.label} ${token}` : b.label;
      return {
        ...b,
        code: nextCode,
        label: nextLabel,
        fields: {
          ...b.fields,
          [key]: createFieldDraft(suggestOptionsForLine(nextCode)),
        },
      };
    });

    setExpandedFields((prev) => ({ ...prev, [`${block.uid}:${key}`]: true }));
    requestAnimationFrame(() => {
      input?.focus();
    });
  };

  const updateField = (uid, key, patch) => {
    updateBlock(uid, (b) => {
      const cur = b.fields?.[key] || createFieldDraft();
      const next = { ...cur, ...patch };
      if ('optionsText' in patch) {
        const opts = parseOptionsText(next.optionsText);
        if (opts.length > 0) {
          if (!opts.includes(next.correct)) next.correct = opts[0];
          if (!opts.includes(next.initial)) next.initial = opts.find((o) => o !== next.correct) ?? opts[0];
        }
      }
      return { ...b, fields: { ...b.fields, [key]: next } };
    });
  };

  const addBlock = () => {
    const last = draft.blocks[draft.blocks.length - 1];
    const nextBlock = createEmptyBlock({
      indent: last ? last.indent : 0,
      category: 'action',
    });
    setDraft((prev) => ({ ...prev, blocks: [...prev.blocks, nextBlock] }));
  };

  const duplicateBlock = (index) => {
    const src = draft.blocks[index];
    if (!src) return;
    const copy = {
      ...src,
      uid: nextLocalId(),
      fields: Object.fromEntries(
        Object.entries(src.fields || {}).map(([k, v]) => [k, { ...v }])
      ),
    };
    setDraft((prev) => {
      const next = [...prev.blocks];
      next.splice(index + 1, 0, copy);
      return { ...prev, blocks: next };
    });
  };

  const moveBlock = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= draft.blocks.length) return;
    setDraft((prev) => {
      const next = [...prev.blocks];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, blocks: next };
    });
  };

  const removeBlock = (uid) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.length > 1 ? prev.blocks.filter((b) => b.uid !== uid) : prev.blocks,
    }));
  };

  const handleSave = async () => {
    if (compiled.errors.length > 0) {
      setError(compiled.errors[0]);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = isEditing
        ? await api.updateExercise(exercise.id, compiled.payload)
        : await api.createExercise(compiled.payload);
      onSaved(res.challenge);
    } catch (err) {
      const details = err.data?.details?.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(' · ');
      setError(details || err.message);
    } finally {
      setSaving(false);
    }
  };

  const langMeta = getLanguageMeta(draft.language);

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      maxWidth="max-w-6xl"
      title={isEditing ? tr('Editar ejercicio libre') : tr('Editor libre de ejercicios')}
      subtitle={tr('Crea bloques interactivos en C, Java o Python con huecos configurables, pistas y vista previa en vivo.')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Badge tone="cyan">{langMeta.name}</Badge>
            <span>
              {compiled.stats.blockCount} {tr('bloques')} · {compiled.stats.fieldCount} {tr('huecos')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              {tr('Cancelar')}
            </Button>
            {step > 1 && (
              <Button variant="secondary" size="sm" onClick={() => setStep((s) => s - 1)} disabled={saving}>
                {tr('Anterior')}
              </Button>
            )}
            {step < 3 ? (
              <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                {step === 1 ? tr('Siguiente: Bloques') : tr('Siguiente: Vista previa')}
              </Button>
            ) : (
              <Button size="sm" onClick={handleSave} loading={saving}>
                {isEditing ? tr('Guardar cambios') : tr('Guardar borrador')}
              </Button>
            )}
            {step < 3 && (
              <Button variant="success" size="sm" onClick={handleSave} loading={saving}>
                {isEditing ? tr('Guardar cambios') : tr('Guardar borrador')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Navegación por pasos + plantillas rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {[
              [1, tr('1. Metadatos')],
              [2, tr('2. Bloques ({0})', [draft.blocks.length])],
              [3, tr('3. Vista previa')],
            ].map(([num, label]) => (
              <button
                key={num}
                type="button"
                role="tab"
                aria-selected={step === num}
                onClick={() => setStep(num)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  step === num
                    ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-100'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!isEditing && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Wand2 className="h-3 w-3" /> {tr('Plantillas rápidas:')}
              </span>
              {[
                ['blank', tr('Plantilla vacía')],
                ['c_ifelse', tr('Ejemplo C: if/else')],
                ['py_loop', tr('Ejemplo Python: bucle')],
                ['java_cond', tr('Ejemplo Java: condición')],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPreset(id)}
                  className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-800 hover:text-white"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contenido desplazable */}
        <div className="max-h-[62vh] overflow-y-auto pr-1">
          {step === 1 && (
            <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
              <div className="space-y-4">
                <ModePicker value={draft.mode} onChange={(m) => setMeta('mode', m)} />
                <LanguagePicker value={draft.language} onChange={handleLanguageChange} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={tr('Título')}>
                    <input
                      className={fieldClass}
                      value={draft.title}
                      onChange={(e) => setMeta('title', e.target.value)}
                      placeholder={tr('Ej.: Control de temperatura')}
                      maxLength={120}
                    />
                  </Field>
                  <Field label={tr('Concepto')}>
                    <input
                      className={fieldClass}
                      value={draft.concept}
                      onChange={(e) => setMeta('concept', e.target.value)}
                      placeholder={tr('Ej.: Condicionales if / else')}
                      maxLength={100}
                    />
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={tr('Dificultad')}>
                    <select
                      className={fieldClass}
                      value={draft.difficulty}
                      onChange={(e) => setMeta('difficulty', e.target.value)}
                    >
                      <option value="Básico">{tr('Básico')}</option>
                      <option value="Intermedio">{tr('Intermedio')}</option>
                      <option value="Avanzado">{tr('Avanzado')}</option>
                    </select>
                  </Field>
                  <Field label={tr('Subtítulo (opcional)')}>
                    <input
                      className={fieldClass}
                      value={draft.subtitle}
                      onChange={(e) => setMeta('subtitle', e.target.value)}
                      placeholder={tr('Ej.: Corrige la condición en C')}
                      maxLength={180}
                    />
                  </Field>
                </div>

                <Field label={tr('Enunciado')}>
                  <textarea
                    className={`${fieldClass} min-h-[84px]`}
                    value={draft.description}
                    onChange={(e) => setMeta('description', e.target.value)}
                    placeholder={tr('Explica al alumno qué problema debe resolver el programa...')}
                    maxLength={1000}
                  />
                </Field>

                <Field
                  label={tr('Resumen del objetivo (opcional)')}
                  hint={tr('Frase corta destacada sobre el editor de bloques sin revelar la solución.')}
                >
                  <input
                    className={fieldClass}
                    value={draft.goalSummary}
                    onChange={(e) => setMeta('goalSummary', e.target.value)}
                    placeholder={tr('Ej.: Ajusta el operador y la rama else para cubrir todos los casos.')}
                    maxLength={500}
                  />
                </Field>

                {/* Cabecera / cierre colapsable */}
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/50">
                  <button
                    type="button"
                    onClick={() => setWrappersOpen((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    <span className="flex items-center gap-2">
                      {wrappersOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      {tr('Cabecera y cierre del código (wrapper)')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{langMeta.name}</span>
                  </button>
                  {wrappersOpen && (
                    <div className="space-y-3 border-t border-slate-800/80 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-400">
                          {tr('Líneas fijas que envuelven los bloques del alumno (firma de función, clase o imports).')}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const w = DEFAULT_WRAPPERS[draft.language] || DEFAULT_WRAPPERS.c;
                            setDraft((prev) => ({ ...prev, cWrapperTop: w.top, cWrapperBottom: w.bottom }));
                          }}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3 w-3" /> {tr('Restaurar')}
                        </button>
                      </div>
                      <Field label={tr('Cabecera (wrapper superior)')}>
                        <textarea
                          className={`${fieldClass} min-h-[68px] font-mono text-xs`}
                          value={draft.cWrapperTop}
                          onChange={(e) => setMeta('cWrapperTop', e.target.value)}
                          spellCheck={false}
                        />
                      </Field>
                      <Field label={tr('Cierre (wrapper inferior)')}>
                        <textarea
                          className={`${fieldClass} min-h-[52px] font-mono text-xs`}
                          value={draft.cWrapperBottom}
                          onChange={(e) => setMeta('cWrapperBottom', e.target.value)}
                          placeholder={draft.language === 'python' ? tr('(Vacío en Python)') : '}'}
                          spellCheck={false}
                        />
                      </Field>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:sticky lg:top-0">
                <LivePreviewPane draft={draft} compiled={compiled} compact />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">{tr('Constructor visual de bloques')}</h4>
                    <p className="text-[11px] text-slate-400">
                      {tr('Escribe cada línea en orden correcto y pulsa «+ Insertar hueco» donde quieras crear un desplegable para el alumno.')}
                    </p>
                  </div>
                  <Button size="xs" onClick={addBlock}>
                    <Plus className="h-3.5 w-3.5" /> {tr('Añadir bloque')}
                  </Button>
                </div>

                {draft.blocks.map((block, idx) => {
                  const cat = BLOCK_CATEGORY_STYLE[block.category] || BLOCK_CATEGORY_STYLE.action;
                  const keys = extractPlaceholders(block.code);

                  return (
                    <div
                      key={block.uid}
                      className={`rounded-xl border border-slate-800/90 border-l-4 bg-slate-900/60 p-3 space-y-2.5 ${cat.border}`}
                    >
                      {/* Cabecera de controles del bloque */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-5 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-[11px] font-bold text-slate-300">
                          #{idx + 1}
                        </span>

                        <select
                          aria-label={tr('Categoría del bloque')}
                          value={block.category}
                          onChange={(e) => updateBlock(block.uid, { category: e.target.value })}
                          className="rounded-lg border border-slate-700/80 bg-slate-950/70 px-2 py-1 text-xs font-semibold text-slate-200 outline-none focus:border-indigo-400/70"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {BLOCK_CATEGORY_STYLE[c].label}
                            </option>
                          ))}
                        </select>

                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 px-1.5 py-0.5 text-[11px] text-slate-300">
                          <span className="text-slate-500">{tr('Sangría')}</span>
                          {[0, 1, 2, 3].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => updateBlock(block.uid, { indent: lvl })}
                              className={`h-5 w-5 cursor-pointer rounded font-mono text-[11px] font-semibold transition ${
                                block.indent === lvl
                                  ? 'bg-indigo-500 text-slate-950'
                                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                              }`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>

                        <div className="ml-auto flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, -1)}
                            disabled={idx === 0}
                            title={tr('Subir bloque')}
                            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, 1)}
                            disabled={idx === draft.blocks.length - 1}
                            title={tr('Bajar bloque')}
                            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateBlock(idx)}
                            title={tr('Duplicar bloque')}
                            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBlock(block.uid)}
                            disabled={draft.blocks.length <= 1}
                            title={tr('Eliminar bloque')}
                            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Plantilla de código + botón insertar hueco */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-slate-300">
                            {tr('Línea de código ({0})', [langMeta.name])}
                          </label>
                          <button
                            type="button"
                            onClick={() => insertPlaceholder(block)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
                          >
                            <Plus className="h-3 w-3" /> {tr('Insertar hueco ({{hueco}})')}
                          </button>
                        </div>
                        <input
                          ref={(el) => {
                            if (el) codeInputRefs.current[block.uid] = el;
                            else delete codeInputRefs.current[block.uid];
                          }}
                          className={`${fieldClass} font-mono text-xs`}
                          value={block.code}
                          onChange={(e) => handleCodeChange(block.uid, e.target.value)}
                          placeholder={
                            draft.language === 'python'
                              ? 'if x {{op}} 10:'
                              : 'if (x {{op}} 10) {'
                          }
                          spellCheck={false}
                        />
                      </div>

                      {/* Etiqueta legible opcional */}
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-400">
                          {tr('Etiqueta legible para el alumno (opcional)')}
                        </label>
                        <input
                          className={`${fieldClass} py-1.5 text-xs`}
                          value={block.label}
                          onChange={(e) => updateBlock(block.uid, { label: e.target.value })}
                          placeholder={block.code || tr('Si se deja vacía, se mostrará la línea de código')}
                        />
                      </div>

                      {/* Configuración de huecos detectados */}
                      {keys.length > 0 && (
                        <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-200">
                            <SlidersHorizontal className="h-3 w-3" />
                            {tr('Huecos editables en este bloque ({0})', [keys.length])}
                          </div>
                          {keys.map((key) => {
                            const cfg = block.fields?.[key] || createFieldDraft();
                            const opts = parseOptionsText(cfg.optionsText);
                            const panelKey = `${block.uid}:${key}`;
                            const isOpen = expandedFields[panelKey] ?? true;
                            const sameAsSolution = cfg.initial === cfg.correct;

                            return (
                              <div
                                key={key}
                                className="rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedFields((prev) => ({ ...prev, [panelKey]: !isOpen }))
                                  }
                                  className="flex w-full cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-left text-xs hover:bg-slate-900/70"
                                >
                                  {isOpen ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                  )}
                                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-200">
                                    {`{{${key}}}`}
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    {tr('Correcta:')} <strong className="font-mono text-emerald-300">{cfg.correct || '—'}</strong>
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    · {tr('Inicial:')} <strong className="font-mono text-amber-200">{cfg.initial || '—'}</strong>
                                  </span>
                                  {opts.length < 2 && (
                                    <Badge tone="rose" className="ml-auto">
                                      {tr('Mín. 2 opciones')}
                                    </Badge>
                                  )}
                                  {opts.length >= 2 && sameAsSolution && (
                                    <Badge tone="amber" className="ml-auto">
                                      {tr('Empieza resuelto')}
                                    </Badge>
                                  )}
                                </button>

                                {isOpen && (
                                  <div className="space-y-2.5 border-t border-slate-800/80 px-3 py-2.5">
                                    <div>
                                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                                        <span className="text-[11px] font-semibold text-slate-300">
                                          {tr('Opciones del selector (separadas por coma)')}
                                        </span>
                                        <div className="flex flex-wrap gap-1">
                                          {QUICK_OPTION_SETS.map((q) => (
                                            <button
                                              key={q.label}
                                              type="button"
                                              onClick={() => updateField(block.uid, key, { optionsText: q.value })}
                                              className="cursor-pointer rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:border-indigo-500/40 hover:text-indigo-200"
                                            >
                                              {q.label}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      <input
                                        className={`${fieldClass} py-1.5 font-mono text-xs`}
                                        value={cfg.optionsText}
                                        onChange={(e) => updateField(block.uid, key, { optionsText: e.target.value })}
                                        placeholder="=, ==, !=, >="
                                        spellCheck={false}
                                      />
                                    </div>

                                    <div className="grid gap-2.5 sm:grid-cols-2">
                                      <label className="block">
                                        <span className="mb-1 block text-[11px] font-semibold text-emerald-300">
                                          {tr('Opción correcta')}
                                        </span>
                                        <select
                                          className={`${fieldClass} py-1.5 font-mono text-xs`}
                                          value={cfg.correct}
                                          onChange={(e) => updateField(block.uid, key, { correct: e.target.value })}
                                          disabled={opts.length === 0}
                                        >
                                          {opts.map((o) => (
                                            <option key={o} value={o}>
                                              {o}
                                            </option>
                                          ))}
                                        </select>
                                      </label>

                                      <label className="block">
                                        <span className="mb-1 block text-[11px] font-semibold text-amber-200">
                                          {tr('Valor inicial (lo que ve el alumno)')}
                                        </span>
                                        <select
                                          className={`${fieldClass} py-1.5 font-mono text-xs`}
                                          value={cfg.initial}
                                          onChange={(e) => updateField(block.uid, key, { initial: e.target.value })}
                                          disabled={opts.length === 0}
                                        >
                                          {opts.map((o) => (
                                            <option key={o} value={o}>
                                              {o}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    </div>

                                    <label className="block">
                                      <span className="mb-1 block text-[11px] font-medium text-slate-400">
                                        {tr('Pista si el alumno falla (opcional)')}
                                      </span>
                                      <input
                                        className={`${fieldClass} py-1.5 text-xs`}
                                        value={cfg.hint}
                                        onChange={(e) => updateField(block.uid, key, { hint: e.target.value })}
                                        placeholder={tr('Ej.: Piensa si la condición debe incluir el límite exacto.')}
                                        maxLength={300}
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={addBlock}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-700 py-2.5 text-xs font-semibold text-slate-400 transition hover:border-indigo-400/60 hover:bg-indigo-500/5 hover:text-indigo-200"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr('Añadir otro bloque')}
                </button>
              </div>

              <div className="lg:sticky lg:top-0">
                <LivePreviewPane draft={draft} compiled={compiled} compact />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {/* Resumen de cabecera del ejercicio */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ModeBadge mode={draft.mode} />
                  <Badge tone="cyan">{langMeta.name}</Badge>
                  <Badge tone="slate">{compiled.payload.concept}</Badge>
                  <Badge tone="slate">{tr(draft.difficulty)}</Badge>
                </div>
                <h3 className="text-base font-bold text-white">
                  {compiled.payload.title || tr('Sin título todavía')}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  {compiled.payload.description || tr('Añade un enunciado en el paso 1.')}
                </p>
                {compiled.payload.goalSummary && (
                  <p className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3 py-2 text-xs text-indigo-200">
                    <strong>{tr('Objetivo:')}</strong> {compiled.payload.goalSummary}
                  </p>
                )}
              </div>

              {/* Estado de validación */}
              {compiled.errors.length > 0 ? (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-200">
                    <AlertCircle className="h-4 w-4" />
                    {tr('Revisa estos puntos antes de guardar:')}
                  </div>
                  <ul className="list-disc pl-5 text-xs text-rose-200/90 space-y-0.5">
                    {compiled.errors.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {tr('Ejercicio listo para guardar: {0} bloques y {1} huecos configurados.', [
                      compiled.stats.blockCount,
                      compiled.stats.fieldCount,
                    ])}
                  </span>
                </div>
              )}

              {/* Vista previa lado a lado */}
              <LivePreviewPane draft={draft} compiled={compiled} />
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
