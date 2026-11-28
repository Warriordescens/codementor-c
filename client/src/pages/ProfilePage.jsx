import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  Code2,
  ExternalLink,
  Github,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useClassroom } from '../context/ClassroomContext';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import UserAvatar from '../components/ui/UserAvatar';
import { ROLE_META } from '../utils/formatters';
import { getLanguageMeta } from '../utils/languages';
import { getLocale, t as tr } from '../i18n';

const AVATAR_SWATCHES = ['#6366f1', '#0ea5e9', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6', '#14b8a6', '#f97316'];

const BANNER_PRESETS = [
  { id: 'aurora', name: 'Aurora', style: 'linear-gradient(135deg, #312e81 0%, #4f46e5 45%, #06b6d4 100%)' },
  { id: 'ocean', name: 'Océano', style: 'linear-gradient(135deg, #0f172a 0%, #0369a1 55%, #14b8a6 100%)' },
  { id: 'sunset', name: 'Atardecer', style: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 50%, #f59e0b 100%)' },
  { id: 'forest', name: 'Bosque', style: 'linear-gradient(135deg, #064e3b 0%, #059669 55%, #84cc16 100%)' },
  { id: 'midnight', name: 'Medianoche', style: 'linear-gradient(135deg, #090d16 0%, #1e293b 50%, #475569 100%)' },
  { id: 'ember', name: 'Brasa', style: 'linear-gradient(135deg, #450a0a 0%, #be123c 55%, #f97316 100%)' },
  { id: 'rose', name: 'Lavanda', style: 'linear-gradient(135deg, #4c1d95 0%, #9333ea 50%, #ec4899 100%)' },
  { id: 'mono', name: 'Monocromo', style: 'linear-gradient(135deg, #18181b 0%, #3f3f46 55%, #71717a 100%)' },
];

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const TARGET_AVATAR_SIZE = 256;
const MAX_AVATAR_DATA_URL = 266_000;
const TARGET_BANNER_W = 960;
const TARGET_BANNER_H = 280;
const MAX_BANNER_DATA_URL = 450_000;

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

async function cropAndCompressImage(file, widthOut, heightOut, maxLen) {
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

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const targetRatio = widthOut / heightOut;
  const srcRatio = srcW / srcH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > targetRatio) {
    sw = Math.round(srcH * targetRatio);
    sx = Math.floor((srcW - sw) / 2);
  } else {
    sh = Math.round(srcW / targetRatio);
    sy = Math.floor((srcH - sh) / 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = widthOut;
  canvas.height = heightOut;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, widthOut, heightOut);

  let output = canvas.toDataURL('image/webp', 0.85);
  const mime = output.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  if (mime === 'image/jpeg') output = canvas.toDataURL('image/jpeg', 0.85);

  let quality = 0.72;
  while (output.length > maxLen && quality >= 0.36) {
    output = canvas.toDataURL(mime, quality);
    quality -= 0.12;
  }

  if (output.length > maxLen) {
    throw new Error(tr('La imagen comprimida supera el límite permitido. Prueba con otra foto.'));
  }
  return output;
}

function resolveBannerStyle(profile) {
  const preset = BANNER_PRESETS.find((p) => p.id === profile?.bannerPreset);
  if (preset) return { background: preset.style };
  const color = profile?.bannerColor || '#4f46e5';
  return { background: `linear-gradient(135deg, ${color} 0%, #0f172a 100%)` };
}

function ProfileShowcaseCard({ profile, classrooms = [], stats = null, messageHref = null }) {
  const roleMeta = ROLE_META[profile?.role] || ROLE_META.student;
  const bannerImg = profile?.bannerPreviewUrl || (profile?.bannerPreset === 'custom' ? profile?.bannerUrl : null);
  const favLang = profile?.favoriteLanguage ? getLanguageMeta(profile.favoriteLanguage) : null;
  const interests = Array.isArray(profile?.interests) ? profile.interests : [];
  const links = profile?.links || {};
  const joinedLabel = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(getLocale(), { month: 'short', year: 'numeric' })
    : null;

  return (
    <div className="glass-panel overflow-hidden rounded-2xl">
      <div className="relative h-36 w-full sm:h-44" style={bannerImg ? undefined : resolveBannerStyle(profile)}>
        {bannerImg && <img src={bannerImg} alt="" className="h-full w-full object-cover" />}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to top, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.08) 60%)' }}
        />
      </div>

      <div className="px-5 pb-5">
        <div className="-mt-11 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-end gap-3.5">
            <div className="rounded-2xl ring-4 ring-slate-900">
              <UserAvatar
                name={profile?.name}
                username={profile?.username}
                avatarUrl={profile?.avatarPreviewUrl || profile?.avatarUrl}
                avatarColor={profile?.avatarColor}
                size="2xl"
              />
            </div>
            <div className="pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-white sm:text-xl">{profile?.name || '—'}</h2>
                <Badge tone={profile?.role === 'admin' ? 'fuchsia' : profile?.role === 'teacher' ? 'cyan' : 'indigo'}>
                  {roleMeta.label}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-400">
                {profile?.username && <span className="font-mono">@{profile.username}</span>}
                {profile?.headline && <span className="text-slate-200">· {profile.headline}</span>}
              </div>
            </div>
          </div>

          {messageHref && (
            <a
              href={messageHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-indigo-400"
            >
              <MessageSquare className="h-3.5 w-3.5" /> {tr('Enviar mensaje')}
            </a>
          )}
        </div>

        {profile?.bio ? (
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-200">{profile.bio}</p>
        ) : (
          <p className="mt-4 text-xs italic text-slate-500">{tr('Sin descripción todavía.')}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
          {profile?.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-500" /> {profile.location}
            </span>
          )}
          {favLang && (
            <span className="inline-flex items-center gap-1">
              <Code2 className="h-3.5 w-3.5 text-indigo-300" /> {tr('Lenguaje favorito: {0}', [favLang.name])}
            </span>
          )}
          {joinedLabel && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-500" /> {tr('Miembro desde {0}', [joinedLabel])}
            </span>
          )}
          {links.github && (
            <a
              href={`https://github.com/${encodeURIComponent(links.github)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200"
            >
              <Github className="h-3.5 w-3.5" /> @{links.github}
            </a>
          )}
          {links.website && (
            <a
              href={links.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200"
            >
              <Globe className="h-3.5 w-3.5" /> {links.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {(interests.length > 0 || classrooms.length > 0 || stats) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {interests.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200"
                >
                  #{tag}
                </span>
              ))}
              {classrooms.map((c) => (
                <Badge key={c.id} tone="slate">
                  {c.name}
                </Badge>
              ))}
            </div>
            {stats && (
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span>
                  <strong className="text-slate-200">{stats.solvedChallenges}</strong> {tr('retos resueltos')}
                </span>
                <span>
                  <strong className="text-slate-200">{stats.totalSubmissions}</strong> {tr('entregas')}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage({ homeHref = '#/', profileUserId = null }) {
  const { user, role, updateUser } = useAuth();
  const { classrooms } = useClassroom();
  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const isViewingOther = Boolean(profileUserId && Number(profileUserId) !== Number(user?.id));
  const [otherProfile, setOtherProfile] = useState(null);
  const [otherLoading, setOtherLoading] = useState(isViewingOther);
  const [otherError, setOtherError] = useState(null);

  useEffect(() => {
    if (!isViewingOther) {
      setOtherProfile(null);
      setOtherLoading(false);
      setOtherError(null);
      return;
    }
    let cancelled = false;
    setOtherLoading(true);
    setOtherError(null);
    api
      .getUserProfile(profileUserId)
      .then((res) => {
        if (!cancelled) setOtherProfile(res.profile);
      })
      .catch((err) => {
        if (!cancelled) setOtherError(err.message || tr('No se pudo cargar el perfil.'));
      })
      .finally(() => {
        if (!cancelled) setOtherLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isViewingOther, profileUserId]);

  // Banner personalizado
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState(null);
  const [bannerPreset, setBannerPreset] = useState(user?.bannerPreset || 'aurora');
  const [bannerColor, setBannerColor] = useState(user?.bannerColor || '#4f46e5');
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerError, setBannerError] = useState(null);
  const [bannerNotice, setBannerNotice] = useState(null);

  // Foto de perfil
  const [previewDataUrl, setPreviewDataUrl] = useState(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState(null);
  const [avatarNotice, setAvatarNotice] = useState(null);

  // Datos del perfil
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#6366f1');
  const [headline, setHeadline] = useState(user?.headline || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [favoriteLanguage, setFavoriteLanguage] = useState(user?.favoriteLanguage ?? 'c');
  const [interests, setInterests] = useState(Array.isArray(user?.interests) ? user.interests : []);
  const [newInterest, setNewInterest] = useState('');
  const [github, setGithub] = useState(user?.links?.github || '');
  const [website, setWebsite] = useState(user?.links?.website || '');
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

  if (isViewingOther) {
    const messageArea = role === 'teacher' ? 'profesor' : role === 'student' ? 'alumno' : null;
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver')}
          </button>
        </div>

        {otherLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          </div>
        ) : otherError ? (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">{otherError}</div>
        ) : otherProfile ? (
          <ProfileShowcaseCard
            profile={otherProfile}
            classrooms={otherProfile.classrooms || []}
            stats={otherProfile.stats}
            messageHref={messageArea ? `#/${messageArea}/mensajes/${otherProfile.id}` : null}
          />
        ) : null}
      </div>
    );
  }

  const onSelectAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarNotice(null);
    try {
      const processed = await cropAndCompressImage(file, TARGET_AVATAR_SIZE, TARGET_AVATAR_SIZE, MAX_AVATAR_DATA_URL);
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

  const onSelectBanner = async (e) => {
    const file = e.target.files?.[0];
    if (bannerInputRef.current) bannerInputRef.current.value = '';
    if (!file) return;
    setBannerError(null);
    setBannerNotice(null);
    try {
      const processed = await cropAndCompressImage(file, TARGET_BANNER_W, TARGET_BANNER_H, MAX_BANNER_DATA_URL);
      setBannerPreviewUrl(processed);
      setBannerPreset('custom');
    } catch (err) {
      setBannerError(err.message || tr('No se pudo procesar la imagen.'));
    }
  };

  const handleUploadBanner = async () => {
    if (!bannerPreviewUrl) return;
    setBannerBusy(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const res = await api.uploadBanner(bannerPreviewUrl);
      updateUser(res.user);
      setBannerPreviewUrl(null);
      setBannerPreset(res.user.bannerPreset || 'custom');
      setBannerNotice(tr('Banner actualizado.'));
    } catch (err) {
      setBannerError(err.message || tr('No se pudo guardar el banner.'));
    } finally {
      setBannerBusy(false);
    }
  };

  const handleDeleteBanner = async () => {
    setBannerBusy(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const res = await api.deleteBanner();
      updateUser(res.user);
      setBannerPreviewUrl(null);
      setBannerPreset(res.user.bannerPreset || 'aurora');
      setBannerNotice(tr('Banner personalizado eliminado.'));
    } catch (err) {
      setBannerError(err.message || tr('No se pudo quitar el banner.'));
    } finally {
      setBannerBusy(false);
    }
  };

  const handleSelectBannerPreset = async (presetId) => {
    setBannerPreset(presetId);
    setBannerPreviewUrl(null);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const res = await api.updateProfile({ bannerPreset: presetId, bannerColor });
      updateUser(res.user);
      setBannerNotice(tr('Banner actualizado.'));
    } catch (err) {
      setBannerError(err.message || tr('No se pudo actualizar el banner.'));
    }
  };

  const addInterest = () => {
    const clean = newInterest.trim().slice(0, 24);
    if (!clean || interests.length >= 8) return;
    if (interests.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setNewInterest('');
      return;
    }
    setInterests((prev) => [...prev, clean]);
    setNewInterest('');
  };

  const removeInterest = (idx) => setInterests((prev) => prev.filter((_, i) => i !== idx));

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
        headline: headline.trim(),
        bio: bio.trim(),
        location: location.trim(),
        favoriteLanguage,
        bannerPreset,
        bannerColor,
        interests,
        links: { github: github.trim(), website: website.trim() },
      });
      updateUser(res.user);
      setName(res.user.name || '');
      setEmail(res.user.email || '');
      setAvatarColor(res.user.avatarColor || avatarColor);
      setHeadline(res.user.headline || '');
      setBio(res.user.bio || '');
      setLocation(res.user.location || '');
      setFavoriteLanguage(res.user.favoriteLanguage || '');
      setInterests(res.user.interests || []);
      setGithub(res.user.links?.github || '');
      setWebsite(res.user.links?.website || '');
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

  const liveProfile = {
    ...user,
    name: name || user?.name,
    avatarColor,
    avatarPreviewUrl: previewDataUrl,
    bannerPreset,
    bannerColor,
    bannerPreviewUrl,
    headline,
    bio,
    location,
    favoriteLanguage,
    interests,
    links: { github, website },
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <a href={homeHref} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver al aula')}
        </a>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Mi perfil')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">
          {tr('Personaliza tu banner, descripción, foto y detalles visibles para tus compañeros y profesores.')}
        </p>
      </div>

      {/* Vista previa en vivo tal como la ven otros usuarios */}
      <ProfileShowcaseCard profile={liveProfile} classrooms={classrooms} />

      {/* Banner de perfil */}
      <Section
        icon={ImageIcon}
        title={tr('Banner de perfil')}
        description={tr('Elige un diseño predefinido o sube una imagen panorámica propia (960×280).')}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {BANNER_PRESETS.map((p) => {
              const active = bannerPreset === p.id && !bannerPreviewUrl;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectBannerPreset(p.id)}
                  className={`group cursor-pointer overflow-hidden rounded-xl border text-left transition ${
                    active ? 'border-indigo-400 ring-2 ring-indigo-500/40' : 'border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="h-11 w-full" style={{ background: p.style }} />
                  <div className="flex items-center justify-between bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200">
                    <span>{tr(p.name)}</span>
                    {active && <Check className="h-3.5 w-3.5 text-indigo-300" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={onSelectBanner}
            />
            {bannerPreviewUrl ? (
              <>
                <Button size="xs" onClick={handleUploadBanner} loading={bannerBusy}>
                  <Upload className="h-3.5 w-3.5" /> {tr('Guardar banner')}
                </Button>
                <Button variant="secondary" size="xs" onClick={() => bannerInputRef.current?.click()} disabled={bannerBusy}>
                  {tr('Elegir otra')}
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setBannerPreviewUrl(null)} disabled={bannerBusy}>
                  {tr('Cancelar')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" size="xs" onClick={() => bannerInputRef.current?.click()} disabled={bannerBusy}>
                  <Upload className="h-3.5 w-3.5" /> {tr('Subir imagen de banner')}
                </Button>
                {user?.bannerUrl && (
                  <Button variant="danger" size="xs" onClick={handleDeleteBanner} loading={bannerBusy}>
                    <Trash2 className="h-3.5 w-3.5" /> {tr('Quitar banner')}
                  </Button>
                )}
              </>
            )}
            {bannerNotice && <span className="text-xs text-emerald-300">{bannerNotice}</span>}
            {bannerError && <span className="text-xs text-rose-300">{bannerError}</span>}
          </div>
        </div>
      </Section>

      {/* Foto de perfil */}
      <Section
        icon={Camera}
        title={tr('Foto de perfil')}
        description={tr('Se recorta automáticamente en cuadrado (256×256) y se optimiza antes de subirla.')}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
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
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={onSelectAvatar}
            />

            {previewDataUrl ? (
              <div className="space-y-2">
                <p className="text-xs text-indigo-200">{tr('Vista previa lista. Guarda para aplicar tu nueva foto de perfil.')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="xs" onClick={handleUploadAvatar} loading={avatarBusy}>
                    <Upload className="h-3.5 w-3.5" /> {tr('Guardar foto')}
                  </Button>
                  <Button variant="secondary" size="xs" onClick={() => avatarInputRef.current?.click()} disabled={avatarBusy}>
                    {tr('Elegir otra')}
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setPreviewDataUrl(null)} disabled={avatarBusy}>
                    {tr('Cancelar')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="xs" onClick={() => avatarInputRef.current?.click()} disabled={avatarBusy}>
                  <Upload className="h-3.5 w-3.5" /> {user?.avatarUrl ? tr('Cambiar foto') : tr('Subir foto')}
                </Button>
                {user?.avatarUrl && (
                  <Button variant="danger" size="xs" onClick={handleDeleteAvatar} loading={avatarBusy}>
                    <Trash2 className="h-3.5 w-3.5" /> {tr('Quitar foto')}
                  </Button>
                )}
              </div>
            )}

            <p className="text-[11px] text-slate-500">{tr('Formatos admitidos: PNG, JPG o WebP · Máximo 200 KB tras compresión.')}</p>
            {avatarNotice && <p className="text-xs text-emerald-300">{avatarNotice}</p>}
            {avatarError && <p className="text-xs text-rose-300">{avatarError}</p>}
          </div>
        </div>
      </Section>

      {/* Sobre ti y datos personales */}
      <Section
        icon={User}
        title={tr('Información personal y descripción')}
        description={tr('Tu descripción, titular, intereses y enlaces aparecen cuando otras personas visitan tu perfil.')}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Nombre completo')}</span>
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} required />
              {profileFieldErrors.name && <span className="mt-1 block text-[11px] text-rose-300">{profileFieldErrors.name}</span>}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Correo electrónico (opcional)')}</span>
              <input
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr('nombre@centro.edu')}
              />
              {profileFieldErrors.email && <span className="mt-1 block text-[11px] text-rose-300">{profileFieldErrors.email}</span>}
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Titular / Estado')}</span>
              <input
                className={inputClass}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                maxLength={100}
                placeholder={tr('Ej.: Estudiante de 1º DAW · Aprendiendo punteros')}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Ubicación o centro')}</span>
              <input
                className={inputClass}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={80}
                placeholder={tr('Ej.: Madrid · IES Tecnológico')}
              />
            </label>
          </div>

          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">{tr('Descripción / Sobre mí')}</span>
              <span className="text-[11px] text-slate-500">{bio.length}/400</span>
            </div>
            <textarea
              className={`${inputClass} min-h-[88px]`}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={400}
              placeholder={tr('Cuéntales a tus compañeros y profesores qué te gusta programar o en qué estás trabajando...')}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Lenguaje favorito')}</span>
              <select className={inputClass} value={favoriteLanguage} onChange={(e) => setFavoriteLanguage(e.target.value)}>
                <option value="">{tr('Sin preferencia')}</option>
                <option value="c">C</option>
                <option value="java">Java</option>
                <option value="python">Python</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">GitHub</span>
              <input
                className={inputClass}
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                maxLength={80}
                placeholder="usuario-github"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Sitio web')}</span>
              <input
                className={inputClass}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                maxLength={200}
                placeholder="https://..."
              />
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-300">
              <Sparkles className="mr-1 inline h-3.5 w-3.5 text-indigo-300" />
              {tr('Intereses / Etiquetas ({0}/8)', [interests.length])}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {interests.map((tag, idx) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-1 text-xs text-indigo-200"
                >
                  #{tag}
                  <button type="button" onClick={() => removeInterest(idx)} className="cursor-pointer text-indigo-300 hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            {interests.length < 8 && (
              <div className="mt-2 flex gap-2">
                <input
                  className={inputClass}
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addInterest();
                    }
                  }}
                  maxLength={24}
                  placeholder={tr('Ej.: Algoritmos, Videojuegos, Linux...')}
                />
                <Button type="button" variant="secondary" size="sm" onClick={addInterest}>
                  <Plus className="h-3.5 w-3.5" /> {tr('Añadir')}
                </Button>
              </div>
            )}
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold text-slate-300">{tr('Color de avatar (cuando no usas foto)')}</span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_SWATCHES.map((hex) => {
                const active = avatarColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAvatarColor(hex)}
                    className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition ${
                      active ? 'scale-110 border-white' : 'border-transparent hover:scale-105'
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
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Contraseña actual')}</span>
              <input
                type="password"
                className={inputClass}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              {passwordFieldErrors.currentPassword && (
                <span className="mt-1 block text-[11px] text-rose-300">{passwordFieldErrors.currentPassword}</span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Nueva contraseña')}</span>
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
                <span className="mt-1 block text-[11px] text-rose-300">{passwordFieldErrors.newPassword}</span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Confirmar nueva contraseña')}</span>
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
                <span className="mt-1 block text-[11px] text-rose-300">{passwordFieldErrors.confirmPassword}</span>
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
