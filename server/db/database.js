import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { CHALLENGES_CATALOG } from '../services/evaluator.js';
import { seedSimulatedActivity } from '../services/simulated.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCHEMA_PATH = path.join(__dirname, 'schema.pg.sql');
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
export const DB_ENGINE = 'PostgreSQL 16 (Docker · codementor-c-postgres:5433)';
let currentDbEngine = DB_ENGINE;

export function getDbEngine() {
  return currentDbEngine;
}

function formatEngineLabel(connectionString) {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname || 'localhost';
    const port = parsed.port || '5432';
    const dbName = (parsed.pathname || '/codementor_c').replace(/^\//, '') || 'codementor_c';
    return `PostgreSQL 16 (Docker · ${host}:${port}/${dbName})`;
  } catch {
    return DB_ENGINE;
  }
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
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    dbAdapter = createAdapter(poolInstance);
  }

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await dbAdapter.exec(schemaSql);

  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  await dbAdapter.exec(seedSql);

  await seedChallenges(dbAdapter);
  await seedSimulatedActivity(dbAdapter);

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

export function formatUserRow(row, globalPedagogyMode = 'socratic') {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    auth0Id: row.auth0_id || null,
    email: row.email,
    name: row.name,
    role: row.role,
    classGroup: row.class_group || '1º DAW',
    pedagogyMode: row.pedagogy_mode || null,
    effectivePedagogyMode: row.pedagogy_mode || globalPedagogyMode,
    isSimulated: Boolean(row.is_simulated),
    avatarColor: row.avatar_color || '#6366f1',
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
    initialBlocks: JSON.parse(row.initial_blocks_json),
    testCases: JSON.parse(row.test_cases_json),
  };
}

export async function resetDemoData(db = getDb()) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('TRUNCATE TABLE chat_logs, submissions, analytics, users RESTART IDENTITY CASCADE');
    await client.query("DELETE FROM settings WHERE key = 'global_pedagogy_mode'");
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
  return { ok: true, timestamp: new Date().toISOString() };
}

export async function closeDatabase() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbAdapter = null;
  }
}
