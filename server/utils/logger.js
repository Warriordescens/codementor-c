import crypto from 'node:crypto';

const REDACTED_KEYS = new Set(['authorization', 'password', 'token', 'secret', 'apikey', 'api_key']);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) continue;
    if (v instanceof Error) {
      out[k] = { message: v.message, name: v.name };
    } else {
      out[k] = v;
    }
  }
  return out;
}

function writeLog(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: String(message),
    ...sanitizeMeta(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (process.env.LOG_SILENT !== 'true') {
    console.log(line);
  }
}

export const logger = {
  info(message, meta) {
    writeLog('info', message, meta);
  },
  warn(message, meta) {
    writeLog('warn', message, meta);
  },
  error(message, meta) {
    writeLog('error', message, meta);
  },
};

export function requestContextMiddleware(req, res, next) {
  const reqId = req.headers['x-request-id']
    ? String(req.headers['x-request-id']).slice(0, 128)
    : crypto.randomUUID();
  req.id = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
}
