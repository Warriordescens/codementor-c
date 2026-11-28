import { Terminal } from 'lucide-react';

export function BrandMark({ onClick }) {
  return (
    <a href="#/" onClick={onClick} className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-lg shadow-indigo-500/30">
        <Terminal className="h-5 w-5 text-white" />
      </div>
      <span className="text-lg font-extrabold tracking-tight text-white">
        CodeMentor <span className="text-indigo-400">C</span>
      </span>
    </a>
  );
}

export function FormField({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-300">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-[11px] text-rose-300">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-indigo-400/70 focus:ring-2 focus:ring-indigo-500/20';

export default function AuthLayout({ children, wide = false }) {
  return (
    <div className="bg-ide-grid relative min-h-screen overflow-hidden px-4 py-8 sm:px-6">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[720px] max-w-full -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl" />
      <div className="relative mx-auto max-w-6xl">
        <div className="mb-10">
          <BrandMark />
        </div>
        <div className={`mx-auto ${wide ? 'max-w-3xl' : 'max-w-md'}`}>{children}</div>
      </div>
    </div>
  );
}
