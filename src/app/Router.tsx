import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { BooksPage } from '../features/books/BooksPage';
import { BookDetailPage } from '../features/books/BookDetailPage';
import { FocusSessionPage } from '../features/focus/FocusSessionPage';
import { InsightsPage } from '../features/insights/InsightsPage';
import { OnboardingPage } from '../features/onboarding/OnboardingPage';
import { PlanPage } from '../features/plan/PlanPage';
import { ReflectionsPage } from '../features/reflections/ReflectionsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TodayPage } from '../features/today/TodayPage';
import { AppShell } from './AppShell';
import { useApp } from './AppContext';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';
import { RouteFocus } from './RouteFocus';
import { RouteRecovery } from './RouteRecovery';

export function AppRouter() {
  return (
    <>
      <RouteFocus />
      <RouteRecovery>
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
      </RouteRecovery>
      <PwaUpdatePrompt />
    </>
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
