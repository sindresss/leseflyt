import { cleanup, render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, vi } from 'vitest';
import { AppContext, type AppContextValue } from '../app/AppContext';
import { createDefaultSettings, createSeedBooks, generatePlan } from '../domain';
import type { AppSnapshot, BookId, ReadingSession, SessionMode } from '../domain/types';

export const TEST_TODAY = '2026-03-30';
export const TEST_NOW = '2026-03-30T08:00:00.000Z';

afterEach(cleanup);

interface SnapshotOptions {
  planStartDate?: string;
  onboardingCompleted?: boolean;
  bookPositions?: Partial<Record<BookId, number>>;
}

export function makeSnapshot(options: SnapshotOptions = {}): AppSnapshot {
  const planStartDate = options.planStartDate ?? TEST_TODAY;
  const generated = generatePlan(planStartDate, TEST_NOW);
  const books = createSeedBooks(TEST_NOW).map((book) => ({
    ...book,
    initialPosition: options.bookPositions?.[book.id] ?? book.initialPosition,
  }));
  const settings: AppSnapshot['settings'] = {
    ...createDefaultSettings(planStartDate, TEST_NOW),
    onboardingCompleted: options.onboardingCompleted ?? true,
    onboardingStep: (options.onboardingCompleted ?? true) ? 4 : 1,
  };

  return {
    settings,
    books,
    plan: generated.plan,
    tasks: generated.tasks,
    sessions: [],
    bookmarks: books.map((book) => ({
      id: `bookmark:initial:${book.id}`,
      bookId: book.id,
      position: book.initialPosition,
      source: 'initial' as const,
      effectiveAt: TEST_NOW,
      createdAt: TEST_NOW,
    })),
    taskEvents: [],
    reflectionPrompts: generated.reflectionPrompts,
    reflectionEntries: [],
    planAdjustments: [],
  };
}

export function makeApp(snapshot = makeSnapshot(), today = TEST_TODAY): AppContextValue {
  const makeSession = (taskId: string, mode: SessionMode): ReadingSession => {
    const task = snapshot.tasks.find((item) => item.id === taskId) ?? snapshot.tasks[0];
    if (!task) throw new Error('Testplanen mangler leseoppgaver');
    return {
      id: 'session:test',
      taskId,
      bookId: task.bookId,
      mode,
      state: 'active',
      activityDate: today,
      startedAt: TEST_NOW,
      accumulatedPauseSeconds: 0,
      startPosition: 0,
      timerHidden: mode === 'untimed',
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
    };
  };

  const noOp = () => Promise.resolve();

  return {
    snapshot,
    today,
    isRefreshing: false,
    refresh: vi.fn<AppContextValue['refresh']>(noOp),
    completeOnboarding: vi.fn<AppContextValue['completeOnboarding']>(noOp),
    updateSettings: vi.fn<AppContextValue['updateSettings']>(noOp),
    updateBook: vi.fn<AppContextValue['updateBook']>(noOp),
    correctBookmark: vi.fn<AppContextValue['correctBookmark']>(noOp),
    startSession: vi.fn<AppContextValue['startSession']>((taskId, mode) =>
      Promise.resolve(makeSession(taskId, mode)),
    ),
    pauseSession: vi.fn<AppContextValue['pauseSession']>(noOp),
    resumeSession: vi.fn<AppContextValue['resumeSession']>(noOp),
    setTimerHidden: vi.fn<AppContextValue['setTimerHidden']>(noOp),
    completeSession: vi.fn<AppContextValue['completeSession']>(noOp),
    recordManualSession: vi.fn<AppContextValue['recordManualSession']>(noOp),
    editSession: vi.fn<AppContextValue['editSession']>(noOp),
    deleteSession: vi.fn<AppContextValue['deleteSession']>(noOp),
    skipTask: vi.fn<AppContextValue['skipTask']>(noOp),
    chooseFlexFree: vi.fn<AppContextValue['chooseFlexFree']>(noOp),
    saveReflection: vi.fn<AppContextValue['saveReflection']>(noOp),
    previewReflow: vi.fn(() => null),
    previewStartDateChange: vi.fn(() => null),
    previewTaskMove: vi.fn(() => null),
    applyReflow: vi.fn<AppContextValue['applyReflow']>(noOp),
    moveTask: vi.fn<AppContextValue['moveTask']>(noOp),
    undoLastAdjustment: vi.fn<AppContextValue['undoLastAdjustment']>(noOp),
    exportBackup: vi.fn<AppContextValue['exportBackup']>(noOp),
    exportCsv: vi.fn<AppContextValue['exportCsv']>(noOp),
    exportReflections: vi.fn<AppContextValue['exportReflections']>(noOp),
    exportCalendar: vi.fn<AppContextValue['exportCalendar']>(noOp),
    previewBackup: vi.fn<AppContextValue['previewBackup']>(() =>
      Promise.resolve({
        schema: 1,
        books: 5,
        sessions: 0,
        tasks: 90,
        reflections: 0,
        appVersion: '1.0.0',
        exportedAt: TEST_NOW,
      }),
    ),
    importBackup: vi.fn<AppContextValue['importBackup']>(() =>
      Promise.resolve({ books: 5, sessions: 0, tasks: 90 }),
    ),
    resetOnboarding: vi.fn<AppContextValue['resetOnboarding']>(noOp),
    deleteAllData: vi.fn<AppContextValue['deleteAllData']>(noOp),
  };
}

export function renderWithApp(
  ui: ReactNode,
  app = makeApp(),
  initialEntry = '/i-dag',
): RenderResult {
  return render(
    <AppContext.Provider value={app}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </AppContext.Provider>,
  );
}
