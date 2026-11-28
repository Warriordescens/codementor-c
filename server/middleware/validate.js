import { z } from 'zod';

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

export const customChallengeSchema = z.object({
  title: z.string().trim().min(3).max(120),
  subtitle: z.string().trim().min(3).max(180).optional().default('Reto personalizado de C'),
  concept: z.string().trim().min(2).max(100).optional().default('Lógica en C'),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Intermedio'),
  description: z.string().trim().min(5).max(1000),
  goalSummary: z.string().trim().min(5).max(500).optional(),
  evalSpec: z.discriminatedUnion('templateType', [
    conditionGuardSpecSchema,
    loopAccumulatorSpecSchema,
  ]),
});

export const createUserSchema = z.object({
  username: z.string().trim().min(2).max(40),
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(120),
  role: z.enum(['admin', 'teacher', 'student']).optional().default('student'),
  classGroup: z.string().trim().min(1).max(80).optional().default('1º DAW'),
  pedagogyMode: z.union([pedagogyModeEnum, z.literal(''), z.null()]).optional().default(null),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['admin', 'teacher', 'student']).optional(),
  classGroup: z.string().trim().min(1).max(80).optional(),
  pedagogyMode: z.union([pedagogyModeEnum, z.literal(''), z.null()]).optional(),
  email: z.string().trim().email().optional(),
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
