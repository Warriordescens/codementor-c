import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { CHALLENGES_CATALOG } from '../services/evaluator.js';
import { seedSimulatedActivity } from '../services/simulated.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DB_PATH = path.join(__dirname, 'codementor.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const SEED_PATH = path.join(__dirname, 'seed.sql');

let dbInstance = null;
let currentDbPath = DEFAULT_DB_PATH;
export const DB_ENGINE = 'node:sqlite (DatabaseSync / SQLite 3)';
let activeDbEngine = DB_ENGINE;

export function getDbEngine() {
  return activeDbEngine;
}

function seedChallenges(db) {
  const stmt = db.prepare(`
    INSERT INTO challenges (
      slug, order_index, title, subtitle, concept, difficulty,
      description, goal_summary, c_wrapper_top, c_wrapper_bottom,
      initial_blocks_json, test_cases_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      order_index = excluded.order_index,
      title = excluded.title,
      subtitle = excluded.subtitle,
      concept = excluded.concept,
      difficulty = excluded.difficulty,
      description = excluded.description,
      goal_summary = excluded.goal_summary,
      c_wrapper_top = excluded.c_wrapper_top,
      c_wrapper_bottom = excluded.c_wrapper_bottom,
      initial_blocks_json = excluded.initial_blocks_json,
      test_cases_json = excluded.test_cases_json
  `);

  for (const ch of CHALLENGES_CATALOG) {
    stmt.run(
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
      JSON.stringify(ch.testCases)
    );
  }
}

function bootstrapDatabaseSchema(db) {
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  db.exec(seedSql);

  seedChallenges(db);
  seedSimulatedActivity(db);
}

function isReadOnlySandboxError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const message = String(err.message || '');
  if (code === 'EPERM' || code === 'EACCES') return true;
  if (code === 'ERR_SQLITE_ERROR' && /readonly/i.test(message)) return true;
  if (/readonly/i.test(message)) return true;
  return false;
}

export function initDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  currentDbPath = dbPath;

  if (dbPath === ':memory:') {
    const db = new DatabaseSync(':memory:');
    bootstrapDatabaseSchema(db);
    activeDbEngine = 'node:sqlite (DatabaseSync / SQLite 3 :memory:)';
    dbInstance = db;
    return db;
  }

  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
    bootstrapDatabaseSchema(db);
    activeDbEngine = DB_ENGINE;
    dbInstance = db;
    return db;
  } catch (err) {
    if (!isReadOnlySandboxError(err)) {
      throw err;
    }
    console.warn(
      '[CodeMentor C DB] Base de datos en disco de solo lectura; activando respaldo SQLite en memoria (:memory:)'
    );
    const memDb = new DatabaseSync(':memory:');
    bootstrapDatabaseSchema(memDb);
    currentDbPath = ':memory:';
    activeDbEngine = 'node:sqlite (DatabaseSync / SQLite 3 :memory: fallback)';
    dbInstance = memDb;
    return memDb;
  }
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase(currentDbPath);
  }
  return dbInstance;
}

export function getGlobalPedagogyMode(db = getDb()) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'global_pedagogy_mode'").get();
  return row?.value || 'socratic';
}

export function setGlobalPedagogyMode(mode, db = getDb()) {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES ('global_pedagogy_mode', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(mode, nowIso);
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

export function resetDemoData(db = getDb()) {
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM chat_logs;');
    db.exec('DELETE FROM submissions;');
    db.exec('DELETE FROM analytics;');
    db.exec('DELETE FROM users;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('users', 'submissions', 'analytics', 'chat_logs');");
    db.exec("DELETE FROM settings WHERE key = 'global_pedagogy_mode';");
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  db.exec(seedSql);
  seedChallenges(db);
  seedSimulatedActivity(db);
  return { ok: true, timestamp: new Date().toISOString() };
}

export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
