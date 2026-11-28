#!/usr/bin/env node
/**
 * CodeMentor C — Diagnóstico de entorno, PostgreSQL (Supabase) y Auth0/OpenAI
 * Cero dependencias externas. Compatible con Node.js 22.5+.
 *
 * SEGURIDAD: Este script NUNCA imprime valores de claves ni secretos de .env.
 */

'use strict';

const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const APP_URL = 'http://localhost:5173';
const DEFAULT_DB_URL = 'postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c';

function parseNodeVersion(versionStr) {
  const [major = 0, minor = 0, patch = 0] = versionStr.split('.').map(Number);
  return { major, minor, patch };
}

function isNodeSupported(versionStr) {
  const { major, minor } = parseNodeVersion(versionStr);
  return major > 22 || (major === 22 && minor >= 5);
}

function parseEnvKeysPresence(filePath) {
  const present = new Map();
  let databaseUrl = '';
  if (!fs.existsSync(filePath)) {
    return { exists: false, present, databaseUrl };
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1).trim();
    }
    if (key) {
      present.set(key, val.length > 0);
      if (key === 'DATABASE_URL') databaseUrl = val;
    }
  }
  return { exists: true, present, databaseUrl };
}

function hasKey(envMap, key) {
  return Boolean(envMap.get(key) || (process.env[key] && process.env[key].trim().length > 0));
}

function checkTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function main() {
  console.log('==============================================================');
  console.log('  CodeMentor C — Diagnóstico de Entorno (check:env)');
  console.log('==============================================================\n');

  // 1. Node.js version
  const nodeVersion = process.versions.node;
  const nodeOk = isNodeSupported(nodeVersion);
  console.log(
    `1. Node.js: v${nodeVersion}  ${nodeOk ? '[LISTO] (>= 22.5)' : '[ERROR] Requiere Node.js >= 22.5'}`
  );

  // 2. .env file presence
  const { exists, present, databaseUrl } = parseEnvKeysPresence(ENV_PATH);
  console.log(
    `2. Archivo .env: ${exists ? '[ENCONTRADO] (.env en la raíz)' : '[NO ENCONTRADO] (se usará configuración por defecto)'}\n`
  );

  // 3. PostgreSQL (Supabase) check — solo host/puerto, nunca credenciales
  const dbUrlSet = hasKey(present, 'DATABASE_URL');
  const effectiveUrl = (process.env.DATABASE_URL || databaseUrl || DEFAULT_DB_URL).trim();
  let pgHost = '';
  let pgPort = 5432;
  let urlValid = true;
  try {
    const parsed = new URL(effectiveUrl);
    pgHost = parsed.hostname;
    pgPort = Number(parsed.port || 5432);
  } catch {
    urlValid = false;
  }
  const placeholder = /<[^>]+>/.test(effectiveUrl);
  const isSupabase = /supabase\.(co|com)/i.test(pgHost);
  const pgReachable = urlValid && !placeholder ? await checkTcpPort(pgHost, pgPort, 4000) : false;
  let pgStatus = '[ACCESIBLE]';
  if (!urlValid) pgStatus = '[URL INVÁLIDA — revisa DATABASE_URL]';
  else if (placeholder) pgStatus = '[SIN CONFIGURAR — sustituye <project-ref> y <PASSWORD> en .env]';
  else if (!pgReachable) pgStatus = '[NO RESPONDE — revisa DATABASE_URL / conexión a Internet]';
  console.log(
    `3. Base de Datos PostgreSQL (${isSupabase ? 'Supabase' : 'local'} · ${pgHost || '?'}:${pgPort}): ${pgStatus}`
  );
  console.log(
    `   - ${'DATABASE_URL'.padEnd(24)} ${dbUrlSet ? '[CONFIGURADA]' : '[POR DEFECTO localhost:5433]'}`
  );

  // 4. Auth0 check (without ever printing values)
  const auth0Keys = [
    'AUTH0_DOMAIN',
    'AUTH0_AUDIENCE',
    'VITE_AUTH0_DOMAIN',
    'VITE_AUTH0_CLIENT_ID',
  ];
  const auth0AllSet = auth0Keys.every((k) => hasKey(present, k));
  console.log(
    `\n4. Auth0 (Universal Login + JWT RS256): ${auth0AllSet ? '[LISTO]' : '[MODO DEMO]'}`
  );
  for (const key of auth0Keys) {
    const ok = hasKey(present, key);
    console.log(`   - ${key.padEnd(24)} ${ok ? '[CONFIGURADA]' : '[VACÍA]'}`);
  }

  // 5. OpenAI check (without ever printing the key)
  const openAiReady = hasKey(present, 'OPENAI_API_KEY');
  console.log(
    `\n5. OpenAI (Tutor de IA Socrática): ${openAiReady ? '[LISTO]' : '[MODO DEMO]'}`
  );
  console.log(
    `   - ${'OPENAI_API_KEY'.padEnd(24)} ${openAiReady ? '[CONFIGURADA]' : '[VACÍA]'}`
  );

  // 6. Auth0 URLs reference
  console.log('\n--------------------------------------------------------------');
  console.log('  URLs exactas para Auth0 Dashboard (SPA Settings)');
  console.log('--------------------------------------------------------------');
  console.log(`  Allowed Callback URLs : ${APP_URL}`);
  console.log(`  Allowed Logout URLs   : ${APP_URL}`);
  console.log(`  Allowed Web Origins   : ${APP_URL}`);
  console.log('  Post-Login Action     : scripts/auth0-post-login-action.js');
  console.log('==============================================================\n');

  if (!nodeOk) {
    process.exitCode = 1;
  }
}

main();
