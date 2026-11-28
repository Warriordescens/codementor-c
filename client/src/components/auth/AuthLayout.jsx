export function BrandMark({ onClick }) {
  return (
    <a href="#/" onClick={onClick} className="group inline-flex items-center font-mono text-base text-slate-200">
      <span className="text-indigo-400">~/</span>
      <span className="font-semibold">codementor</span>
      <span className="text-indigo-400">.c</span>
      <span className="caret text-indigo-400" aria-hidden="true" />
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

export default function AuthLayout({ children, wide = false }) {
  return (
    <div className="bg-ide-grid relative min-h-screen overflow-hidden px-4 py-8 sm:px-6">
      <div className="relative mx-auto max-w-6xl">
        <div className="mb-10">
          <BrandMark />
        </div>
        <div className={`mx-auto ${wide ? 'max-w-3xl' : 'max-w-md'}`}>{children}</div>
      </div>
    </div>
  );
}
