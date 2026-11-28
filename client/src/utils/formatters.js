export const BEHAVIOR_META = {
  reasoning: {
    key: 'reasoning',
    label: 'Razonando',
    emoji: '🟢',
    shortLabel: '🟢 Razonando',
    description: 'Avanza con método, analiza resultados y revisa el código C.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-400',
    ringClass: 'ring-emerald-500/30',
  },
  stuck: {
    key: 'stuck',
    label: 'Atascado',
    emoji: '🟡',
    shortLabel: '🟡 Atascado',
    description: 'Repite el mismo error conceptual y necesita guía socrática.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400',
    ringClass: 'ring-amber-500/30',
  },
  guessing: {
    key: 'guessing',
    label: 'A voleo',
    emoji: '🔴',
    shortLabel: '🔴 A voleo',
    description: 'Envía múltiples intentos rápidos sin inspeccionar el código ni preguntar.',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dotClass: 'bg-rose-400',
    ringClass: 'ring-rose-500/30',
  },
};

export const PEDAGOGY_MODES = {
  socratic: {
    key: 'socratic',
    label: 'Socrático paso a paso',
    shortLabel: 'Socrático',
    description: 'Guía con preguntas breves que llevan al alumno a descubrir el error por sí mismo.',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    accent: 'indigo',
  },
  analogies: {
    key: 'analogies',
    label: 'Analogías visuales',
    shortLabel: 'Analogías',
    description: 'Explica los conceptos de C mediante metáforas cotidianas y ejemplos visuales.',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    accent: 'cyan',
  },
  c_memory: {
    key: 'c_memory',
    label: 'Enfoque memoria C',
    shortLabel: 'Memoria C',
    description: 'Conecta cada línea con direcciones de memoria, stack, índices y valores reales.',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    accent: 'violet',
  },
};

export const ERROR_TAG_META = {
  assignment_in_if: {
    label: 'Asignación en if (= vs ==)',
    short: '= vs ==',
    description: 'Usa = (asignar) en lugar de == (comparar) dentro de una condición.',
    color: 'rose',
  },
  wrong_comparator: {
    label: 'Comparador incorrecto',
    short: 'Comparador',
    description: 'El operador relacional no expresa la condición requerida por el problema.',
    color: 'amber',
  },
  inverted_branches: {
    label: 'Ramas if / else invertidas',
    short: 'Ramas if/else',
    description: 'Los valores devueltos en el if y el else están intercambiados.',
    color: 'amber',
  },
  inverted_messages: {
    label: 'Ramas invertidas',
    short: 'Ramas if/else',
    description: 'Los valores devueltos en el if y el else están intercambiados.',
    color: 'amber',
  },
  high_init_bias: {
    label: 'Valor inicial demasiado alto (100)',
    short: 'Init alto (100)',
    description: 'Inicializar el máximo a 100 impide detectar valores menores en el array.',
    color: 'violet',
  },
  logic_error: {
    label: 'Error de lógica general',
    short: 'Lógica C',
    description: 'La combinación actual de bloques no satisface los casos de prueba.',
    color: 'amber',
  },
  block_order: {
    label: 'Orden de bloques',
    short: 'Orden lógico',
    description: 'La secuencia estructural de bloques no forma un programa C válido.',
    color: 'orange',
  },
  off_by_one: {
    label: 'Error off-by-one (< vs <=)',
    short: 'Off-by-one',
    description: 'El límite del bucle deja fuera el último elemento o realiza una vuelta de más.',
    color: 'amber',
  },
  infinite_loop: {
    label: 'Bucle infinito',
    short: 'Bucle infinito',
    description: 'La condición de salida nunca se vuelve falsa con el incremento elegido.',
    color: 'rose',
  },
  wrong_init: {
    label: 'Inicialización incorrecta',
    short: 'Inicialización',
    description: 'La variable acumuladora o el índice de inicio arrancan con un valor erróneo.',
    color: 'orange',
  },
  wrong_accumulator: {
    label: 'Operador acumulador',
    short: 'Acumulador',
    description: 'La actualización dentro del bucle sobrescribe o resta en lugar de acumular.',
    color: 'amber',
  },
  uninitialized_var: {
    label: 'Variable sin inicializar',
    short: 'Basura en stack',
    description: 'En C, una variable local sin inicializar contiene basura de memoria impredecible.',
    color: 'rose',
  },
  array_bounds: {
    label: 'Lectura fuera de límites',
    short: 'Out-of-bounds',
    description: 'Accede a un índice fuera del rango válido del array (0..N-1).',
    color: 'rose',
  },
  zero_init_negatives: {
    label: 'Máximo inicializado a 0',
    short: 'Init a 0 con negativos',
    description: 'Inicializar el máximo a 0 falla cuando todos los valores del array son negativos.',
    color: 'violet',
  },
  pointer_no_deref: {
    label: 'Puntero sin desreferenciar (*)',
    short: 'Puntero sin *',
    description: 'Opera sobre la dirección del puntero en lugar de desreferenciar su valor con *.',
    color: 'rose',
    tone: 'rose',
  },
  swap_overwrite: {
    label: 'Valor sobrescrito antes de usar temp',
    short: 'Sobrescritura temp',
    description: 'Sobrescribe una variable antes de resguardar su valor original en temp.',
    color: 'amber',
    tone: 'amber',
  },
};

