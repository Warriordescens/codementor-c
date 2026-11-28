import { useCallback, useEffect, useState } from 'react';

function readRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path] = raw.split('?');
  return path.startsWith('/') ? path : `/${path}`;
}

/** Enrutador mínimo por hash (#/login, #/alumno/actividades...) sin dependencias. */
export function useHashRoute() {
  const [route, setRoute] = useState(readRoute);

  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((to) => {
    const target = to.startsWith('#') ? to : `#${to}`;
    if (window.location.hash !== target) window.location.hash = target;
  }, []);

  return { route, segments: route.split('/').filter(Boolean), navigate };
}
