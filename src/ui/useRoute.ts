import { useCallback, useEffect, useState } from 'react';
import { formatRoute, parseRoute, type Route } from './router';

export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((next: Route) => {
    const hash = `#${formatRoute(next)}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    else setRoute(next);
  }, []);

  const replace = useCallback((next: Route) => {
    window.history.replaceState(null, '', `#${formatRoute(next)}`);
    setRoute(next);
  }, []);

  return { route, go, replace };
}
