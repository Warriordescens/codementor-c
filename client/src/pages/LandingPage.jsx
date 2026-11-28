import { Blocks, BrainCircuit, LogIn, MessagesSquare, UserPlus } from 'lucide-react';
import { BrandMark } from '../components/auth/AuthLayout';

const FEATURES = [
  {
    icon: Blocks,
    color: 'text-indigo-400',
    title: 'Bloques y código C',
    text: 'Programas con bloques visuales y ves al momento su traducción a C real.',
  },
  {
    icon: BrainCircuit,
    color: 'text-cyan-400',
    title: 'Tutor de IA',
    text: 'Te guía con preguntas y pistas, sin darte la solución.',
  },
  {
    icon: MessagesSquare,
    color: 'text-emerald-400',
    title: 'Tu aula',
    text: 'Tareas, notas y mensajes con tu profesor en un solo sitio.',
  },
];

export default function LandingPage() {
  return (
    <div className="bg-ide-grid relative flex min-h-screen flex-col overflow-hidden px-4 py-6 sm:px-6">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[720px] max-w-full -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl" />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <BrandMark />
        <div className="flex items-center gap-2">
          <a
            href="#/login"
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800/70 hover:text-white"
          >
            <LogIn className="h-4 w-4" />
            Log in
          </a>
          <a
            href="#/registro"
            className="hidden items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-gradient-to-r from-indigo-500 to-violet-500 px-3.5 py-2 text-sm font-medium text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-400 sm:inline-flex"
          >
            <UserPlus className="h-4 w-4" />
            Create account
          </a>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center py-14 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl sm:leading-[1.08]">
          Aprende a programar en{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
            C
          </span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
          CodeMentor C es un aula virtual para aprender lógica de programación: resuelves
          ejercicios con bloques, ves el código C que generan y un tutor de IA te ayuda a
          entender tus errores.
        </p>

        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <a
            href="#/registro"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-400"
          >
            <UserPlus className="h-4 w-4" />
            Create account
          </a>
          <a
            href="#/login"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-800/90 px-6 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-700/90"
          >
            <LogIn className="h-4 w-4" />
            Log in
          </a>
        </div>

        <div className="mt-14 grid w-full gap-3 text-left sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, color, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
              <Icon className={`mb-2 h-5 w-5 ${color}`} />
              <div className="text-sm font-semibold text-white">{title}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
