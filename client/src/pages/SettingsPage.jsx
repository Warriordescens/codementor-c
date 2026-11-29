import { ArrowLeft, Check, Cloud, Eye, HardDrive, Loader2, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { t, UI_LANGUAGES } from '../i18n';
import { ACCENTS, COLORBLIND_MODES, getColorblindMode, getTone, TONES } from '../theme';
import { BrandMark } from '../components/auth/AuthLayout';
import Button from '../components/ui/Button';

function Section({ title, description, children }) {
  return (
    <section className="glass-panel rounded-2xl p-5">
      <h2 className="text-base font-bold text-white">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-slate-400">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Preview() {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-slate-700" />
        <span className="h-2 w-2 rounded-full bg-slate-700" />
        <span className="ml-1 font-mono text-[10px] text-slate-500">preview.c</span>
      </div>
      <div className="space-y-3 p-4">
        <div className="font-mono text-sm text-slate-200">
          <span className="text-indigo-400">~/</span>codementor<span className="text-indigo-400">.c</span>
          <span className="caret" aria-hidden="true" />
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-lg border border-indigo-400/60 bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
            {t('Botón principal')}
          </span>
          <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100">
            {t('Secundario')}
          </span>
          <span className="rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-1 text-[11px] text-indigo-300">
            {t('Etiqueta')}
          </span>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 font-mono text-xs text-slate-300">
          <span className="text-rose-400">for</span> (<span className="text-cyan-400">int</span> i = 0; i{' '}
          <span className="rounded bg-indigo-500/20 px-1 text-indigo-300 ring-1 ring-indigo-400/40">&lt;=</span> n; i++)
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            {t('Correcto')}
          </span>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
            {t('Aviso')}
          </span>
          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
            {t('Error')}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage({ embedded = false, backHref, backLabel }) {
  const { isAuthenticated } = useAuth();
  const { prefs, updatePrefs, resetPrefs, saving } = usePreferences();

  const content = (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {(!embedded || backHref) && (
            <a href={backHref || '#/'} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> {backLabel || t('Volver')}
            </a>
          )}
          <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">{t('Configuración')}</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            {isAuthenticated ? <Cloud className="h-3.5 w-3.5" /> : <HardDrive className="h-3.5 w-3.5" />}
            {isAuthenticated
              ? t('Tus cambios se guardan en tu cuenta y te siguen a cualquier equipo.')
              : t('Sin iniciar sesión, los cambios se guardan en este navegador.')}
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={resetPrefs}>
          <RotateCcw className="h-3.5 w-3.5" /> {t('Restablecer colores')}
        </Button>
      </div>

      <Section title={t('Idioma')} description={t('Cambiar el idioma recarga la página.')}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label={t('Idioma')}>
          {UI_LANGUAGES.map((lang) => {
            const active = prefs.language === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updatePrefs({ language: lang.id })}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${
                  active ? 'border-indigo-500/60 bg-indigo-500/10 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span>
                  {lang.name}
                  <span className="ml-2 font-mono text-[11px] font-normal text-slate-500">{lang.id}</span>
                </span>
                {active && <Check className="h-4 w-4 text-indigo-300" />}
              </button>
            );
          })}
        </div>
      </Section>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Section title={t('Color principal')} description={t('El color de los botones, enlaces y detalles destacados.')}>
            <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={t('Color principal')}>
              {ACCENTS.map((a) => {
                const active = prefs.accent === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={t(a.name)}
                    onClick={() => updatePrefs({ accent: a.id })}
                    className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-3 py-2.5 transition ${
                      active ? 'border-slate-500 bg-slate-800/70' : 'border-transparent hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-slate-900"
                      style={{ backgroundColor: a.base, '--tw-ring-color': active ? a.base : 'transparent' }}
                    >
                      {active && <Check className="h-4 w-4 text-slate-950" />}
                    </span>
                    <span className="text-[11px] text-slate-300">{t(a.name)}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title={t('Tono de fondo')} description={t('La base sobre la que se dibuja toda la web.')}>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('Tono de fondo')}>
              {TONES.map((tone) => {
                const active = getTone(prefs.tone).id === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updatePrefs({ tone: tone.id })}
                    className={`cursor-pointer overflow-hidden rounded-xl border text-left transition ${
                      active ? 'border-indigo-500/60 ring-1 ring-indigo-500/40' : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex h-12">
                      {[10, 9, 8, 6, 3].map((i) => (
                        <span key={i} className="flex-1" style={{ backgroundColor: tone.scale[i] }} />
                      ))}
                    </div>
                    <div className="bg-slate-900/80 px-3 py-2">
                      <div className="flex items-center justify-between text-sm font-semibold text-white">
                        {t(tone.name)}
                        {active && <Check className="h-4 w-4 text-indigo-300" />}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{t(tone.description)}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section
            title={
              <span className="inline-flex items-center gap-2">
                <Eye className="h-4 w-4 text-indigo-300" />
                {t('Modo para daltónicos')}
              </span>
            }
            description={t('Adapta los colores de éxito, error y advertencia para distinguirlos con claridad.')}
          >
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('Modo para daltónicos')}>
              {COLORBLIND_MODES.map((cb) => {
                const active = getColorblindMode(prefs.colorblind).id === cb.id;
                return (
                  <button
                    key={cb.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updatePrefs({ colorblind: cb.id })}
                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                      active ? 'border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/40' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <span>{t(cb.name)}</span>
                        <span className="inline-flex items-center gap-1">
                          {cb.preview.map((hex) => (
                            <span key={hex} className="h-2.5 w-2.5 rounded-full border border-white/15" style={{ backgroundColor: hex }} />
                          ))}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{t(cb.description)}</p>
                    </div>
                    {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />}
                  </button>
                );
              })}
            </div>
          </Section>
        </div>

        <div className="lg:sticky lg:top-[120px]">
          <p className="mb-2 text-xs font-semibold text-slate-400">{t('Vista previa')}</p>
          <Preview />
        </div>
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <div className="bg-ide-grid min-h-screen px-4 py-6 sm:px-6">
      <header className="mx-auto mb-8 flex max-w-4xl items-center justify-between">
        <BrandMark />
        <a href="#/login" className="text-sm font-medium text-slate-300 hover:text-white">
          {t('Iniciar sesión')}
        </a>
      </header>
      {content}
    </div>
  );
}
