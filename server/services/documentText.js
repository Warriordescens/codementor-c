import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';

/** Tipos de apuntes admitidos y cómo se extrae su texto. */
const SUPPORTED = {
  pdf: 'pdf',
  docx: 'docx',
  txt: 'text',
  md: 'text',
  c: 'text',
  h: 'text',
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_STORED_CHARS = 120_000;
export const ACCEPTED_EXTENSIONS = Object.keys(SUPPORTED).map((e) => `.${e}`);

export class DocumentError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split(String.fromCharCode(0))
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extrae el texto de un archivo de apuntes.
 * @param {string} filename nombre original (para deducir el tipo)
 * @param {Buffer} buffer contenido del archivo
 */
export async function extractDocumentText(filename, buffer) {
  const ext = String(filename).toLowerCase().split('.').pop();
  const kind = SUPPORTED[ext];
  if (!kind) {
    throw new DocumentError(`Formato no admitido (.${ext}). Usa ${ACCEPTED_EXTENSIONS.join(', ')}.`);
  }
  if (!buffer?.length) throw new DocumentError('El archivo está vacío.');
  if (buffer.length > MAX_FILE_BYTES) throw new DocumentError('El archivo supera el máximo de 10 MB.');

  let text = '';
  try {
    if (kind === 'pdf') {
      text = (await pdfParse(buffer)).text;
    } else if (kind === 'docx') {
      text = (await mammoth.extractRawText({ buffer })).value;
    } else {
      text = buffer.toString('utf8');
    }
  } catch {
    throw new DocumentError('No se pudo leer el archivo. Comprueba que no está dañado ni protegido con contraseña.');
  }

  const clean = normalizeText(text);
  if (clean.length < 20) {
    throw new DocumentError(
      'No se ha encontrado texto en el archivo. Si es un PDF escaneado (imágenes), súbelo como texto o Word.'
    );
  }
  return { text: clean.slice(0, MAX_STORED_CHARS), truncated: clean.length > MAX_STORED_CHARS, kind };
}