export const ROLE_META = {
  admin: {
    label: 'Administrador',
    shortLabel: 'Admin',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35',
  },
  teacher: {
    label: 'Profesor',
    shortLabel: 'Profesor',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  student: {
    label: 'Alumno',
    shortLabel: 'Alumno',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  },
};

export const BLOCK_CATEGORY_STYLE = {
  init: {
    label: 'INICIO',
    border: 'border-l-cyan-400',
    bg: 'bg-cyan-500/[0.06]',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    select: 'border-cyan-400/40 bg-cyan-950/70 text-cyan-200 focus:border-cyan-300',
  },
  condition: {
    label: 'DECISIÓN',
    border: 'border-l-violet-400',
    bg: 'bg-violet-500/[0.06]',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    select: 'border-violet-400/40 bg-violet-950/70 text-violet-200 focus:border-violet-300',
  },
  loop: {
    label: 'BUCLE',
    border: 'border-l-amber-400',
    bg: 'bg-amber-500/[0.06]',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    select: 'border-amber-400/40 bg-amber-950/70 text-amber-200 focus:border-amber-300',
  },
  action: {
    label: 'ACCIÓN',
    border: 'border-l-indigo-400',
    bg: 'bg-indigo-500/[0.06]',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    select: 'border-indigo-400/40 bg-indigo-950/70 text-indigo-200 focus:border-indigo-300',
  },
  output: {
    label: 'SALIDA',
    border: 'border-l-emerald-400',
    bg: 'bg-emerald-500/[0.06]',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    select: 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200 focus:border-emerald-300',
  },
};

export function getBehaviorMeta(status) {
  return BEHAVIOR_META[status] || BEHAVIOR_META.reasoning;
}

export function getPedagogyMeta(mode) {
  return PEDAGOGY_MODES[mode] || PEDAGOGY_MODES.socratic;
}

export function getErrorTagMeta(tag) {
  if (!tag) return null;
  return (
    ERROR_TAG_META[tag] || {
      label: tag.replace(/_/g, ' '),
      short: tag.replace(/_/g, ' '),
      description: 'Error lógico detectado al evaluar los casos de prueba.',
      color: 'slate',
    }
  );
}

/**
 * Normalize block fields regardless of whether backend represents `fields` as:
 * - Array: [{ key, value, options: [{ value, label } | string] }]
 * - Object: { key: { value, options: [...] } }
 */
export function normalizeBlockFields(block) {
  if (!block || !block.fields) return [];
  if (Array.isArray(block.fields)) {
    return block.fields.map((f) => ({
      key: f.key || f.name || f.id,
      label: f.label || f.key || '',
      value: block.values?.[f.key] ?? f.value ?? f.default ?? '',
      options: (f.options || []).map(normalizeOption),
    }));
  }
  return Object.entries(block.fields).map(([key, def]) => ({
    key,
    label: def?.label || key,
    value: block.values?.[key] ?? def?.value ?? def?.default ?? '',
    options: (def?.options || []).map(normalizeOption),
  }));
}

export function normalizeOption(opt) {
  if (typeof opt === 'string' || typeof opt === 'number') {
    return { value: String(opt), label: String(opt) };
  }
  return {
    value: String(opt.value ?? ''),
    label: String(opt.label ?? opt.value ?? ''),
  };
}

export function getBlockFieldValue(block, key) {
  if (!block) return '';
  if (block.values && key in block.values) return String(block.values[key]);
  if (Array.isArray(block.fields)) {
    const found = block.fields.find((f) => (f.key || f.name || f.id) === key);
    if (found) return String(found.value ?? found.default ?? '');
  } else if (block.fields && typeof block.fields === 'object' && block.fields[key]) {
    const found = block.fields[key];
    return String(found.value ?? found.default ?? '');
  }
  return '';
}

export function updateBlockField(block, key, newValue) {
  const next = {
    ...block,
    values: { ...(block.values || {}), [key]: newValue },
  };
  if (Array.isArray(block.fields)) {
    next.fields = block.fields.map((f) =>
      (f.key || f.name || f.id) === key ? { ...f, value: newValue } : f
    );
  } else if (block.fields && typeof block.fields === 'object' && block.fields[key]) {
    next.fields = {
      ...block.fields,
      [key]: { ...block.fields[key], value: newValue },
    };
  }
  return next;
}

export function substituteTemplate(template, block) {
  if (!template) return '';
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => getBlockFieldValue(block, key));
}

/**
 * Generates line-by-line C code with exact blockId mapping for bi-directional sync.
 */
export function buildCLines(challenge, blocks = []) {
  const lines = [];
  let lineNumber = 1;

  const top = challenge?.cWrapperTop || challenge?.c_wrapper_top || '';
  const bottom = challenge?.cWrapperBottom || challenge?.c_wrapper_bottom || '';

  if (top) {
    top.split('\n').forEach((code) => {
      lines.push({ lineNumber: lineNumber++, code, blockId: null, isWrapper: true });
    });
  }

  (blocks || []).forEach((block) => {
    const tpl = block.cTemplate || block.c_template || block.template || '';
    const rendered = substituteTemplate(tpl, block);
    const indentPrefix = block.cIndent ? ' '.repeat(block.cIndent) : '    ';
    rendered.split('\n').forEach((part) => {
      const codeLine = part.startsWith('    ') || !top ? part : `${indentPrefix}${part}`;
      lines.push({
        lineNumber: lineNumber++,
        code: codeLine,
        blockId: block.id,
        category: block.category,
        isWrapper: false,
      });
    });
  });

  if (bottom) {
    bottom.split('\n').forEach((code) => {
      lines.push({ lineNumber: lineNumber++, code, blockId: null, isWrapper: true });
    });
  }

  return {
    lines,
    fullCode: lines.map((l) => l.code).join('\n'),
  };
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'sin actividad';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return String(timestamp);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 15) return 'ahora mismo';
  if (diffSec < 60) return `hace ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  return `hace ${diffDay} d`;
}

export function formatClockTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

export function getInitials(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'CM'
  );
}
