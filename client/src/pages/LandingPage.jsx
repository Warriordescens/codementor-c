import { LogIn, UserPlus } from 'lucide-react';
import { BrandMark } from '../components/auth/AuthLayout';

const FEATURES = [
  { title: 'bloques ↔ C', text: 'Montas la lógica con bloques y ves al momento el código C que sale.' },
  { title: 'un tutor que no te chafa', text: 'La IA te guía con preguntas y pistas, nunca te da la solución.' },
  { title: 'tu aula', text: 'Tareas, notas y mensajes con tu profe, todo en un sitio.' },
];

function CodeLine({ n, children }) {
  return (
    <div className="flex gap-4">
      <span className="w-4 shrink-0 text-right text-slate-600 select-none">{n}</span>
      <span className="whitespace-pre">{children}</span>
    </div>
  );
}

function EditorCard() {
  const kw = 'text-rose-400';
  const ty = 'text-cyan-400';
  const fn = 'text-amber-400';
  const num = 'text-fuchsia-400';
  const cm = 'italic text-slate-500';
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-left shadow-[0_20px_40px_-24px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="ml-2 font-mono text-[11px] text-slate-500">suma.c</span>
      </div>
      <div className="space-y-0.5 px-4 py-4 font-mono text-[12.5px] leading-6 text-slate-200 sm:text-[13px]">
        <CodeLine n={1}>
          <span className={cm}>{'// hoy toca bucles ☕'}</span>
        </CodeLine>
        <CodeLine n={2}>
          <span className={ty}>int</span> <span className={fn}>suma_hasta</span>(<span className={ty}>int</span> n) {'{'}
        </CodeLine>
        <CodeLine n={3}>
          {'    '}
          <span className={ty}>int</span> suma = <span className={num}>0</span>;
        </CodeLine>
        <CodeLine n={4}>
          {'    '}
          <span className={kw}>for</span> (<span className={ty}>int</span> i = <span className={num}>1</span>; i{' '}
          <span className="rounded bg-indigo-500/20 px-1 text-indigo-300 ring-1 ring-indigo-400/40">&lt;=</span> n; i++) {'{'}
        </CodeLine>
        <CodeLine n={5}>{'        suma += i;'}</CodeLine>
        <CodeLine n={6}>{'    }'}</CodeLine>
        <CodeLine n={7}>
          {'    '}
          <span className={kw}>return</span> suma;
        </CodeLine>
        <CodeLine n={8}>{'}'}</CodeLine>
      </div>
      <div className="border-t border-slate-800 px-4 py-2.5 font-mono text-[11px] text-slate-400">
        <span className="text-emerald-400">✓</span> 4/4 pruebas · <span className="text-slate-500">¿por qué &lt;= y no &lt;? pregúntale al tutor</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="bg-ide-grid flex min-h-screen flex-col px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <BrandMark />
        <div className="flex items-center gap-2">
          <a
            href="#/login"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <LogIn className="h-4 w-4" />
            Log in
          </a>
          <a
            href="#/registro"
            className="hidden items-center gap-1.5 rounded-lg border border-indigo-400/60 bg-indigo-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-indigo-400 sm:inline-flex"
          >
            <UserPlus className="h-4 w-4" />
            Create account
          </a>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 py-14 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="font-mono text-sm text-slate-500">
            <span className="text-indigo-400">$</span> ./aprender --lenguaje=c
          </p>
          <h1 className="mt-4 text-4xl leading-[1.12] font-bold text-white sm:text-5xl">
            Aprende C
            <br />
            sin prisas y <span className="text-indigo-400">sin miedo</span>.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300 sm:text-lg">
            Un aula para aprender lógica de programación a tu ritmo: resuelves ejercicios con bloques, ves el código C
            que generan y un tutor te ayuda a entender por qué falla.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#/registro"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-400/60 bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-400"
            >
              <UserPlus className="h-4 w-4" />
              Create account
            </a>
            <a
              href="#/login"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              Log in
            </a>
          </div>

          <ul className="mt-12 space-y-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="font-mono text-sm">
                <span className="text-slate-500">{'// '}</span>
                <span className="text-slate-200">{f.title}</span>
                <p className="mt-0.5 pl-6 font-sans text-sm text-slate-400">{f.text}</p>
              </li>
            ))}
          </ul>
        </div>

        <EditorCard />
      </main>

      <footer className="mx-auto w-full max-w-6xl pb-2 font-mono text-[11px] text-slate-600">
        hecho con calma · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
