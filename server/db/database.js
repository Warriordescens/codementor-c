import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { CHALLENGES_CATALOG } from '../services/evaluator.js';
import { seedSimulatedActivity } from '../services/simulated.js';
import { ensureDemoPasswords } from '../services/accounts.js';
import { avatarUrlFor, bannerUrlFor } from '../services/avatars.js';

const { Pool } = pg;

// Parse PostgreSQL TIMESTAMPTZ (1184) and TIMESTAMP (1114) as clean ISO-8601 strings
pg.types.setTypeParser(1184, (v) => new Date(v).toISOString());
pg.types.setTypeParser(1114, (v) => new Date(`${v}Z`).toISOString());
// NUMERIC (1700) -> number (notas 0-10)
pg.types.setTypeParser(1700, (v) => Number(v));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const SEED_PATH = path.join(__dirname, 'seed.pg.sql');
const LEGACY_SQLITE_FILES = [
  path.join(__dirname, 'codementor.db'),
  path.join(__dirname, 'codementor.db-wal'),
  path.join(__dirname, 'codementor.db-shm'),
];

export const DEFAULT_DATABASE_URL =
  'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c';

let poolInstance = null;
let dbAdapter = null;
let currentConnectionString = DEFAULT_DATABASE_URL;
export const DB_ENGINE = 'PostgreSQL (Supabase)';
let currentDbEngine = DB_ENGINE;

export function getDbEngine() {
  return currentDbEngine;
}

