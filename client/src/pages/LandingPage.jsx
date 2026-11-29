import { useEffect, useState } from 'react';
import { LogIn, Settings, UserPlus } from 'lucide-react';
import { BrandMark } from '../components/auth/AuthLayout';
import { t as tr } from '../i18n';

const WORDS = ['C', 'Java', 'Python'];

const FEATURES = [
  { title: tr('bloques ↔ código'), text: tr('Montas la lógica con bloques y ves al momento el código real que sale.') },
  { title: tr('C, Java y Python'), text: tr('Los mismos conceptos en tres lenguajes: la IA crea ejercicios del que elijas.') },
  { title: tr('un tutor que no te chafa'), text: tr('La IA te guía con preguntas y pistas, nunca te da la solución.') },
  { title: tr('tu aula'), text: tr('Tareas, notas y mensajes con tu profe, todo en un sitio.') },
];

// Colores de resaltado (tonos del tema)
const kw = 'text-rose-400';
const ty = 'text-cyan-400';
const fn = 'text-amber-400';
const num = 'text-fuchsia-400';
const cm = 'italic text-slate-500';
const op = 'rounded bg-indigo-500/20 px-1 text-indigo-300 ring-1 ring-indigo-400/40';

/** El mismo programa (sumar de 1 a n) en cada lenguaje. */
const SNIPPETS = {
  C: {
    file: 'suma.c',
    lines: [
      <span className={cm}>{`// ${tr('hoy toca bucles')} ☕`}</span>,
      <>
        <span className={ty}>int</span> <span className={fn}>suma_hasta</span>(<span className={ty}>int</span> n) {'{'}
      </>,
      <>
        {'    '}
        <span className={ty}>int</span> suma = <span className={num}>0</span>;
      </>,
      <>
        {'    '}
        <span className={kw}>for</span> (<span className={ty}>int</span> i = <span className={num}>1</span>; i <span className={op}>&lt;=</span> n; i++) {'{'}
      </>,
      '        suma += i;',
      '    }',
      <>
        {'    '}
        <span className={kw}>return</span> suma;
      </>,
      '}',
    ],
  },
  Java: {
    file: 'Suma.java',
    lines: [
      <span className={cm}>{`// ${tr('lo mismo, pero en Java')}`}</span>,
      <>
        <span className={kw}>static</span> <span className={ty}>int</span> <span className={fn}>sumaHasta</span>(<span className={ty}>int</span> n) {'{'}
      </>,
      <>
        {'    '}
        <span className={ty}>int</span> suma = <span className={num}>0</span>;
      </>,
      <>
        {'    '}
        <span className={kw}>for</span> (<span className={ty}>int</span> i = <span className={num}>1</span>; i <span className={op}>&lt;=</span> n; i++) {'{'}
      </>,
      '        suma += i;',
      '    }',
      <>
        {'    '}
        <span className={kw}>return</span> suma;
      </>,
      '}',
    ],
  },
  Python: {
    file: 'suma.py',
    lines: [
      <span className={cm}>{`# ${tr('y ahora en Python')} 🐍`}</span>,
      <>
        <span className={kw}>def</span> <span className={fn}>suma_hasta</span>(n):
      </>,
      <>
        {'    '}suma = <span className={num}>0</span>
      </>,
      <>
        {'    '}
        <span className={kw}>for</span> i <span className={kw}>in</span> <span className={ty}>range</span>(<span className={num}>1</span>,{' '}
        <span className={op}>n + 1</span>):
      </>,
      '        suma += i',
      <>
        {'    '}
        <span className={kw}>return</span> suma
      </>,
    ],
  },
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Escribe y borra las palabras una tras otra, como en una terminal. */
function useTypewriter(words) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(words[0]);
  const [phase, setPhase] = useState('hold'); // typing | hold | deleting

  useEffect(() => {
    const word = words[index];
    if (prefersReducedMotion()) {
      const timer = setTimeout(() => {
        const next = (index + 1) % words.length;
        setIndex(next);
        setText(words[next]);
      }, 2600);
      return () => clearTimeout(timer);
    }
    let timer;
    if (phase === 'typing') {
      if (text.length < word.length) timer = setTimeout(() => setText(word.slice(0, text.length + 1)), 110);
      else timer = setTimeout(() => setPhase('hold'), 0);
    } else if (phase === 'hold') {
      timer = setTimeout(() => setPhase('deleting'), 2200);
    } else if (text.length > 0) {
      timer = setTimeout(() => setText(text.slice(0, -1)), 60);
    } else {
      timer = setTimeout(() => {
        setIndex((index + 1) % words.length);
        setPhase('typing');
      }, 250);
    }
    return () => clearTimeout(timer);
  }, [words, index, text, phase]);

  return { text, word: words[index] };
}

function EditorCard({ language }) {
  const snippet = SNIPPETS[language];
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-left shadow-[0_20px_40px_-24px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
        <span className="ml-2 font-mono text-[11px] text-slate-500">{snippet.file}</span>
      </div>
      <div key={language} className="min-h-[232px] space-y-0.5 px-4 py-4 font-mono text-[12.5px] leading-6 text-slate-200 animate-fade-in sm:text-[13px]">
        {snippet.lines.map((line, i) => (
          <div key={i} className="flex gap-4">
            <span className="w-4 shrink-0 text-right text-slate-600 select-none">{i + 1}</span>
            <span className="whitespace-pre">{line}</span>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-800 px-4 py-2.5 font-mono text-[11px] text-slate-400">
        <span className="text-emerald-400">✓</span> {tr('4/4 pruebas')} ·{' '}
        <span className="text-slate-500">{tr('¿por qué incluye n? pregúntale al tutor')}</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { text, word } = useTypewriter(WORDS);

  return (
    <div className="bg-ide-grid flex min-h-screen flex-col px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <BrandMark />
        <div className="flex items-center gap-2">
          <a
            href="#/configuracion"
            title={tr('Configuración')}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </a>
          <a
            href="#/login"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <LogIn className="h-4 w-4" />
            {tr('Iniciar sesión')}
          </a>
          <a
            href="#/registro"
            className="hidden items-center gap-1.5 rounded-lg border border-indigo-400/60 bg-indigo-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-indigo-400 sm:inline-flex"
          >
            <UserPlus className="h-4 w-4" />
            {tr('Crear cuenta')}
          </a>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 py-14 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="font-mono text-sm text-slate-500">
            <span className="text-indigo-400">$</span> ./{tr('aprender')} --{tr('lenguaje')}={word.toLowerCase()}
          </p>
          <h1 className="mt-4 text-4xl leading-[1.12] font-bold text-white sm:text-5xl">
            <span className="sr-only">{tr('Aprende C, Java y Python sin prisas y sin miedo.')}</span>
            <span aria-hidden="true">
              {tr('Aprende')} <span className="text-indigo-400">{text}</span>
              <span className="caret" />
              <br />
              {tr('sin prisas y sin miedo.')}
            </span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300 sm:text-lg">
            {tr('Un aula para aprender lógica de programación a tu ritmo: resuelves ejercicios con bloques, ves el código real que generan (en C, Java o Python) y un tutor te ayuda a entender por qué falla.')}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#/registro"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-400/60 bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-400"
            >
              <UserPlus className="h-4 w-4" />
              {tr('Crear cuenta')}
            </a>
            <a
              href="#/login"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              {tr('Iniciar sesión')}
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

        <EditorCard language={word} />
      </main>

      <footer className="mx-auto w-full max-w-6xl pb-2 font-mono text-[11px] text-slate-600">
        {tr('hecho con calma ·')} {new Date().getFullYear()}
      </footer>
    </div>
  );
}
