import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export function RouteFocus() {
  const location = useLocation();
  const previous = useRef(location.pathname);

  useEffect(() => {
    if (previous.current !== location.pathname) {
      previous.current = location.pathname;
      window.setTimeout(() => document.querySelector<HTMLElement>('main h1')?.focus(), 0);
    }
  }, [location.pathname]);

  return null;
}
