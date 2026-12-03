import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  addDays,
  differenceInCalendarDays,
  previewPlanReflow,
  previewPlanStartDateChange,
  previewSingleTaskMove,
  todayInTimeZone,
} from '../domain';
import type { BookId, PlanAdjustmentPreview, SessionMode, UserSettings } from '../domain/types';
import { appRepository } from '../data';
import { Button, Spinner } from '../shared/ui';
import {
  AppContext,
  type AppContextValue,
  type CompleteSessionInput,
  type OnboardingInput,
} from './AppContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Number.POSITIVE_INFINITY, retry: 1 },
  },
});

const SNAPSHOT_KEY = ['app-snapshot'] as const;

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProviderInner>{children}</AppProviderInner>
    </QueryClientProvider>
  );
}

function AppProviderInner({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [clockTick, setClockTick] = useState(0);
  const query = useQuery({
    queryKey: SNAPSHOT_KEY,
    queryFn: async () => {
      await appRepository.initialize();
      return appRepository.getSnapshot();
    },
  });

  const refresh = useCallback(async () => {
    await client.invalidateQueries({ queryKey: SNAPSHOT_KEY });
  }, [client]);

  const mutate = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      const result = await action();
      await refresh();
      return result;
    },
    [refresh],
  );

  useEffect(() => {
    const preference = query.data?.settings.theme;
    if (!preference) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = preference === 'dark' || (preference === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#171513' : '#F5F0E8');
    };
    apply();
    localStorage.setItem('leseflyt:theme', preference);
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [query.data?.settings.theme]);

  useEffect(() => {
    const updateClock = () => setClockTick((value) => value + 1);
    const timer = window.setInterval(updateClock, 60_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  if (query.isPending) {
    return (
      <main className="app-loading" id="main-content">
        <span className="brand-mark" aria-hidden="true">
          L
        </span>
        <h1>LESERFLYT</h1>
        <Spinner label="Åpner leseplanen" />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="app-error" id="main-content">
        <p className="eyebrow">Lokale data kunne ikke åpnes</p>
        <h1>Lesingen er ikke borte.</h1>
        <p>
          {query.error instanceof Error
            ? query.error.message
            : 'Prøv å åpne den lokale databasen på nytt.'}
        </p>
        <Button onClick={() => void query.refetch()}>Prøv igjen</Button>
      </main>
    );
  }

  const snapshot = query.data;
  void clockTick;
  const today = todayInTimeZone(snapshot.settings.timeZone);

  const value: AppContextValue = {
    snapshot,
    today,
    isRefreshing: query.isFetching,
    refresh,
    completeOnboarding: async (input: OnboardingInput) => {
      await mutate(() =>
        appRepository.completeOnboarding({
          startDate: input.startDate,
          settingsPatch: {
            preferredEveningTime: input.eveningTime,
            preferredMorningTime: input.morningTime,
            preferredDurationMinutes: input.preferredDurationMinutes,
          },
          bookPositions: input.bookPositions,
        }),
      );
    },
    updateSettings: async (patch: Partial<UserSettings>) => {
      if (patch.theme !== undefined) localStorage.setItem('leseflyt:theme', patch.theme);
      const mutable: Parameters<typeof appRepository.updateSettings>[0] = {};
      if (patch.name !== undefined) mutable.name = patch.name;
      if (patch.timeZone !== undefined) mutable.timeZone = patch.timeZone;
      if (patch.weekStartsOn !== undefined) mutable.weekStartsOn = patch.weekStartsOn;
      if (patch.preferredEveningTime !== undefined)
        mutable.preferredEveningTime = patch.preferredEveningTime;
      if (patch.preferredMorningTime !== undefined)
        mutable.preferredMorningTime = patch.preferredMorningTime;
      if (patch.preferredDurationMinutes !== undefined)
        mutable.preferredDurationMinutes = patch.preferredDurationMinutes;
      if (patch.theme !== undefined) mutable.theme = patch.theme;
      if (patch.showTimeEstimates !== undefined)
        mutable.showTimeEstimates = patch.showTimeEstimates;
      if (patch.onboardingCompleted !== undefined)
        mutable.onboardingCompleted = patch.onboardingCompleted;
      if (patch.onboardingStep !== undefined) mutable.onboardingStep = patch.onboardingStep;
      await mutate(() => appRepository.updateSettings(mutable));
    },
    updateBook: async (bookId, patch) => {
      await mutate(() => appRepository.updateBook(bookId, patch));
    },
    correctBookmark: async (bookId: BookId, position: number) => {
      await mutate(() => appRepository.correctBookmark(bookId, position));
    },
    startSession: (taskId: string, mode: SessionMode) =>
      mutate(() => appRepository.startSession({ taskId, mode })),
    pauseSession: async (sessionId: string) => {
      await mutate(() => appRepository.pauseSession(sessionId));
    },
    resumeSession: async (sessionId: string) => {
      await mutate(() => appRepository.resumeSession(sessionId));
    },
    setTimerHidden: async (sessionId: string, hidden: boolean) => {
      await mutate(() => appRepository.setTimerHidden(sessionId, hidden));
    },
    completeSession: async (sessionId: string, input: CompleteSessionInput) => {
      const session = snapshot.sessions.find((item) => item.id === sessionId);
      const book = snapshot.books.find((item) => item.id === session?.bookId);
      await mutate(() =>
        appRepository.completeSession(sessionId, {
          ...input,
          meditationCompleted: book?.unit === 'day',
        }),
      );
    },
    recordManualSession: async (taskId, input) => {
      await mutate(() => appRepository.recordManualSession({ taskId, ...input }));
    },
    editSession: async (sessionId, input) => {
      const session = snapshot.sessions.find((item) => item.id === sessionId);
      const book = snapshot.books.find((item) => item.id === session?.bookId);
      await mutate(() =>
        appRepository.editSession(sessionId, {
          ...input,
          meditationCompleted: book?.unit === 'day',
        }),
      );
    },
    deleteSession: async (sessionId) => {
      await mutate(() => appRepository.deleteSession(sessionId));
    },
    skipTask: async (taskId) => {
      await mutate(() => appRepository.skipTask(taskId, today));
    },
    chooseFlexFree: async (date) => {
      await mutate(() => appRepository.chooseFlexFree(date));
    },
    saveReflection: async (promptId, reflectionValue, hiddenFromToday) => {
      await mutate(() =>
        appRepository.saveReflection({
          promptId,
          value: reflectionValue,
          hiddenFromToday,
        }),
      );
    },
    previewReflow: (newStartDate: string): PlanAdjustmentPreview | null => {
      try {
        const preview = previewPlanReflow(
          snapshot.tasks,
          snapshot.reflectionPrompts,
          snapshot.reflectionEntries,
          newStartDate,
        );
        const anchor = snapshot.tasks.find((task) => task.id === preview.anchorTaskId)!;
        return {
          ...preview,
          planStartDateBefore: snapshot.plan.currentStartDate,
          planStartDateAfter: addDays(
            newStartDate,
            differenceInCalendarDays(snapshot.plan.originalStartDate, anchor.originalDate),
          ),
        };
      } catch {
        return null;
      }
    },
    previewStartDateChange: (newStartDate): PlanAdjustmentPreview | null => {
      try {
        return previewPlanStartDateChange(
          snapshot.tasks,
          snapshot.reflectionPrompts,
          snapshot.reflectionEntries,
          snapshot.plan,
          newStartDate,
        );
      } catch {
        return null;
      }
    },
    previewTaskMove: (taskId, newDate): PlanAdjustmentPreview | null => {
      try {
        return previewSingleTaskMove(snapshot.tasks, taskId, newDate, today);
      } catch {
        return null;
      }
    },
    applyReflow: async (preview, updatePlanStartDate) => {
      await mutate(() =>
        appRepository.applyDateChanges(preview, { type: 'reflow', updatePlanStartDate }),
      );
    },
    moveTask: async (taskId, newDate) => {
      const preview = previewSingleTaskMove(snapshot.tasks, taskId, newDate, today);
      await mutate(() => appRepository.applyDateChanges(preview, { type: 'single' }));
    },
    undoLastAdjustment: async () => {
      await mutate(() => appRepository.undoLastAdjustment());
    },
    exportBackup: async () => {
      downloadText(
        await appRepository.exportBackupJson(),
        `leseflyt-backup-${today}.json`,
        'application/json',
      );
    },
    exportCsv: async () => {
      downloadText(
        `\uFEFF${await appRepository.exportSessionsCsv()}`,
        `leseflyt-lesehistorikk-${today}.csv`,
        'text/csv;charset=utf-8',
      );
    },
    exportReflections: async () => {
      downloadText(
        await appRepository.exportReflectionsMarkdown(),
        `leseflyt-refleksjoner-${today}.md`,
        'text/markdown;charset=utf-8',
      );
    },
    exportCalendar: async () => {
      downloadText(
        await appRepository.exportPlanIcs(),
        `leseflyt-plan-${today}.ics`,
        'text/calendar;charset=utf-8',
      );
    },
    previewBackup: async (file) => {
      const { payload, summary } = appRepository.parseBackup(await file.text());
      return {
        schema: payload.schemaVersion,
        books: summary.books,
        sessions: summary.sessions,
        tasks: summary.tasks,
        reflections: summary.reflections,
        appVersion: summary.appVersion,
        exportedAt: summary.exportedAt,
      };
    },
    importBackup: async (file) => {
      const json = await file.text();
      const summary = await mutate(() => appRepository.importBackup(json));
      return { books: summary.books, sessions: summary.sessions, tasks: summary.tasks };
    },
    resetOnboarding: async () => {
      await mutate(() => appRepository.resetOnboarding());
    },
    deleteAllData: async () => {
      await appRepository.clearAll();
      await appRepository.initialize();
      await refresh();
    },
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function downloadText(content: string, filename: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
