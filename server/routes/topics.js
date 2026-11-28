import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uiLanguageSchema } from '../services/uiLanguages.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { extractDocumentText, MAX_FILE_BYTES } from '../services/documentText.js';
import { generateAiExercise, hasOpenAiKey, isAiConfigured } from '../services/aiExerciseGenerator.js';
import { createCustomChallenge } from '../repositories/challengesRepo.js';
import { requireClassroom } from '../middleware/classroom.js';

const router = express.Router();
router.use(requireAuth, requireRole('teacher', 'admin'), requireClassroom);

const topicSchema = z.object({
  title: z.string().trim().min(2, 'Escribe un título.').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  visibleToStudents: z.boolean().optional().default(true),
});

const topicPatchSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  visibleToStudents: z.boolean().optional(),
});

const fileSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().max(120).optional().default(''),
  contentBase64: z.string().min(1).max(Math.ceil((MAX_FILE_BYTES * 4) / 3) + 16),
});

const generateSchema = z.object({
  mode: z.enum(['learning', 'correction']),
  difficulty: z.enum(['Básico', 'Intermedio', 'Avanzado']).optional().default('Básico'),
  count: z.number().int().min(1).max(5).optional().default(1),
  instructions: z.string().trim().max(500).optional().default(''),
  language: z.enum(['c', 'java', 'python']).optional().default('c'),
  uiLanguage: uiLanguageSchema.optional(),
});

function formatTopic(row) {
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description || '',
    visibleToStudents: Boolean(row.visible_to_students),
    createdBy: row.created_by ? Number(row.created_by) : null,
    authorName: row.author_name || null,
    createdAt: row.created_at,
    fileCount: Number(row.file_count || 0),
    exerciseCount: Number(row.exercise_count || 0),
  };
}

function formatFile(row) {
  return {
    id: Number(row.id),
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    chars: Number(row.chars || 0),
    preview: row.preview || '',
    createdAt: row.created_at,
  };
}

async function loadTopic(db, id, classroomId) {
  return db.get(
    `SELECT t.*, u.name AS author_name,
            (SELECT COUNT(*) FROM topic_files f WHERE f.topic_id = t.id) AS file_count,
            (SELECT COUNT(*) FROM challenges c WHERE c.topic_id = t.id AND c.is_practice = 0) AS exercise_count
     FROM topics t LEFT JOIN users u ON u.id = t.created_by WHERE t.id = $1 AND t.classroom_id = $2`,
    [Number(id), Number(classroomId)]
  );
}

// GET /api/topics
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = await getDb().all(
      `SELECT t.*, u.name AS author_name,
              (SELECT COUNT(*) FROM topic_files f WHERE f.topic_id = t.id) AS file_count,
              (SELECT COUNT(*) FROM challenges c WHERE c.topic_id = t.id AND c.is_practice = 0) AS exercise_count
       FROM topics t LEFT JOIN users u ON u.id = t.created_by
       WHERE t.classroom_id = $1
       ORDER BY t.created_at DESC, t.id DESC`,
      [req.classroom.id]
    );
    res.json({ topics: rows.map(formatTopic), aiConfigured: isAiConfigured(), aiMode: hasOpenAiKey() ? 'openai' : 'demo' });
  })
);

// POST /api/topics
router.post(
  '/',
  validateBody(topicSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { title, description, visibleToStudents } = req.body;
    const insert = await db.run(
      'INSERT INTO topics (title, description, visible_to_students, created_by, classroom_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [title, description, visibleToStudents ? 1 : 0, req.user.id, req.classroom.id]
    );
    res.status(201).json({ topic: formatTopic(await loadTopic(db, insert.lastInsertRowid, req.classroom.id)) });
  })
);

// GET /api/topics/:id — tema con sus apuntes y ejercicios generados
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topic = await loadTopic(db, req.params.id, req.classroom.id);
    if (!topic) return res.status(404).json({ error: 'Tema no encontrado.' });
    const [files, exercises] = await Promise.all([
      db.all(
        `SELECT id, filename, mime_type, size_bytes, created_at,
                LENGTH(text_content) AS chars, LEFT(text_content, 280) AS preview
         FROM topic_files WHERE topic_id = $1 ORDER BY created_at ASC, id ASC`,
        [topic.id]
      ),
      db.all(
        `SELECT c.id, c.title, c.mode, c.difficulty, c.concept, c.language,
                (SELECT COUNT(*) FROM assignments a WHERE a.challenge_id = c.id) AS assignment_count
         FROM challenges c WHERE c.topic_id = $1 AND c.is_practice = 0 ORDER BY c.id DESC`,
        [topic.id]
      ),
    ]);
    res.json({
      topic: formatTopic(topic),
      files: files.map(formatFile),
      exercises: exercises.map((e) => ({
        id: Number(e.id),
        title: e.title,
        mode: e.mode,
        difficulty: e.difficulty,
        concept: e.concept,
        language: e.language || 'c',
        assignmentCount: Number(e.assignment_count),
      })),
      aiConfigured: isAiConfigured(),
      aiMode: hasOpenAiKey() ? 'openai' : 'demo',
    });
  })
);

