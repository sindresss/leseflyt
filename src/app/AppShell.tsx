import { BarChart3, BookOpen, CalendarDays, Home, Settings, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { cn } from '../shared/lib/cn';
import '../shared/styles.css';

interface NavigationItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const navigation: NavigationItem[] = [
  { to: '/i-dag', label: 'I dag', icon: Home },
  { to: '/plan', label: 'Plan', icon: CalendarDays },
  { to: '/boker', label: 'Bøker', icon: BookOpen },
  { to: '/innsikt', label: 'Innsikt', icon: BarChart3 },
  { to: '/innstillinger', label: 'Innstillinger', icon: Settings },
];

function AppMark() {
  return (
    <span className="app-mark" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

function NavigationLinks({ placement }: { placement: 'side' | 'bottom' }) {
  return (
    <ul className={cn('app-nav__list', `app-nav__list--${placement}`)}>
      {navigation.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={to === '/i-dag'}
            className={({ isActive }) => cn('app-nav__link', isActive && 'app-nav__link--active')}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const focusMode = pathname.startsWith('/okt/') || pathname === '/onboarding';

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return (
    <div className={cn('app-shell', focusMode && 'app-shell--focus')}>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
          mainRef.current?.scrollIntoView({ block: 'start' });
        }}
      >
        Hopp til hovedinnhold
      </a>

      {!focusMode ? (
        <aside className="app-sidebar" aria-label="Hovedmeny">
          <NavLink className="app-brand" to="/i-dag" aria-label="Leseflyt – I dag">
            <AppMark />
            <span>Leseflyt</span>
          </NavLink>
          <nav aria-label="Hovedmeny">
            <NavigationLinks placement="side" />
          </nav>
          <p className="app-sidebar__note">Rolig fremdrift, på din måte.</p>
        </aside>
      ) : null}

      <main ref={mainRef} id="main-content" className="app-main" tabIndex={-1}>
        <div className={cn('app-main__inner', focusMode && 'app-main__inner--focus')}>
          <Outlet />
        </div>
      </main>

      {!focusMode ? (
        <nav className="app-bottom-nav" aria-label="Hovedmeny">
          <NavigationLinks placement="bottom" />
        </nav>
      ) : null}
    </div>
  );
}

export default AppShell;
