import { useMemo, useState } from 'react';
import { Check, Code2, Copy, Eye, EyeOff, Link2 } from 'lucide-react';
import { buildCLines } from '../../utils/formatters';
import { getLanguageMeta, highlightCode } from '../../utils/languages';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import { t as tr } from '../../i18n';

const CHALLENGE_FILENAMES = {
  'guardia-acceso': 'guardia_acceso.c',
  'suma-incompleta': 'suma_incompleta.c',
  'valor-fantasma': 'valor_fantasma.c',
  'intercambio-fallido': 'intercambio_punteros.c',
};

export default function CodeViewer({
  challenge,
  blocks = [],
  isOpen = false,
  activeBlockId,
  onToggle,
  onHoverBlock,
}) {
  const [copied, setCopied] = useState(false);
  const lang = getLanguageMeta(challenge?.language);

  const { lines, fullCode } = useMemo(
    () => buildCLines(challenge, blocks),
    [challenge, blocks]
  );

  const highlightedLines = useMemo(
    () =>
      lines.map((line) => ({
        ...line,
        html: highlightCode(line.code, lang.id),
      })),
    [lines, lang.id]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted environments
    }
  };

  return (
    <div className="glass-panel overflow-hidden rounded-2xl">
      {/* Header & Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/90 bg-slate-900/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">{tr('Código')} {lang.name} equivalente</h3>
              <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                {CHALLENGE_FILENAMES[challenge?.slug] ||
                  (challenge?.slug ? `${challenge.slug.replace(/-/g, '_')}.${lang.ext}` : `solucion.${lang.ext}`)}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {isOpen
                ? tr('Pasa el cursor sobre cualquier línea o bloque para ver su correspondencia')
                : tr('Despliega el código {0} real generado por tus bloques cuando quieras inspeccionarlo', [lang.name])}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOpen && (
            <Button variant="ghost" size="xs" onClick={handleCopy} title={tr('Copiar código {0}', [lang.name])}>
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">{tr('Copiado')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{tr('Copiar')}</span>
                </>
              )}
            </Button>
          )}
          <Button
            variant={isOpen ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => onToggle?.(!isOpen)}
          >
            {isOpen ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                {tr('Ocultar código')} {lang.name}
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                {tr('Mostrar código')} {lang.name}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Body */}
      {isOpen ? (
        <div className="bg-slate-950 py-3 animate-fade-in">
          <div className="mb-2 flex items-center justify-between px-4">
            <Badge tone="cyan">
              <Link2 className="h-3 w-3" />
              {tr('Sincronización bidireccional activa')}
            </Badge>
            <span className="font-mono text-[10px] text-slate-500">{lang.label} · {lines.length} {tr('líneas')}</span>
          </div>

          <div className="overflow-x-auto font-mono text-xs leading-6 sm:text-[13px]">
            {highlightedLines.map((line) => {
              const isSynced = Boolean(line.blockId && activeBlockId === line.blockId);
              const isInteractive = Boolean(line.blockId);

              return (
                <div
                  key={line.lineNumber}
                  onMouseEnter={() => isInteractive && onHoverBlock?.(line.blockId)}
                  onMouseLeave={() => isInteractive && onHoverBlock?.(null)}
                  className={`flex items-center px-4 py-0.5 transition-all duration-100 ${
                    isSynced
                      ? 'code-line-active'
                      : isInteractive
                        ? 'cursor-pointer hover:bg-slate-800/45'
                        : 'opacity-70'
                  }`}
                >
                  <span
                    className={`mr-4 w-6 shrink-0 text-right text-[11px] select-none ${
                      isSynced ? 'font-bold text-indigo-300' : 'text-slate-600'
                    }`}
                  >
                    {line.lineNumber}
                  </span>
                  <pre className="m-0 flex-1 whitespace-pre">
                    <code
                      className={`hljs language-${lang.hljs}`}
                      dangerouslySetInnerHTML={{ __html: line.html }}
                    />
                  </pre>
                  {isSynced && (
                    <span className="ml-3 shrink-0 rounded bg-indigo-500/25 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-indigo-200">
                      bloque activo
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 px-4 py-3.5 text-xs text-slate-400">
          <span>
            {tr('El código')} {lang.name} se traduce en tiempo real mientras editas tus bloques. Consultar el código
            te ayuda a conectar la lógica visual con la sintaxis real de {lang.name}.
          </span>
          <button
            type="button"
            onClick={() => onToggle?.(true)}
            className="cursor-pointer font-semibold text-cyan-300 underline-offset-4 hover:text-cyan-200 hover:underline"
          >
            {tr('Ver código')} {lang.name} ahora →
          </button>
        </div>
      )}
    </div>
  );
}