export function parseJsonCol(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    try {
      return JSON.parse(trimmed);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function assertProductionSafety() {
  if (process.env.NODE_ENV !== 'production') return;

  if (!(process.env.DATABASE_URL || '').trim()) {
    throw new Error(
      'Fail-closed startup error: DATABASE_URL es obligatorio cuando NODE_ENV=production.'
    );
  }

  if (!(process.env.SESSION_SECRET || '').trim()) {
    throw new Error(
      'Fail-closed startup error: SESSION_SECRET es obligatorio en producción para firmar las sesiones.'
    );
  }
}

function formatEngineLabel(connectionString) {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname || 'localhost';
    const port = parsed.port || '5432';
    const dbName = (parsed.pathname || '/codementor_c').replace(/^\//, '') || 'codementor_c';
    const provider = /supabase\.(co|com)/i.test(host) ? 'Supabase' : 'PostgreSQL';
    return `${provider} (${host}:${port}/${dbName})`;
  } catch {
    return DB_ENGINE;
  }
}

function shouldUseSsl(connectionString) {
  return /supabase\.(co|com)|sslmode=(require|verify-ca|verify-full)/i.test(connectionString);
}

function convertPlaceholders(sql) {
  if (!sql.includes('?')) return sql;
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function createAdapter(pool) {
  return {
    pool,
    async get(sql, params = []) {
      const res = await pool.query(convertPlaceholders(sql), params);
      return res.rows[0] || null;
    },
    async all(sql, params = []) {
      const res = await pool.query(convertPlaceholders(sql), params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await pool.query(convertPlaceholders(sql), params);
      const firstRow = res.rows?.[0];
      return {
        rowCount: res.rowCount ?? 0,
        lastInsertRowid: firstRow && firstRow.id !== undefined ? Number(firstRow.id) : null,
        rows: res.rows || [],
      };
    },
    async exec(sql) {
      return pool.query(sql);
    },
  };
}

async function runMigrations(pool) {
  const client = await pool.connect();
  try {
    // Serialize concurrent startups (e.g. parallel test workers or multi-instance boot)
    await client.query('SELECT pg_advisory_lock(7249103)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedRes = await client.query('SELECT version FROM schema_migrations');
    const applied = new Set(appliedRes.rows.map((r) => r.version));

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(7249103)').catch(() => {});
    client.release();
  }
}

async function seedChallenges(db) {
  const sql = `
    INSERT INTO challenges (
      slug, order_index, title, subtitle, concept, difficulty,
      description, goal_summary, c_wrapper_top, c_wrapper_bottom,
      initial_blocks_json, test_cases_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    ON CONFLICT (slug) DO UPDATE SET
      order_index = EXCLUDED.order_index,
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      concept = EXCLUDED.concept,
      difficulty = EXCLUDED.difficulty,
      description = EXCLUDED.description,
      goal_summary = EXCLUDED.goal_summary,
      c_wrapper_top = EXCLUDED.c_wrapper_top,
      c_wrapper_bottom = EXCLUDED.c_wrapper_bottom,
      initial_blocks_json = EXCLUDED.initial_blocks_json,
      test_cases_json = EXCLUDED.test_cases_json
  `;

  for (const ch of CHALLENGES_CATALOG) {
    await db.run(sql, [
      ch.slug,
      ch.orderIndex,
      ch.title,
      ch.subtitle,
      ch.concept,
      ch.difficulty,
      ch.description,
      ch.goalSummary,
      ch.cWrapperTop,
      ch.cWrapperBottom,
      JSON.stringify(ch.initialBlocks),
      JSON.stringify(ch.testCases),
    ]);
  }
}

/**
 * Siembra las 2 clases de demostración (1º DAW y 1º DAM) asignadas a `profe`,
 * sus alumnos en classroom_members, las tareas del catálogo por clase y el tema de demo.
 */
async function seedClassroom(db) {
  const flag = await db.get("SELECT value FROM settings WHERE key = 'classroom_seeded'");
  if (flag?.value === '2') return;

  const teacher =
    (await db.get("SELECT id FROM users WHERE username = 'profe' LIMIT 1")) ||
    (await db.get("SELECT id FROM users WHERE role = 'teacher' ORDER BY id ASC LIMIT 1"));
  const teacherId = teacher?.id ?? null;

  const ensureDemoClassroom = async ({ code, name, description, joinCode }) => {
    const existing = await db.get('SELECT * FROM classrooms WHERE code = $1', [code]);
    if (existing) {
      const codeOwner = await db.get('SELECT id FROM classrooms WHERE join_code = $1 AND id <> $2', [joinCode, existing.id]);
      const nextJoinCode = codeOwner ? existing.join_code : joinCode;
      const updated = await db.run(
        `UPDATE classrooms
         SET name = $1,
             description = CASE WHEN description = '' THEN $2 ELSE description END,
             teacher_id = COALESCE(teacher_id, $3),
             join_code = $4
         WHERE id = $5
         RETURNING *`,
        [name, description, teacherId, nextJoinCode, existing.id]
      );
      return updated.rows[0];
    }
    const codeTaken = await db.get('SELECT id FROM classrooms WHERE join_code = $1', [joinCode]);
    const finalJoinCode = codeTaken ? `${joinCode.slice(0, 4)}${Math.floor(10 + Math.random() * 89)}` : joinCode;
    const inserted = await db.run(
      `INSERT INTO classrooms (code, name, description, teacher_id, join_code)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [code, name, description, teacherId, finalJoinCode]
    );
    return inserted.rows[0];
  };

  const daw = await ensureDemoClassroom({
    code: '1º DAW',
    name: '1º DAW',
    description: 'Desarrollo de Aplicaciones Web — Fundamentos de C',
    joinCode: 'DAW2026',
  });

  const dam = await ensureDemoClassroom({
    code: '1º DAM',
    name: '1º DAM',
    description: 'Desarrollo de Aplicaciones Multiplataforma — Prácticas',
    joinCode: 'DAM2026',
  });

  const dawUsernames = [
    'alumno1',
    'alumno2',
    'sim_maria',
    'sim_carlos',
    'sim_lucia',
    'sim_pedro',
    'sim_ana',
    'sim_jorge',
  ];
  const damUsernames = ['alumno1', 'alumno2', 'sim_maria', 'sim_ana'];

  const enrollByUsernames = async (classroomId, usernames) => {
    const students = await db.all(
      "SELECT id FROM users WHERE role = 'student' AND username = ANY($1::text[])",
      [usernames]
    );
    for (const s of students) {
      await db.run(
        'INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [classroomId, s.id]
      );
    }
  };

  await enrollByUsernames(daw.id, dawUsernames);
  await enrollByUsernames(dam.id, damUsernames);

  const catalog = await db.all(
    'SELECT id, slug, order_index FROM challenges WHERE eval_spec_json IS NULL ORDER BY order_index ASC'
  );

  // Tareas iniciales en 1º DAW (los 4 retos del catálogo)
  const dawAssignments = await db.get(
    'SELECT COUNT(*) AS cnt FROM assignments WHERE classroom_id = $1 AND is_practice = 0',
    [daw.id]
  );
  if (Number(dawAssignments?.cnt || 0) === 0) {
    for (const ch of catalog) {
      await db.run(
        `INSERT INTO assignments (challenge_id, teacher_id, classroom_id, audience_type, audience_class, published_at)
         VALUES ($1, $2, $3, 'class', $4, NOW() - ($5::int * INTERVAL '1 day'))`,
        [ch.id, teacherId, daw.id, daw.name, catalog.length - Number(ch.order_index)]
      );
    }
  }

  // Tareas iniciales en 1º DAM (los 2 primeros retos del catálogo)
  const damAssignments = await db.get(
    'SELECT COUNT(*) AS cnt FROM assignments WHERE classroom_id = $1 AND is_practice = 0',
    [dam.id]
  );
  if (Number(damAssignments?.cnt || 0) === 0) {
    const damCatalog = catalog.slice(0, 2);
    for (const ch of damCatalog) {
      await db.run(
        `INSERT INTO assignments (challenge_id, teacher_id, classroom_id, audience_type, audience_class, published_at)
         VALUES ($1, $2, $3, 'class', $4, NOW() - ($5::int * INTERVAL '1 day'))`,
        [ch.id, teacherId, dam.id, dam.name, damCatalog.length - Number(ch.order_index) + 1]
      );
    }
  }

  // Tema de demostración con apuntes en 1º DAW, para que el profesor genere ejercicios con IA
  const existingTopic = await db.get(
    "SELECT id, classroom_id FROM topics WHERE title = 'Condicionales y bucles en C' ORDER BY id ASC LIMIT 1"
  );
  if (existingTopic) {
    if (!existingTopic.classroom_id) {
      await db.run('UPDATE topics SET classroom_id = $1 WHERE id = $2', [daw.id, existingTopic.id]);
    }
  } else {
    const notesPath = path.join(__dirname, 'seed-notes', 'condicionales-y-bucles.md');
    if (fs.existsSync(notesPath)) {
      const notes = fs.readFileSync(notesPath, 'utf8');
      const topic = await db.run(
        `INSERT INTO topics (title, description, visible_to_students, created_by, classroom_id)
         VALUES ($1, $2, 1, $3, $4) RETURNING id`,
        [
          'Condicionales y bucles en C',
          'if / else, operadores relacionales, for, while, contadores y acumuladores.',
          teacherId,
          daw.id,
        ]
      );
      await db.run(
        `INSERT INTO topic_files (topic_id, filename, mime_type, size_bytes, text_content, uploaded_by)
         VALUES ($1, $2, 'text/markdown', $3, $4, $5)`,
        [topic.lastInsertRowid, 'apuntes-condicionales-y-bucles.md', Buffer.byteLength(notes), notes, teacherId]
      );
    }
  }

  await db.run(
    `INSERT INTO settings (key, value) VALUES ('classroom_seeded', '2')
     ON CONFLICT (key) DO UPDATE SET value = '2', updated_at = NOW()`
  );
}

function cleanupLegacySqliteFiles() {
  for (const filePath of LEGACY_SQLITE_FILES) {
    try {
      fs.rmSync(filePath, { force: true });
    } catch {
      // Ignore if locked or already removed
    }
  }
}

export async function initDatabase(connectionString) {
  assertProductionSafety();

  const targetUrl = (
    connectionString ||
    process.env.DATABASE_URL ||
    DEFAULT_DATABASE_URL
  ).trim();

  if (poolInstance && currentConnectionString !== targetUrl) {
    await closeDatabase();
  }

  if (!poolInstance) {
    currentConnectionString = targetUrl;
    currentDbEngine = formatEngineLabel(targetUrl);
    poolInstance = new Pool({
      connectionString: targetUrl,
      ...(shouldUseSsl(targetUrl) ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    dbAdapter = createAdapter(poolInstance);
  }

  await runMigrations(poolInstance);

  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  await dbAdapter.exec(seedSql);

  await seedChallenges(dbAdapter);
  await seedSimulatedActivity(dbAdapter);
  await ensureDemoPasswords(dbAdapter);
  await seedClassroom(dbAdapter);

  cleanupLegacySqliteFiles();

  return dbAdapter;
}

export function getDb() {
  if (!dbAdapter) {
    throw new Error('Base de datos PostgreSQL no inicializada. Llama a await initDatabase() primero.');
  }
  return dbAdapter;
}

export async function getGlobalPedagogyMode(db = getDb()) {
  const row = await db.get("SELECT value FROM settings WHERE key = 'global_pedagogy_mode'");
  return row?.value || 'socratic';
}

export async function setGlobalPedagogyMode(mode, db = getDb()) {
  const nowIso = new Date().toISOString();
  await db.run(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
    ['global_pedagogy_mode', mode, nowIso]
  );
  return mode;
}

/** Columnas de users sin avatar_data ni banner_data (las imágenes se sirven aparte). */
export const USER_COLUMNS =
  'id, username, email, name, role, class_group, pedagogy_mode, is_simulated, avatar_color, avatar_version, headline, bio, location, favorite_language, banner_preset, banner_color, banner_version, interests_json, profile_links_json, preferences, password_hash, created_at';

export function formatUserRow(row, globalPedagogyMode = 'socratic') {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    email: row.email,
    name: row.name,
    role: row.role,
    classGroup: row.class_group ?? '',
    pedagogyMode: row.pedagogy_mode || null,
    effectivePedagogyMode: row.pedagogy_mode || globalPedagogyMode,
    isSimulated: Boolean(row.is_simulated),
    avatarColor: row.avatar_color || '#6366f1',
    avatarUrl: avatarUrlFor(row.id, row.avatar_version),
    headline: row.headline || '',
    bio: row.bio || '',
    location: row.location || '',
    favoriteLanguage: row.favorite_language || '',
    bannerPreset: row.banner_preset || 'aurora',
    bannerColor: row.banner_color || '#4f46e5',
    bannerUrl: bannerUrlFor(row.id, row.banner_version),
    interests: parseJsonCol(row.interests_json, []) || [],
    links: parseJsonCol(row.profile_links_json, {}) || {},
    preferences: parseJsonCol(row.preferences, {}) || {},
    createdAt: row.created_at,
  };
}

export function formatChallengeRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    slug: row.slug,
    orderIndex: Number(row.order_index),
    title: row.title,
    subtitle: row.subtitle,
    concept: row.concept,
    difficulty: row.difficulty,
    description: row.description,
    goalSummary: row.goal_summary,
    cWrapperTop: row.c_wrapper_top,
    cWrapperBottom: row.c_wrapper_bottom,
    initialBlocks: parseJsonCol(row.initial_blocks_json, []),
    testCases: parseJsonCol(row.test_cases_json, []),
    evalSpec: parseJsonCol(row.eval_spec_json, null),
    createdBy: row.created_by ? Number(row.created_by) : null,
    mode: row.mode || 'correction',
    aiGenerated: Boolean(row.ai_generated),
    topicId: row.topic_id ? Number(row.topic_id) : null,
    isPractice: Boolean(row.is_practice),
    language: row.language || 'c',
  };
}

export async function resetDemoData(db = getDb()) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'TRUNCATE TABLE game_scores, chat_logs, submissions, analytics, grades, assignment_students, assignments, topic_files, topics, classroom_members, classrooms, direct_messages, users RESTART IDENTITY CASCADE'
    );
    await client.query('DELETE FROM challenges WHERE eval_spec_json IS NOT NULL');
    await client.query("DELETE FROM settings WHERE key IN ('global_pedagogy_mode', 'classroom_seeded')");
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  await db.exec(seedSql);
  await seedChallenges(db);
  await seedSimulatedActivity(db);
  await ensureDemoPasswords(db);
  await seedClassroom(db);
  return { ok: true, timestamp: new Date().toISOString() };
}

export async function closeDatabase() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbAdapter = null;
  }
}
