import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { AppProvider } from './app/AppProvider';
import { AppRouter } from './app/Router';
import './shared/styles.css';
import { readHint, themeKey } from './shared/lib/local-preferences';

const storedTheme = readHint(themeKey);
const initialDark =
  storedTheme === 'dark' ||
  ((storedTheme === 'system' || !storedTheme) &&
    window.matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.dataset.theme = initialDark ? 'dark' : 'light';
document.documentElement.style.colorScheme = initialDark ? 'dark' : 'light';

const root = document.getElementById('root');
if (!root) throw new Error('Fant ikke app-roten');

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </HashRouter>
  </StrictMode>,
);
