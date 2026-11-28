import { useEffect, useState } from 'react';
import { Loader2, MessageSquare } from 'lucide-react';
import { api } from '../../api/client';
import UserAvatar from '../../components/ui/UserAvatar';
import { t as tr } from '../../i18n';

function Person({ person, action }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-800/90 bg-slate-900/60 px-3 py-2.5 transition hover:border-indigo-500/40">
      <a href={`#/perfil/${person.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar
          name={person.name}
          username={person.username}
          avatarUrl={person.avatarUrl}
          avatarColor={person.avatarColor}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-100 hover:text-indigo-200">
            {person.name} {person.isMe && <span className="text-xs font-normal text-indigo-300">{tr('(tú)')}</span>}
          </div>
          <div className="truncate text-[11px] text-slate-500">@{person.username}</div>
        </div>
      </a>
      {action}
    </div>
  );
}

export default function ClassmatesPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getClassmates().then(setData).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Compañeros')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">
          {data ? tr('Clase {0} · {1} alumnos', [data.classGroup, data.students.length]) : tr('Tu clase')}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>
      )}

      {!data && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : data ? (
        <>
          {data.teachers.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-bold text-slate-200">{tr('Profesorado')}</h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.teachers.map((it) => (
                  <Person
                    key={it.id}
                    person={it}
                    action={
                      <a
                        href={`#/alumno/mensajes/${it.id}`}
                        title={tr('Enviar mensaje')}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-500/15 hover:text-indigo-200"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </a>
                    }
                  />
                ))}
              </div>
            </section>
          )}
          <section>
            <h2 className="mb-2 text-sm font-bold text-slate-200">{tr('Alumnos')}</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {data.students.map((s) => (
                <Person key={s.id} person={s} />
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
