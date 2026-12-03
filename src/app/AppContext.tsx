import { createContext, useContext } from 'react';
import type {
  AppSnapshot,
  BookId,
  PlanAdjustmentPreview,
  ReadingSession,
  SessionMode,
  UserSettings,
} from '../domain/types';

export interface OnboardingInput {
  startDate: string;
  eveningTime: string;
  morningTime: string;
  preferredDurationMinutes: number;
  bookPositions: Partial<Record<BookId, number>>;
}

export interface CompleteSessionInput {
  endPosition: number;
  note?: string;
  activeSecondsOverride?: number;
}

export interface AppContextValue {
  snapshot: AppSnapshot;
  today: string;
  isRefreshing: boolean;
  refresh: () => Promise<void>;
  completeOnboarding: (input: OnboardingInput) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  updateBook: (
    bookId: BookId,
    patch: {
      shortTitle?: string;
      totalUnits?: number;
      personalNotes?: string;
      bookmarkPosition?: number;
    },
  ) => Promise<void>;
  correctBookmark: (bookId: BookId, position: number) => Promise<void>;
  startSession: (taskId: string, mode: SessionMode) => Promise<ReadingSession>;
  pauseSession: (sessionId: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  setTimerHidden: (sessionId: string, hidden: boolean) => Promise<void>;
  completeSession: (sessionId: string, input: CompleteSessionInput) => Promise<void>;
  recordManualSession: (
    taskId: string,
    input: { startPosition: number; endPosition: number; minutes: number; note?: string },
  ) => Promise<void>;
  editSession: (
    sessionId: string,
    input: { endPosition: number; minutes?: number; note?: string },
  ) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  skipTask: (taskId: string) => Promise<void>;
  chooseFlexFree: (date: string) => Promise<void>;
  saveReflection: (promptId: string, value: string, hiddenFromToday?: boolean) => Promise<void>;
  previewReflow: (newStartDate: string) => PlanAdjustmentPreview | null;
  previewStartDateChange: (newStartDate: string) => PlanAdjustmentPreview | null;
  previewTaskMove: (taskId: string, newDate: string) => PlanAdjustmentPreview | null;
  applyReflow: (preview: PlanAdjustmentPreview, updatePlanStartDate?: string) => Promise<void>;
  moveTask: (taskId: string, newDate: string) => Promise<void>;
  undoLastAdjustment: () => Promise<void>;
  exportBackup: () => Promise<void>;
  exportCsv: () => Promise<void>;
  exportReflections: () => Promise<void>;
  exportCalendar: () => Promise<void>;
  previewBackup: (file: File) => Promise<{
    schema: number;
    books: number;
    sessions: number;
    tasks: number;
    reflections: number;
    appVersion: string;
    exportedAt: string;
  }>;
  importBackup: (file: File) => Promise<{ books: number; sessions: number; tasks: number }>;
  resetOnboarding: () => Promise<void>;
  deleteAllData: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp må brukes innenfor AppProvider');
  return value;
}