// PATCH /api/topics/:id
router.patch(
  '/:id',
  validateBody(topicPatchSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topic = await loadTopic(db, req.params.id, req.classroom.id);
    if (!topic) return res.status(404).json({ error: 'Tema no encontrado.' });
    const { title, description, visibleToStudents } = req.body;
    await db.run('UPDATE topics SET title = $1, description = $2, visible_to_students = $3 WHERE id = $4', [
      title ?? topic.title,
      description ?? topic.description,
      visibleToStudents === undefined ? topic.visible_to_students : visibleToStudents ? 1 : 0,
      topic.id,
    ]);
    res.json({ topic: formatTopic(await loadTopic(db, topic.id, req.classroom.id)) });
  })
);

// DELETE /api/topics/:id — borra el tema y sus apuntes (los ejercicios se conservan)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await getDb().run('DELETE FROM topics WHERE id = $1 AND classroom_id = $2 RETURNING id', [
      Number(req.params.id),
      req.classroom.id,
    ]);
    if (!result.rowCount) return res.status(404).json({ error: 'Tema no encontrado.' });
    res.json({ ok: true });
  })
);

// POST /api/topics/:id/files — subir apuntes (base64) y extraer su texto
router.post(
  '/:id/files',
  validateBody(fileSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topic = await loadTopic(db, req.params.id, req.classroom.id);
    if (!topic) return res.status(404).json({ error: 'Tema no encontrado.' });

    const buffer = Buffer.from(req.body.contentBase64, 'base64');
    let extracted;
    try {
      extracted = await extractDocumentText(req.body.filename, buffer);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }

    const insert = await db.run(
      `INSERT INTO topic_files (topic_id, filename, mime_type, size_bytes, text_content, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, filename, mime_type, size_bytes, created_at, LENGTH(text_content) AS chars, LEFT(text_content, 280) AS preview`,
      [topic.id, req.body.filename, req.body.mimeType, buffer.length, extracted.text, req.user.id]
    );
    res.status(201).json({ file: formatFile(insert.rows[0]), truncated: extracted.truncated });
  })
);

// GET /api/topics/:id/files/:fileId — texto extraído (para revisarlo)
router.get(
  '/:id/files/:fileId',
  asyncHandler(async (req, res) => {
    const owned = await loadTopic(getDb(), req.params.id, req.classroom.id);
    if (!owned) return res.status(404).json({ error: 'Tema no encontrado.' });
    const row = await getDb().get('SELECT id, filename, text_content FROM topic_files WHERE id = $1 AND topic_id = $2', [
      Number(req.params.fileId),
      Number(req.params.id),
    ]);
    if (!row) return res.status(404).json({ error: 'Archivo no encontrado.' });
    res.json({ file: { id: Number(row.id), filename: row.filename, text: row.text_content } });
  })
);

// DELETE /api/topics/:id/files/:fileId
router.delete(
  '/:id/files/:fileId',
  asyncHandler(async (req, res) => {
    const owned = await loadTopic(getDb(), req.params.id, req.classroom.id);
    if (!owned) return res.status(404).json({ error: 'Tema no encontrado.' });
    const result = await getDb().run('DELETE FROM topic_files WHERE id = $1 AND topic_id = $2 RETURNING id', [
      Number(req.params.fileId),
      Number(req.params.id),
    ]);
    if (!result.rowCount) return res.status(404).json({ error: 'Archivo no encontrado.' });
    res.json({ ok: true });
  })
);

// POST /api/topics/:id/generate — la IA crea ejercicios (borradores) a partir de los apuntes
router.post(
  '/:id/generate',
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topic = await loadTopic(db, req.params.id, req.classroom.id);
    if (!topic) return res.status(404).json({ error: 'Tema no encontrado.' });
    const files = await db.all('SELECT filename, text_content FROM topic_files WHERE topic_id = $1 ORDER BY id', [topic.id]);
    const existing = await db.all('SELECT title FROM challenges WHERE topic_id = $1 ORDER BY id DESC LIMIT 15', [topic.id]);
    const avoidTitles = existing.map((e) => e.title);

    const { mode, difficulty, count, instructions, language } = req.body;
    const uiLanguage = req.body.uiLanguage || req.user.preferences?.language || 'es';
    const created = [];
    const errors = [];
    for (let i = 0; i < count; i++) {
      try {
        const def = await generateAiExercise({ topic, files, mode, difficulty, instructions, avoidTitles, language, uiLanguage });
        const challenge = await createCustomChallenge(db, { ...def, topicId: topic.id, createdBy: req.user.id });
        created.push(challenge);
        avoidTitles.unshift(def.title);
      } catch (err) {
        errors.push(err.message);
        if (err.status === 503 || /API key|límite de uso|saldo/.test(err.message)) break;
      }
    }
    if (!created.length) {
      return res.status(errors.length && /no está configurada/.test(errors[0]) ? 503 : 502).json({ error: errors[0] || 'No se pudo generar.' });
    }
    res.status(201).json({ exercises: created, errors });
  })
);

export default router;
