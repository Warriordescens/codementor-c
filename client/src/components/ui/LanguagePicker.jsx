import { LANGUAGE_LIST } from '../../utils/languages';
import { t } from '../../i18n';

/** Selector segmentado de lenguaje: C · Java · Python. */
export default function LanguagePicker({ value, onChange, disabled = false, label = t('Lenguaje de programación') }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-semibold text-slate-300">{label}</span>
      <div className="inline-flex w-full rounded-xl border border-slate-700/80 bg-slate-950/70 p-1" role="radiogroup" aria-label={label}>
        {LANGUAGE_LIST.map((lang) => {
          const active = value === lang.id;
          return (
            <button
              key={lang.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(lang.id)}
              className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition disabled:cursor-not-allowed ${
                active ? 'bg-indigo-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {lang.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
