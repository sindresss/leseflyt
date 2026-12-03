import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Spinner } from '../shared/ui';
import { AppShell } from './AppShell';
import { useApp } from './AppContext';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';
import { RouteFocus } from './RouteFocus';
import { RouteRecovery } from './RouteRecovery';

const OnboardingPage = lazy(() =>
  import('../features/onboarding/OnboardingPage').then((module) => ({
    default: module.OnboardingPage,
  })),
);
const TodayPage = lazy(() =>
  import('../features/today/TodayPage').then((module) => ({ default: module.TodayPage })),
);
const FocusSessionPage = lazy(() =>
  import('../features/focus/FocusSessionPage').then((module) => ({
    default: module.FocusSessionPage,
  })),
);
const PlanPage = lazy(() =>
  import('../features/plan/PlanPage').then((module) => ({ default: module.PlanPage })),
);
const BooksPage = lazy(() =>
  import('../features/books/BooksPage').then((module) => ({ default: module.BooksPage })),
);
const BookDetailPage = lazy(() =>
  import('../features/books/BookDetailPage').then((module) => ({ default: module.BookDetailPage })),
);
const InsightsPage = lazy(() =>
  import('../features/insights/InsightsPage').then((module) => ({ default: module.InsightsPage })),
);
const ReflectionsPage = lazy(() =>
  import('../features/reflections/ReflectionsPage').then((module) => ({
    default: module.ReflectionsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

export function AppRouter() {
  return (
    <>
      <RouteFocus />
      <RouteRecovery>
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route element={<RequireOnboarding />}>
              <Route path="/okt/:taskId" element={<FocusSessionPage />} />
              <Route element={<AppShell />}>
                <Route path="/i-dag" element={<TodayPage />} />
                <Route path="/plan" element={<PlanPage />} />
                <Route path="/boker" element={<BooksPage />} />
                <Route path="/boker/:bookId" element={<BookDetailPage />} />
                <Route path="/innsikt" element={<InsightsPage />} />
                <Route path="/refleksjoner" element={<ReflectionsPage />} />
                <Route path="/innstillinger" element={<SettingsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </RouteRecovery>
      <PwaUpdatePrompt />
    </>
  );
}

function RouteLoading() {
  return (
    <main className="route-loading" id="main-content">
      <Spinner label="Åpner siden" />
    </main>
  );
}

function RootRedirect() {
  const { snapshot } = useApp();
  return <Navigate to={snapshot.settings.onboardingCompleted ? '/i-dag' : '/onboarding'} replace />;
}

function RequireOnboarding() {
  const { snapshot } = useApp();
  return snapshot.settings.onboardingCompleted ? <Outlet /> : <Navigate to="/onboarding" replace />;
}
