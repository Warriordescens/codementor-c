import { signValue } from './accounts.js';

/** Tamaño máximo de una foto de perfil o banner ya comprimido en el navegador. */
export const MAX_AVATAR_BYTES = 300 * 1024;
export const MAX_BANNER_BYTES = 450 * 1024;
const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** URL firmada de la foto: <img> no puede enviar el token, así que la firma hace de permiso. */
export function avatarUrlFor(userId, version) {
  const v = Number(version || 0);
  if (!v) return null;
  return `/api/avatars/${Number(userId)}?v=${v}&s=${signValue(`avatar:${Number(userId)}:${v}`)}`;
}

export function isValidAvatarSignature(userId, version, signature) {
  return signature === signValue(`avatar:${Number(userId)}:${Number(version)}`);
}

/** URL firmada del banner de perfil. */
export function bannerUrlFor(userId, version) {
  const v = Number(version || 0);
  if (!v) return null;
  return `/api/banners/${Number(userId)}?v=${v}&s=${signValue(`banner:${Number(userId)}:${v}`)}`;
}

export function isValidBannerSignature(userId, version, signature) {
  return signature === signValue(`banner:${Number(userId)}:${Number(version)}`);
}

/** Valida una data URL de imagen y devuelve { mime, buffer } o lanza un error con mensaje. */
export function parseAvatarDataUrl(dataUrl, maxBytes = MAX_AVATAR_BYTES) {
  const m = String(dataUrl || '').match(DATA_URL_RE);
  if (!m) throw Object.assign(new Error('Formato de imagen no válido (usa PNG, JPG o WebP).'), { status: 400 });
  const buffer = Buffer.from(m[2], 'base64');
  if (buffer.length > maxBytes) {
    throw Object.assign(new Error(`La imagen es demasiado grande (máx. ${Math.round(maxBytes / 1024)} KB).`), { status: 400 });
  }
  return { mime: m[1], buffer };
}
