import { z } from 'zod';
import { uiLanguageSchema } from '../services/uiLanguages.js';

const idOrSlugSchema = z.union([
  z.number().int().positive(),
  z.string().trim().min(1).max(120),
]);

const blockSchema = z
  .object({
    id: z.string().min(1),
  })
  .passthrough();

export const submissionSchema = z.object({
  challengeId: idOrSlugSchema,
  blocks: z.array(blockSchema).max(50).optional(),
  viewedCCode: z.boolean().optional().default(false),
  changedBlocksCount: z.number().int().min(0).max(500).optional().default(0),
});

export const codeToggleSchema = z.object({
  challengeId: idOrSlugSchema,
  open: z.boolean().optional().default(true),
});

export const chatSchema = z.object({
  challengeId: idOrSlugSchema,
  message: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(2000),
  blocks: z.array(blockSchema).max(50).optional(),
  uiLanguage: uiLanguageSchema.optional(),
});

const pedagogyModeEnum = z.enum(['analogies', 'socratic', 'c_memory']);

export const pedagogySchema = z.object({
  target: z.union([z.literal('global'), z.number().int().positive(), z.string().regex(/^\d+$/)]).default('global'),
  pedagogyMode: z.union([pedagogyModeEnum, z.null()]),
});

export const hintSchema = z.object({
  userId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  challengeId: idOrSlugSchema.optional(),
  message: z.string().trim().min(1, 'La pista no puede estar vacía.').max(2000),
});

const conditionGuardSpecSchema = z.object({
  templateType: z.literal('condition_guard'),
  varName: z.string().trim().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).max(32).default('valor'),
  threshold: z.number().int().min(-100000).max(100000),
  correctOp: z.enum(['==', '!=', '>=', '<=', '>', '<']).default('=='),
  initialOp: z.enum(['=', '==', '!=', '>=', '<=', '>', '<']).default('='),
  trueReturn: z.string().trim().min(1).max(60).default('"OK"'),
  falseReturn: z.string().trim().min(1).max(60).default('"ERROR"'),
});

const loopAccumulatorSpecSchema = z.object({
  templateType: z.literal('loop_accumulator'),
  startVal: z.number().int().min(0).max(10).default(1),
  correctCond: z.enum(['<=', '<']).default('<='),
  initialCond: z.enum(['<=', '<', '!=', '>']).default('<'),
  accumOp: z.enum(['+=', '-=', '=']).default('+='),
});

const fieldOptionSchema = z
  .union([
    z.object({
      value: z.string().min(1).max(120),
      label: z.string().min(1).max(120).optional(),
    }),
    z.string().min(1).max(120),
  ])
  .transform((opt) =>
    typeof opt === 'string'
      ? { value: opt, label: opt }
      : { value: opt.value, label: opt.label || opt.value }
  );

const freeBlockFieldSchema = z.object({
  value: z.string().min(1).max(120),
  options: z.array(fieldOptionSchema).min(2, 'Cada selector debe tener al menos 2 opciones.').max(12),
});

export const freeBlockSchema = z.object({
  id: z.string().trim().min(1).max(32),
  category: z.enum(['init', 'condition', 'loop', 'action', 'output']).optional().default('action'),
  indent: z.number().int().min(0).max(6).optional().default(0),
  editable: z.boolean().optional(),
  label: z.string().trim().max(300).optional(),
  cTemplate: z.string().min(1).max(300).refine((s) => s.trim().length > 0, {
    message: 'La línea de código del bloque no puede estar vacía.',
  }),
  fields: z
    .record(z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/), freeBlockFieldSchema)
    .optional()
    .default({}),
});

const aiBlockHintSchema = z.object({
  hint: z.string().trim().max(400).optional().default(''),
  explanation: z.string().trim().max(500).optional().default(''),
});

export const aiBlocksSpecSchema = z.object({
  templateType: z.literal('ai_blocks'),
  solution: z.object({
    order: z
      .array(z.string().trim().min(1).max(32))
      .min(1, 'La solución debe incluir al menos un bloque.')
      .max(40),
    fields: z.record(z.string(), z.record(z.string(), z.string().min(1).max(120))).optional().default({}),
  }),
  hints: z.record(z.string(), z.record(z.string(), aiBlockHintSchema)).optional().default({}),
});

