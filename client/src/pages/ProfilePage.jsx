import { useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, KeyRound, Save, Trash2, Upload, User } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useClassroom } from '../context/ClassroomContext';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import UserAvatar from '../components/ui/UserAvatar';
import { ROLE_META } from '../utils/formatters';
import { t as tr } from '../i18n';

const AVATAR_SWATCHES = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#ec4899',
  '#f59e0b',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
];

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const TARGET_SIZE = 256;
const MAX_DATA_URL_LENGTH = 266_000; // ~200 KB en binario

const inputClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400/70';

function Section({ icon: Icon, title, description, children }) {
  return (
    <section className="glass-panel rounded-2xl p-5">
      <div className="flex items-start gap-2.5">
        {Icon && (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/25">
            <Icon className="h-4 w-4" />
          </div>
        )}
        <div>
          <h2 className="text-base font-bold text-white">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-400">{description}</p>}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

async function cropAndCompressAvatar(file) {
  if (!file) throw new Error(tr('Selecciona una imagen.'));
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error(tr('Formato no válido. Usa una imagen PNG, JPG o WebP.'));
  }

  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(tr('No se pudo leer la imagen seleccionada.')));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(tr('No se pudo abrir la imagen seleccionada.')));
    el.src = rawDataUrl;
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  const side = Math.min(width, height);
  const sx = Math.floor((width - side) / 2);
  const sy = Math.floor((height - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

  let output = canvas.toDataURL('image/webp', 0.84);
  const mime = output.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  if (mime === 'image/jpeg') {
    output = canvas.toDataURL('image/jpeg', 0.84);
  }

  let quality = 0.72;
  while (output.length > MAX_DATA_URL_LENGTH && quality >= 0.36) {
    output = canvas.toDataURL(mime, quality);
    quality -= 0.12;
  }

  if (output.length > MAX_DATA_URL_LENGTH) {
    throw new Error(tr('La imagen comprimida supera el límite de 200 KB. Prueba con otra foto.'));
  }

  return output;
}

export default function ProfilePage({ homeHref = '#/' }) {
  const { user, role, updateUser } = useAuth();
  const { classrooms } = useClassroom();
  const fileInputRef = useRef(null);

  // Foto de perfil
  const [previewDataUrl, setPreviewDataUrl] = useState(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState(null);
  const [avatarNotice, setAvatarNotice] = useState(null);

  // Datos del perfil
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#6366f1');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState({});
  const [profileNotice, setProfileNotice] = useState(null);

  // Contraseña
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
  const [passwordNotice, setPasswordNotice] = useState(null);

  const roleMeta = ROLE_META[role] || ROLE_META.student;

  const onSelectFile = async (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarNotice(null);
    try {
      const processed = await cropAndCompressAvatar(file);
      setPreviewDataUrl(processed);
    } catch (err) {
      setAvatarError(err.message || tr('No se pudo procesar la imagen.'));
    }
  };

  const handleUploadAvatar = async () => {
    if (!previewDataUrl) return;
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarNotice(null);
    try {
      const res = await api.uploadAvatar(previewDataUrl);
      updateUser(res.user);
      setPreviewDataUrl(null);
      setAvatarNotice(tr('Foto de perfil actualizada.'));
    } catch (err) {
      setAvatarError(err.message || tr('No se pudo guardar la foto de perfil.'));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleDeleteAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarNotice(null);
    try {
      const res = await api.deleteAvatar();
      updateUser(res.user);
      setPreviewDataUrl(null);
      setAvatarNotice(tr('Foto de perfil eliminada.'));
    } catch (err) {
      setAvatarError(err.message || tr('No se pudo quitar la foto de perfil.'));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileError(null);
    setProfileFieldErrors({});
    setProfileNotice(null);
    try {
      const res = await api.updateProfile({
        name: name.trim(),
        email: email.trim(),
        avatarColor,
      });
      updateUser(res.user);
      setName(res.user.name || '');
      setEmail(res.user.email || '');
      setAvatarColor(res.user.avatarColor || avatarColor);
      setProfileNotice(tr('Perfil actualizado correctamente.'));
    } catch (err) {
      const details = err.data?.details;
      if (Array.isArray(details) && details.length) {
        setProfileFieldErrors(Object.fromEntries(details.map((d) => [d.path, d.message])));
      } else if (err.data?.field) {
        setProfileFieldErrors({ [err.data.field]: err.message });
      } else {
        setProfileError(err.message || tr('No se pudo actualizar el perfil.'));
      }
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordFieldErrors({});
    setPasswordNotice(null);

    if (newPassword !== confirmPassword) {
      setPasswordFieldErrors({ confirmPassword: tr('Las contraseñas no coinciden.') });
      return;
    }

    setPasswordBusy(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice(tr('Contraseña actualizada correctamente.'));
    } catch (err) {
      const details = err.data?.details;
      if (Array.isArray(details) && details.length) {
        setPasswordFieldErrors(Object.fromEntries(details.map((d) => [d.path, d.message])));
      } else if (err.data?.field) {
        setPasswordFieldErrors({ [err.data.field]: err.message });
      } else {
        setPasswordError(err.message || tr('No se pudo cambiar la contraseña.'));
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <a href={homeHref} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver al aula')}
        </a>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Mi perfil')}</h1>
          <Badge tone={role === 'admin' ? 'fuchsia' : role === 'teacher' ? 'cyan' : 'indigo'}>
            {roleMeta.label}
          </Badge>
          {user?.username && <span className="font-mono text-xs text-slate-400">@{user.username}</span>}
        </div>
        <p className="mt-0.5 text-xs text-slate-400">
          {tr('Personaliza tu foto, tus datos visibles y tu contraseña de acceso.')}
        </p>
        {classrooms.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">{tr('Mis clases:')}</span>
            {classrooms.map((c) => (
              <Badge key={c.id} tone="slate">
                {c.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Foto de perfil */}
      <Section
        icon={Camera}
        title={tr('Foto de perfil')}
        description={tr('Se recorta automáticamente en cuadrado (256×256) y se optimiza antes de subirla.')}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative self-start cursor-pointer rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-400/70"
            title={tr('Cambiar foto de perfil')}
          >
            <UserAvatar
              name={name || user?.name}
              username={user?.username}
              avatarUrl={previewDataUrl || user?.avatarUrl}
              avatarColor={avatarColor}
              size="2xl"
            />
            <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-950/60 opacity-0 transition group-hover:opacity-100">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={onSelectFile}
            />

            {previewDataUrl ? (
              <div className="space-y-2">
                <p className="text-xs text-indigo-200">
                  {tr('Vista previa lista. Guarda para aplicar tu nueva foto de perfil.')}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={handleUploadAvatar} loading={avatarBusy}>
                    {!avatarBusy && <Upload className="h-3.5 w-3.5" />}
                    {tr('Guardar foto')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={avatarBusy}
                  >
                    {tr('Elegir otra')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPreviewDataUrl(null)}
                    disabled={avatarBusy}
                  >
                    {tr('Cancelar')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={avatarBusy}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {user?.avatarUrl ? tr('Cambiar foto') : tr('Subir foto')}
                  </Button>
                  {user?.avatarUrl && (
                    <Button variant="danger" size="sm" onClick={handleDeleteAvatar} loading={avatarBusy}>
                      {!avatarBusy && <Trash2 className="h-3.5 w-3.5" />}
                      {tr('Quitar foto')}
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  {tr('Formatos admitidos: PNG, JPG o WebP · Máximo 200 KB tras compresión.')}
                </p>
              </div>
            )}

            {avatarNotice && <p className="text-xs text-emerald-300">{avatarNotice}</p>}
            {avatarError && <p className="text-xs text-rose-300">{avatarError}</p>}
          </div>
        </div>
      </Section>

      {/* Datos personales */}
      <Section
        icon={User}
        title={tr('Información personal')}
        description={tr('Tu nombre y color de avatar aparecen en tus clases, entregas y mensajes.')}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Nombre completo')}</span>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={120}
              />
              {profileFieldErrors.name && (
                <span className="mt-1 block text-[11px] text-rose-300">{profileFieldErrors.name}</span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">
                {tr('Correo electrónico (opcional)')}
              </span>
              <input
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr('nombre@centro.edu')}
              />
              {profileFieldErrors.email && (
                <span className="mt-1 block text-[11px] text-rose-300">{profileFieldErrors.email}</span>
              )}
            </label>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold text-slate-300">
              {tr('Color de avatar (cuando no usas foto)')}
            </span>
            <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={tr('Color de avatar')}>
              {AVATAR_SWATCHES.map((hex) => {
                const active = avatarColor?.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAvatarColor(hex)}
                    className={`avatar-soft flex h-8 w-8 cursor-pointer items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-slate-900 transition ${
                      active ? 'scale-105 ring-white/80' : 'ring-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {profileNotice && <p className="text-xs text-emerald-300">{profileNotice}</p>}
          {profileError && <p className="text-xs text-rose-300">{profileError}</p>}

          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={profileBusy}>
              {!profileBusy && <Save className="h-3.5 w-3.5" />}
              {tr('Guardar cambios')}
            </Button>
          </div>
        </form>
      </Section>

      {/* Cambiar contraseña */}
      <Section
        icon={KeyRound}
        title={tr('Cambiar contraseña')}
        description={tr('Usa una contraseña segura de al menos 6 caracteres.')}
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">
                {tr('Contraseña actual')}
              </span>
              <input
                type="password"
                className={inputClass}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              {passwordFieldErrors.currentPassword && (
                <span className="mt-1 block text-[11px] text-rose-300">
                  {passwordFieldErrors.currentPassword}
                </span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">
                {tr('Nueva contraseña')}
              </span>
              <input
                type="password"
                className={inputClass}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />
              {passwordFieldErrors.newPassword && (
                <span className="mt-1 block text-[11px] text-rose-300">
                  {passwordFieldErrors.newPassword}
                </span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">
                {tr('Confirmar nueva contraseña')}
              </span>
              <input
                type="password"
                className={inputClass}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />
              {passwordFieldErrors.confirmPassword && (
                <span className="mt-1 block text-[11px] text-rose-300">
                  {passwordFieldErrors.confirmPassword}
                </span>
              )}
            </label>
          </div>

          {passwordNotice && <p className="text-xs text-emerald-300">{passwordNotice}</p>}
          {passwordError && <p className="text-xs text-rose-300">{passwordError}</p>}

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" size="sm" loading={passwordBusy}>
              {!passwordBusy && <KeyRound className="h-3.5 w-3.5" />}
              {tr('Actualizar contraseña')}
            </Button>
          </div>
        </form>
      </Section>
    </div>
  );
}
