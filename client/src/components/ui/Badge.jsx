const TONES = {
  slate: 'bg-slate-800/80 text-slate-300 border-slate-700/80',
  indigo: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  violet: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35',
};

const DOT_TONES = {
  slate: 'bg-slate-400',
  indigo: 'bg-indigo-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  cyan: 'bg-cyan-400',
  violet: 'bg-violet-400',
  fuchsia: 'bg-fuchsia-400',
};

export default function Badge({
  children,
  tone = 'slate',
  dot = false,
  pulse = false,
  className = '',
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight ${
        TONES[tone] || TONES.slate
      } ${className}`}
    >
      {dot && (
        <span className="relative flex h-2 w-2">
          {pulse && (
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 ${
                DOT_TONES[tone] || DOT_TONES.slate
              }`}
            />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              DOT_TONES[tone] || DOT_TONES.slate
            }`}
          />
        </span>
      )}
      {children}
    </span>
  );
}
