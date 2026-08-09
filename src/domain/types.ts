export type LocalDate = string;
export type LocalTime = string;
export type Instant = string;

export type BookId =
  'transitions' | 'wine-route' | 'good-enough-job' | 'rest-of-day' | 'meditations';

export type BookUnit = 'page' | 'day';
export type TimeSlot = 'morning' | 'evening';
export type ThemePreference = 'light' | 'dark' | 'system';
export type SessionMode = 'normal' | 'short' | 'untimed' | 'manual';
export type SessionState = 'active' | 'paused' | 'completed';
export type RhythmStatus =
  | 'notStarted'
  | 'inProgress'
  | 'completed'
  | 'shortCompleted'
  | 'partial'
  | 'skipped'
  | 'moved'
  | 'free'
  | 'unneeded';

export interface UserSettings {
  id: 'settings';
  name: string;
  locale: 'nb-NO';
  timeZone: string;
  weekStartsOn: 0 | 1;
  planStartDate: LocalDate;
  preferredEveningTime: LocalTime;
  preferredMorningTime: LocalTime;
  preferredDurationMinutes: number;
  theme: ThemePreference;
  showTimeEstimates: boolean;
  onboardingCompleted: boolean;
  onboardingStep: 1 | 2 | 3 | 4;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface Book {
  id: BookId;
  title: string;
  authors: string[];
  shortTitle: string;
  isbn?: string;
  totalUnits: number;
  defaultTotalUnits: number;
  unit: BookUnit;
  role: string;
  personalNotes: string;
  initialPosition: number;
  visualKey: 'linen' | 'clay' | 'forest' | 'ink' | 'sand';
  createdAt: Instant;
  updatedAt: Instant;
}

export interface PlanInstance {
  id: 'primary-plan';
  templateVersion: number;
  originalStartDate: LocalDate;
  currentStartDate: LocalDate;
  flexDayOffsets: number[];
  createdAt: Instant;
  updatedAt: Instant;
}

export interface PlanTemplateTask {
  key: string;
  bookId: BookId;
  phase: 1 | 2 | 3;
  week: number;
  dayIndex: number;
  targetUnits: number;
  plannedStart: number;
  plannedEnd: number;
  timeSlot: TimeSlot;
}

export interface PlanTemplatePrompt {
  key: string;
  groupId: string;
  bookIds: BookId[];
  phase: 1 | 2 | 3;
  week: number;
  dayIndex: number;
  text: string;
  label?: string;
  kind: 'reflection' | 'observation';
}

export interface PlanTemplate {
  version: number;
  durationDays: number;
  tasks: PlanTemplateTask[];
  prompts: PlanTemplatePrompt[];
  flexDayOffsets: number[];
}

export interface ReadingTask {
  id: string;
  templateKey: string;
  bookId: BookId;
  phase: 1 | 2 | 3;
  week: number;
  dayIndex: number;
  originalDate: LocalDate;
  scheduledDate: LocalDate;
  targetUnits: number;
  plannedStart: number;
  plannedEnd: number;
  timeSlot: TimeSlot;
  kind: 'standard' | 'continuation';
  status: RhythmStatus;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface ScheduledDay {
  date: LocalDate;
  originalDate?: LocalDate;
  phase?: 1 | 2 | 3;
  week?: number;
  isFlexDay: boolean;
  tasks: ReadingTask[];
  prompts: ReflectionPrompt[];
}

export interface ReadingSession {
  id: string;
  taskId: string;
  bookId: BookId;
  mode: SessionMode;
  state: SessionState;
  activityDate: LocalDate;
  startedAt: Instant;
  endedAt?: Instant;
  pausedAt?: Instant;
  accumulatedPauseSeconds: number;
  activeSeconds?: number;
  startPosition: number;
  endPosition?: number;
  note?: string;
  timerHidden: boolean;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface BookmarkEvent {
  id: string;
  bookId: BookId;
  position: number;
  source: 'initial' | 'session' | 'manual' | 'import';
  sessionId?: string;
  effectiveAt: Instant;
  createdAt: Instant;
}

export interface TaskEvent {
  id: string;
  taskId?: string;
  date: LocalDate;
  type: 'started' | 'paused' | 'resumed' | 'completed' | 'skipped' | 'moved' | 'flexFree';
  status?: RhythmStatus;
  sessionId?: string;
  detail?: string;
  createdAt: Instant;
}

export interface ReflectionPrompt {
  id: string;
  templateKey: string;
  groupId: string;
  bookIds: BookId[];
  phase: 1 | 2 | 3;
  week: number;
  originalDate: LocalDate;
  scheduledDate: LocalDate;
  text: string;
  label?: string;
  kind: 'reflection' | 'observation';
}

export interface ReflectionEntry {
  id: string;
  promptId: string;
  value: string;
  writtenDate: LocalDate;
  hiddenFromToday: boolean;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface PlanDateChange {
  taskId: string;
  fromDate: LocalDate;
  toDate: LocalDate;
}

export interface PromptDateChange {
  promptId: string;
  fromDate: LocalDate;
  toDate: LocalDate;
}

export interface PlanAdjustment {
  id: string;
  type: 'single' | 'reflow' | 'undo';
  createdAt: Instant;
  anchorDate: LocalDate;
  newStartDate: LocalDate;
  taskChanges: PlanDateChange[];
  promptChanges: PromptDateChange[];
  inverseOf?: string;
  planStartDateBefore?: LocalDate;
  planStartDateAfter?: LocalDate;
}

export interface AppSnapshot {
  settings: UserSettings;
  books: Book[];
  plan: PlanInstance;
  tasks: ReadingTask[];
  sessions: ReadingSession[];
  bookmarks: BookmarkEvent[];
  taskEvents: TaskEvent[];
  reflectionPrompts: ReflectionPrompt[];
  reflectionEntries: ReflectionEntry[];
  planAdjustments: PlanAdjustment[];
}

export interface BackupPayload extends AppSnapshot {
  schemaVersion: 1;
  appVersion: string;
  exportedAt: Instant;
}

export interface DynamicRange {
  start: number;
  end: number;
  targetUnits: number;
  finished: boolean;
}

export interface PlanAdjustmentPreview {
  anchorTaskId: string;
  anchorDate: LocalDate;
  newStartDate: LocalDate;
  taskChanges: PlanDateChange[];
  promptChanges: PromptDateChange[];
  collisionTaskIds?: string[];
  planStartDateBefore?: LocalDate;
  planStartDateAfter?: LocalDate;
}

export interface BookInsight {
  bookId: BookId;
  position: number;
  total: number;
  percent: number;
  sessionCount: number;
  minutes: number;
  unitsReadInApp: number;
  nextTaskDate?: LocalDate;
  estimatedCompletionDate?: LocalDate;
}

export interface InsightsSummary {
  totalPagesProgress: number;
  totalPagesConfigured: number;
  meditationsProgress: number;
  totalMinutes: number;
  sessionCount: number;
  shortSessionCount: number;
  activeDays7: number;
  activeDays30: number;
  averagePagesPerSession: number;
  averageSessionMinutes: number;
  rhythmCompleted: number;
  rhythmEligible: number;
  rhythmPercent: number;
  plannedUnitsToDate: number;
  actualUnitsToDate: number;
  planShiftDays: number;
  originalEndDate: LocalDate;
  estimatedEndDate?: LocalDate;
  weeklyRhythm: Array<{ week: number; activeDays: number; plannedDays: number }>;
  books: BookInsight[];
}