/** Valida coherencia entre initialBlocks y evalSpec para ejercicios libres (ai_blocks). */
export function validateAiBlocksConsistency(initialBlocks, evalSpec) {
  const issues = [];
  if (!Array.isArray(initialBlocks) || initialBlocks.length === 0) {
    issues.push({ path: ['initialBlocks'], message: 'Debes incluir al menos 1 bloque.' });
    return issues;
  }

  const blockById = new Map();
  for (let i = 0; i < initialBlocks.length; i++) {
    const b = initialBlocks[i];
    if (blockById.has(b.id)) {
      issues.push({ path: ['initialBlocks', i, 'id'], message: `ID de bloque duplicado: "${b.id}".` });
    }
    blockById.set(b.id, b);
  }

  const order = evalSpec?.solution?.order || [];
  const orderSet = new Set(order);
  if (order.length !== initialBlocks.length || orderSet.size !== initialBlocks.length) {
    issues.push({
      path: ['evalSpec', 'solution', 'order'],
      message: 'solution.order debe contener exactamente todos los IDs de initialBlocks sin repetir.',
    });
  } else {
    for (const id of order) {
      if (!blockById.has(id)) {
        issues.push({
          path: ['evalSpec', 'solution', 'order'],
          message: `El bloque "${id}" de solution.order no existe en initialBlocks.`,
        });
      }
    }
  }

  const solFields = evalSpec?.solution?.fields || {};
  for (let i = 0; i < initialBlocks.length; i++) {
    const b = initialBlocks[i];
    const fields = b.fields || {};
    const placeholders = [...String(b.cTemplate || '').matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    for (const ph of placeholders) {
      if (!Object.prototype.hasOwnProperty.call(fields, ph)) {
        issues.push({
          path: ['initialBlocks', i, 'cTemplate'],
          message: `El hueco "{{${ph}}}" del bloque "${b.id}" no tiene selector configurado.`,
        });
      }
    }
    for (const [key, field] of Object.entries(fields)) {
      const optValues = (field.options || []).map((o) => (typeof o === 'string' ? o : o.value));
      const uniqueValues = new Set(optValues);
      if (uniqueValues.size < 2) {
        issues.push({
          path: ['initialBlocks', i, 'fields', key, 'options'],
          message: `El selector "${key}" del bloque "${b.id}" debe tener al menos 2 opciones distintas.`,
        });
      }
      if (!uniqueValues.has(field.value)) {
        issues.push({
          path: ['initialBlocks', i, 'fields', key, 'value'],
          message: `El valor inicial de "${key}" en "${b.id}" debe estar entre sus opciones.`,
        });
      }
      const correct = solFields?.[b.id]?.[key];
      if (correct === undefined || !uniqueValues.has(String(correct))) {
        issues.push({
          path: ['evalSpec', 'solution', 'fields', b.id, key],
          message: `La solución del selector "${key}" en "${b.id}" debe estar entre sus opciones.`,
        });
      }
    }
  }

  for (const [blockId, map] of Object.entries(solFields)) {
    const b = blockById.get(blockId);
    if (!b) {
      issues.push({
        path: ['evalSpec', 'solution', 'fields', blockId],
        message: `El bloque "${blockId}" en solution.fields no existe en initialBlocks.`,
      });
      continue;
    }
    for (const key of Object.keys(map || {})) {
      if (!b.fields || !Object.prototype.hasOwnProperty.call(b.fields, key)) {
        issues.push({
          path: ['evalSpec', 'solution', 'fields', blockId, key],
          message: `El selector "${key}" de solution.fields no existe en el bloque "${blockId}".`,
        });
      }
    }
  }

  return issues;
}

export const customChallengeSchema = z
  .object({
    mode: z.enum(['learning', 'correction']).optional().default('correction'),
    language: z.enum(['c', 'java', 'python']).optional().default('c'),
    title: z.string().trim().min(3).max(120),
    subtitle: z.string().trim().max(180).optional(),
    concept: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => (v && v.length >= 2 ? v : 'Lógica de programación')),
    difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Intermedio'),
    description: z.string().trim().min(5).max(1500),
    goalSummary: z.string().trim().max(500).optional(),
    cWrapperTop: z.string().max(1000).optional(),
    cWrapperBottom: z.string().max(500).optional(),
    initialBlocks: z.array(freeBlockSchema).min(1).max(40).optional(),
    evalSpec: z.discriminatedUnion('templateType', [
      conditionGuardSpecSchema,
      loopAccumulatorSpecSchema,
      aiBlocksSpecSchema,
    ]),
  })
  .superRefine((data, ctx) => {
    if (data.evalSpec.templateType === 'ai_blocks') {
      for (const issue of validateAiBlocksConsistency(data.initialBlocks, data.evalSpec)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: issue.path, message: issue.message });
      }
    }
  });

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return res.status(400).json({
        error: 'Datos de entrada inválidos.',
        details,
        requestId: req.id || null,
      });
    }
    req.body = parsed.data;
    return next();
  };
}
