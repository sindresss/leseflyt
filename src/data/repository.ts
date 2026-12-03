import {
  applyPlanAdjustmentPreview,
  previewUndoAdjustment,
  type ApplyAdjustmentOptions,
} from '../domain/adjustments';
import { localDateFromInstant, nextOrSameMonday, todayInTimeZone } from '../domain/dates';
import { generateContinuationTasks } from '../domain/continuation';
import { generatePlan } from '../domain/plan';
import {
  calculateActiveSeconds,
  classifySessionResult,
  currentBookmark,
  markFinishedBookTasksUnneeded,
  unavailableReadingReason,
} from '../domain/progress';
import { createDefaultSettings, createSeedBooks } from '../domain/seed';
import { CANONICAL_REFLECTION_FIELD_COUNT, CANONICAL_TASK_COUNT } from '../domain/template';
import type {
  AppSnapshot,
  BackupPayload,
  Book,
  BookId,
  BookmarkEvent,
  Instant,
  LocalDate,
  PlanAdjustment,
  PlanAdjustmentPreview,
  ReadingSession,
  ReadingTask,
  ReflectionEntry,
  RhythmStatus,
  SessionMode,
  TaskEvent,
  UserSettings,
} from '../domain/types';
import {
  type BackupSummary,
  createBackupPayload,
  exportBackupJson,
  exportPlanIcs,
  exportReflectionsMarkdown,
  exportSessionsCsv,
  parseBackupJson,
  validateBackupPayload,
} from './backup';
import { DEFAULT_DATABASE_NAME, LeseflytDatabase } from './database';
import {
  BookSchema,
  BookmarkEventSchema,
  InstantSchema,
  LocalDateSchema,
  PlanAdjustmentSchema,
  ReadingSessionSchema,
  ReflectionEntrySchema,
  TaskEventSchema,
  UserSettingsSchema,
} from './schemas';

export type RepositoryErrorCode =
  | 'NOT_INITIALIZED'
  | 'CORRUPT_DATABASE'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'ACTIVE_SESSION_EXISTS'
  | 'INVALID_SESSION_STATE'
  | 'STALE_ADJUSTMENT'
  | 'ACTIVITY_EXISTS'
  | 'UNDO_NOT_ALLOWED';

export class RepositoryError extends Error {
  constructor(
    readonly code: RepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export interface RepositoryOptions {
  database?: LeseflytDatabase;
  databaseName?: string;
  appVersion?: string;
  clock?: () => Instant;
  idFactory?: (prefix: string) => string;
}

export interface InitializeOptions {
  planStartDate?: LocalDate;
  now?: Instant;
}

export type MutableSettings = Pick<
  UserSettings,
  | 'name'
  | 'timeZone'
  | 'weekStartsOn'
  | 'preferredEveningTime'
  | 'preferredMorningTime'
  | 'preferredDurationMinutes'
  | 'theme'
  | 'showTimeEstimates'
  | 'onboardingCompleted'
  | 'onboardingStep'
>;

export interface CompleteOnboardingInput {
  startDate: LocalDate;
  settingsPatch?: Partial<MutableSettings>;
  bookPositions?: Partial<Record<BookId, number>>;
  now?: Instant;
}

export type UpdateBookPatch = Partial<Pick<Book, 'shortTitle' | 'totalUnits' | 'personalNotes'>> & {
  bookmarkPosition?: number;
};

export interface StartSessionInput {
  taskId: string;
  mode: SessionMode;
  timerHidden?: boolean;
  activityDate?: LocalDate;
  id?: string;
  now?: Instant;
}

export interface CompleteSessionInput {
  endPosition: number;
  note?: string;
  activeSecondsOverride?: number;
  meditationCompleted?: boolean;
  now?: Instant;
}

export interface ManualSessionInput {
  taskId: string;
  /** Optional position the un-timed reading began at; defaults to the current bookmark. */
  startPosition?: number;
  endPosition: number;
  minutes: number;
  note?: string;
  activityDate?: LocalDate;
  id?: string;
  now?: Instant;
}

export interface EditSessionInput {
  endPosition: number;
  minutes?: number;
  note?: string;
  activityDate?: LocalDate;
  meditationCompleted?: boolean;
  now?: Instant;
}

export interface SaveReflectionInput {
  promptId: string;
  value: string;
  hiddenFromToday?: boolean;
  writtenDate?: LocalDate;
  now?: Instant;
}

export interface ApplyDateChangesOptions extends ApplyAdjustmentOptions {
  type?: 'single' | 'reflow' | 'undo';
  /** Atomically updates the visible plan start after a confirmed start-date reflow. */
  updatePlanStartDate?: LocalDate;
}

export interface SessionCompletionResult {
  session: ReadingSession;
  status: Extract<RhythmStatus, 'completed' | 'shortCompleted' | 'partial'>;
}

export interface AppRepository {
  initialize(options?: InitializeOptions): Promise<void>;
  getSnapshot(): Promise<AppSnapshot>;
  getActiveSession(): Promise<ReadingSession | undefined>;
  getCurrentBookmark(bookId: BookId): Promise<number>;
  completeOnboarding(input: CompleteOnboardingInput): Promise<AppSnapshot>;
  updateSettings(patch: Partial<MutableSettings>, now?: Instant): Promise<UserSettings>;
  resetOnboarding(now?: Instant): Promise<UserSettings>;
  updateBook(bookId: BookId, patch: UpdateBookPatch, now?: Instant): Promise<Book>;
  correctBookmark(bookId: BookId, position: number, now?: Instant): Promise<BookmarkEvent>;
  saveReflection(input: SaveReflectionInput): Promise<ReflectionEntry>;
  startSession(input: StartSessionInput): Promise<ReadingSession>;
  pauseSession(sessionId: string, now?: Instant): Promise<ReadingSession>;
  resumeSession(sessionId: string, now?: Instant): Promise<ReadingSession>;
  setTimerHidden(sessionId: string, hidden: boolean, now?: Instant): Promise<ReadingSession>;
  completeSession(sessionId: string, input: CompleteSessionInput): Promise<SessionCompletionResult>;
  recordManualSession(input: ManualSessionInput): Promise<SessionCompletionResult>;
  editSession(sessionId: string, input: EditSessionInput): Promise<SessionCompletionResult>;
  deleteSession(sessionId: string, now?: Instant): Promise<void>;
  skipTask(taskId: string, date?: LocalDate, now?: Instant): Promise<ReadingTask>;
  chooseFlexFree(date: LocalDate, now?: Instant): Promise<TaskEvent>;
  applyDateChanges(
    preview: PlanAdjustmentPreview,
    options?: ApplyDateChangesOptions,
  ): Promise<PlanAdjustment>;
  addAdjustment(adjustment: PlanAdjustment): Promise<void>;
  undoAdjustment(adjustmentId: string, now?: Instant): Promise<PlanAdjustment>;
  undoLastAdjustment(now?: Instant): Promise<PlanAdjustment | undefined>;
  parseBackup(json: string): { payload: BackupPayload; summary: BackupSummary };
  replaceBackup(payload: unknown): Promise<BackupSummary>;
  importBackup(json: string): Promise<BackupSummary>;
  createBackup(now?: Instant): Promise<BackupPayload>;
  exportBackupJson(now?: Instant): Promise<string>;
  exportSessionsCsv(): Promise<string>;
  exportReflectionsMarkdown(): Promise<string>;
  exportPlanIcs(now?: Instant): Promise<string>;
  clearAll(): Promise<void>;
  close(): void;
}

function defaultIdFactory(prefix: string): string {
  const randomId =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}:${randomId}`;
}

function cleanNote(note: string | undefined): string | undefined {
  const value = note?.trim();
  return value ? value : undefined;
}

/** Repair only pending rows generated by legacy onboarding, never recorded activity. */
function normalizeStartingTasks(
  tasks: ReadingTask[],
  books: Book[],
  bookmarks: BookmarkEvent[],
  now: Instant,
): ReadingTask[] {
  const finishedAtSetup = new Set(
    books
      .filter(
        (book) =>
          book.initialPosition >= book.totalUnits &&
          currentBookmark(book, bookmarks) >= book.totalUnits,
      )
      .map((book) => book.id),
  );
  return tasks.map((task) =>
    task.status === 'notStarted' && finishedAtSetup.has(task.bookId)
      ? { ...task, status: 'unneeded', updatedAt: now }
      : task,
  );
}

function assertIntegerInRange(
  value: number,
  minimum: number,
  maximum: number,
  label: string,
): void {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RepositoryError(
      'INVALID_INPUT',
      `${label} må være et heltall mellom ${minimum} og ${maximum}.`,
    );
  }
}

function initialBookmarks(books: Book[], now: Instant): BookmarkEvent[] {
  return books.map((book) =>
    BookmarkEventSchema.parse({
      id: `bookmark:initial:${book.id}`,
      bookId: book.id,
      position: book.initialPosition,
      source: 'initial',
      effectiveAt: now,
      createdAt: now,
    }),
  );
}

function sortSnapshot(snapshot: AppSnapshot): AppSnapshot {
  return {
    ...snapshot,
    books: [...snapshot.books].sort((left, right) => left.id.localeCompare(right.id)),
    tasks: [...snapshot.tasks].sort(
      (left, right) =>
        left.scheduledDate.localeCompare(right.scheduledDate) || left.id.localeCompare(right.id),
    ),
    sessions: [...snapshot.sessions].sort((left, right) =>
      left.startedAt.localeCompare(right.startedAt),
    ),
    bookmarks: [...snapshot.bookmarks].sort((left, right) =>
      left.effectiveAt.localeCompare(right.effectiveAt),
    ),
    taskEvents: [...snapshot.taskEvents].sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt),
    ),
    reflectionPrompts: [...snapshot.reflectionPrompts].sort(
      (left, right) =>
        left.scheduledDate.localeCompare(right.scheduledDate) || left.id.localeCompare(right.id),
    ),
    reflectionEntries: [...snapshot.reflectionEntries].sort((left, right) =>
      left.writtenDate.localeCompare(right.writtenDate),
    ),
    planAdjustments: [...snapshot.planAdjustments].sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt),
    ),
  };
}

export class DexieAppRepository implements AppRepository {
  readonly database: LeseflytDatabase;
  private readonly appVersion: string;
  private readonly clock: () => Instant;
  private readonly makeId: (prefix: string) => string;
  private checkedInitialBookmarks = false;

  constructor(options: RepositoryOptions = {}) {
    this.database =
      options.database ?? new LeseflytDatabase(options.databaseName ?? DEFAULT_DATABASE_NAME);
    this.appVersion = options.appVersion ?? '1.0.0';
    this.clock = options.clock ?? (() => new Date().toISOString());
    this.makeId = options.idFactory ?? defaultIdFactory;
  }

  private timestamp(explicit?: Instant): Instant {
    return InstantSchema.parse(explicit ?? this.clock());
  }

  async initialize(options: InitializeOptions = {}): Promise<void> {
    const now = this.timestamp(options.now);
    const localToday = todayInTimeZone('Europe/Oslo', new Date(now));
    const planStartDate = LocalDateSchema.parse(
      options.planStartDate ?? nextOrSameMonday(localToday),
    );
    const books = createSeedBooks(now);
    const settings = createDefaultSettings(planStartDate, now);
    const generated = generatePlan(planStartDate, now);
    const bookmarks = initialBookmarks(books, now);

    await this.database.transaction('rw', this.database.domainTables, async () => {
      const counts = await Promise.all(this.database.domainTables.map((table) => table.count()));
      if (counts.every((count) => count === 0)) {
        await Promise.all([
          this.database.settings.add(UserSettingsSchema.parse(settings)),
          this.database.books.bulkAdd(books.map((book) => BookSchema.parse(book))),
          this.database.plan.add(generated.plan),
          this.database.tasks.bulkAdd(generated.tasks),
          this.database.reflectionPrompts.bulkAdd(generated.reflectionPrompts),
          this.database.bookmarks.bulkAdd(bookmarks),
        ]);
        return;
      }

      const [storedSettings, storedPlan] = await Promise.all([
        this.database.settings.get('settings'),
        this.database.plan.get('primary-plan'),
      ]);
      const [settingsCount, bookCount, planCount, taskCount, , , , promptCount] = counts;
      if (
        !storedSettings ||
        !storedPlan ||
        settingsCount !== 1 ||
        bookCount !== 5 ||
        planCount !== 1 ||
        (taskCount ?? 0) < CANONICAL_TASK_COUNT ||
        promptCount !== CANONICAL_REFLECTION_FIELD_COUNT
      ) {
        throw new RepositoryError(
          'CORRUPT_DATABASE',
          'Lokale data er ufullstendige. Importer en sikkerhetskopi eller slett lokale data.',
        );
      }
      if (!this.checkedInitialBookmarks) {
        // Older onboarding left untouched rows pending even for books already read in full.
        const initialFinished = (await this.database.books.toArray()).filter(
          (book) => book.initialPosition === book.totalUnits,
        );
        if (initialFinished.length) {
          const tasks = await this.database.tasks.where('status').equals('notStarted').toArray();
          const events = await this.database.bookmarks.toArray();
          const repairs = normalizeStartingTasks(tasks, initialFinished, events, now).filter(
            (task) => task.status === 'unneeded',
          );
          if (repairs.length) await this.database.tasks.bulkPut(repairs);
        }
      }
    });
    this.checkedInitialBookmarks = true;
  }

  async getSnapshot(): Promise<AppSnapshot> {
    return this.database.transaction('r', this.database.domainTables, async () => {
      const [
        settings,
        books,
        plan,
        tasks,
        sessions,
        bookmarks,
        taskEvents,
        reflectionPrompts,
        reflectionEntries,
        planAdjustments,
      ] = await Promise.all([
        this.database.settings.get('settings'),
        this.database.books.toArray(),
        this.database.plan.get('primary-plan'),
        this.database.tasks.toArray(),
        this.database.sessions.toArray(),
        this.database.bookmarks.toArray(),
        this.database.taskEvents.toArray(),
        this.database.reflectionPrompts.toArray(),
        this.database.reflectionEntries.toArray(),
        this.database.planAdjustments.toArray(),
      ]);
      if (!settings || !plan) {
        throw new RepositoryError('NOT_INITIALIZED', 'Leseflyt er ikke initialisert.');
      }
      return sortSnapshot({
        settings,
        books,
        plan,
        tasks,
        sessions,
        bookmarks,
        taskEvents,
        reflectionPrompts,
        reflectionEntries,
        planAdjustments,
      });
    });
  }

  async getActiveSession(): Promise<ReadingSession | undefined> {
    return this.database.sessions
      .filter((session) => session.state === 'active' || session.state === 'paused')
      .first();
  }

  async getCurrentBookmark(bookId: BookId): Promise<number> {
    return this.database.transaction(
      'r',
      [this.database.books, this.database.bookmarks],
      async () => {
        const book = await this.requireBook(bookId);
        const events = await this.database.bookmarks.where('bookId').equals(bookId).toArray();
        return currentBookmark(book, events);
      },
    );
  }

  async completeOnboarding(input: CompleteOnboardingInput): Promise<AppSnapshot> {
    const now = this.timestamp(input.now);
    const startDate = LocalDateSchema.parse(input.startDate);
    await this.initialize({ planStartDate: startDate, now });
    const generated = generatePlan(startDate, now);

    await this.database.transaction('rw', this.database.domainTables, async () => {
      const [sessionCount, eventCount, entryCount, adjustmentCount, nonInitialBookmarkCount] =
        await Promise.all([
          this.database.sessions.count(),
          this.database.taskEvents.count(),
          this.database.reflectionEntries.filter((entry) => entry.value.trim().length > 0).count(),
          this.database.planAdjustments.count(),
          this.database.bookmarks.filter((bookmark) => bookmark.source !== 'initial').count(),
        ]);

      const settings = await this.requireSettings();
      const hasActivity =
        sessionCount + eventCount + entryCount + adjustmentCount + nonInitialBookmarkCount > 0;
      if (hasActivity) {
        await this.database.settings.put(
          UserSettingsSchema.parse({
            ...settings,
            ...input.settingsPatch,
            id: 'settings',
            locale: 'nb-NO',
            planStartDate: settings.planStartDate,
            onboardingCompleted: true,
            onboardingStep: 4,
            createdAt: settings.createdAt,
            updatedAt: now,
          }),
        );
        return;
      }

      const books = await this.database.books.toArray();
      const updatedBooks = books.map((book) => {
        const position = input.bookPositions?.[book.id] ?? book.initialPosition;
        assertIntegerInRange(position, 0, book.totalUnits, `Startposisjon for ${book.shortTitle}`);
        return BookSchema.parse({ ...book, initialPosition: position, updatedAt: now });
      });
      const updatedSettings = UserSettingsSchema.parse({
        ...settings,
        ...input.settingsPatch,
        id: 'settings',
        locale: 'nb-NO',
        planStartDate: startDate,
        onboardingCompleted: true,
        onboardingStep: 4,
        createdAt: settings.createdAt,
        updatedAt: now,
      });

      await Promise.all([
        this.database.tasks.clear(),
        this.database.reflectionPrompts.clear(),
        this.database.plan.clear(),
        this.database.planAdjustments.clear(),
        this.database.bookmarks.clear(),
      ]);
      const startingBookmarks = initialBookmarks(updatedBooks, now);
      await Promise.all([
        this.database.settings.put(updatedSettings),
        this.database.books.bulkPut(updatedBooks),
        this.database.plan.put(generated.plan),
        this.database.tasks.bulkAdd(
          markFinishedBookTasksUnneeded(generated.tasks, updatedBooks, startingBookmarks, now),
        ),
        this.database.reflectionPrompts.bulkAdd(generated.reflectionPrompts),
        this.database.bookmarks.bulkAdd(startingBookmarks),
      ]);
    });

    try {
      await globalThis.navigator?.storage?.persist?.();
    } catch {
      // Persistent storage is best effort; IndexedDB remains usable when denied.
    }
    return this.getSnapshot();
  }

  async updateSettings(
    patch: Partial<MutableSettings>,
    explicitNow?: Instant,
  ): Promise<UserSettings> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction('rw', this.database.settings, async () => {
      const settings = await this.requireSettings();
      const next = UserSettingsSchema.parse({
        ...settings,
        ...patch,
        id: 'settings',
        locale: 'nb-NO',
        planStartDate: settings.planStartDate,
        createdAt: settings.createdAt,
        updatedAt: now,
      });
      await this.database.settings.put(next);
      return next;
    });
  }

  async resetOnboarding(now?: Instant): Promise<UserSettings> {
    return this.updateSettings({ onboardingCompleted: false, onboardingStep: 1 }, now);
  }

  async updateBook(bookId: BookId, patch: UpdateBookPatch, explicitNow?: Instant): Promise<Book> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.books,
        this.database.bookmarks,
        this.database.sessions,
        this.database.plan,
        this.database.tasks,
        this.database.taskEvents,
      ],
      async () => {
        const [settings, book] = await Promise.all([
          this.requireSettings(),
          this.requireBook(bookId),
        ]);
        const events = await this.database.bookmarks.where('bookId').equals(bookId).toArray();
        const highestRecordedPosition = events.reduce(
          (highest, event) => Math.max(highest, event.position),
          book.initialPosition,
        );
        if (patch.totalUnits !== undefined && patch.totalUnits < highestRecordedPosition) {
          throw new RepositoryError(
            'INVALID_INPUT',
            'Boktotalen kan ikke være lavere enn en registrert lesehistorikk.',
          );
        }
        const { bookmarkPosition, ...fields } = patch;
        const next = BookSchema.parse({ ...book, ...fields, id: book.id, updatedAt: now });
        const changingBookmark =
          bookmarkPosition !== undefined && bookmarkPosition !== currentBookmark(book, events);
        if (next.totalUnits !== book.totalUnits || changingBookmark)
          await this.assertBookPositionEditable(book.id);
        if (changingBookmark)
          await this.writeBookmarkCorrection(next, bookmarkPosition, events, now);
        await this.database.books.put(next);
        if (next.totalUnits !== book.totalUnits || changingBookmark) {
          await this.reconcileBookTaskStatuses(next, now);
          await this.ensureContinuationTasks(
            next,
            localDateFromInstant(now, settings.timeZone),
            now,
          );
        }
        return next;
      },
    );
  }

  async correctBookmark(
    bookId: BookId,
    position: number,
    explicitNow?: Instant,
  ): Promise<BookmarkEvent> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.books,
        this.database.bookmarks,
        this.database.sessions,
        this.database.plan,
        this.database.tasks,
        this.database.taskEvents,
      ],
      async () => {
        const [settings, book] = await Promise.all([
          this.requireSettings(),
          this.requireBook(bookId),
        ]);
        await this.assertBookPositionEditable(bookId);
        const existing = await this.database.bookmarks.where('bookId').equals(bookId).toArray();
        const event = await this.writeBookmarkCorrection(book, position, existing, now);
        await this.reconcileBookTaskStatuses(book, now);
        await this.ensureContinuationTasks(book, localDateFromInstant(now, settings.timeZone), now);
        return event;
      },
    );
  }

  async saveReflection(input: SaveReflectionInput): Promise<ReflectionEntry> {
    const now = this.timestamp(input.now);
    return this.database.transaction(
      'rw',
      [this.database.settings, this.database.reflectionPrompts, this.database.reflectionEntries],
      async () => {
        const [settings, prompt, existing] = await Promise.all([
          this.requireSettings(),
          this.database.reflectionPrompts.get(input.promptId),
          this.database.reflectionEntries.where('promptId').equals(input.promptId).first(),
        ]);
        if (!prompt) throw new RepositoryError('NOT_FOUND', 'Refleksjonsprompten finnes ikke.');
        const entry = ReflectionEntrySchema.parse({
          id: existing?.id ?? `reflection:${prompt.id}`,
          promptId: prompt.id,
          value: input.value,
          writtenDate: existing?.value.trim()
            ? existing.writtenDate
            : (input.writtenDate ?? localDateFromInstant(now, settings.timeZone)),
          hiddenFromToday: input.value.trim()
            ? (input.hiddenFromToday ?? existing?.hiddenFromToday ?? false)
            : false,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        });
        await this.database.reflectionEntries.put(entry);
        return entry;
      },
    );
  }

  async startSession(input: StartSessionInput): Promise<ReadingSession> {
    const now = this.timestamp(input.now);
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.books,
        this.database.bookmarks,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
      ],
      async () => {
        const existingActive = await this.getActiveSessionInTransaction();
        if (existingActive) {
          if (existingActive.taskId === input.taskId) return existingActive;
          throw new RepositoryError(
            'ACTIVE_SESSION_EXISTS',
            'Avslutt den aktive økten før du starter en ny.',
          );
        }
        const [settings, task] = await Promise.all([
          this.requireSettings(),
          this.requireTask(input.taskId),
        ]);
        const book = await this.requireBook(task.bookId);
        const bookmarkEvents = await this.database.bookmarks
          .where('bookId')
          .equals(book.id)
          .toArray();
        const position = currentBookmark(book, bookmarkEvents);
        const unavailable = unavailableReadingReason(task.status, position >= book.totalUnits);
        if (unavailable) throw new RepositoryError('INVALID_INPUT', unavailable);
        const session = ReadingSessionSchema.parse({
          id: input.id ?? this.makeId('session'),
          taskId: task.id,
          bookId: book.id,
          mode: input.mode,
          state: 'active',
          activityDate: input.activityDate ?? localDateFromInstant(now, settings.timeZone),
          startedAt: now,
          accumulatedPauseSeconds: 0,
          startPosition: position,
          timerHidden: input.timerHidden ?? input.mode === 'untimed',
          createdAt: now,
          updatedAt: now,
        });
        const event = TaskEventSchema.parse({
          id: this.makeId('task-event:started'),
          taskId: task.id,
          date: session.activityDate,
          type: 'started',
          status: 'inProgress',
          sessionId: session.id,
          createdAt: now,
        });
        const nextTask = { ...task, status: 'inProgress' as const, updatedAt: now };
        await Promise.all([
          this.database.sessions.add(session),
          this.database.taskEvents.add(event),
          this.database.tasks.put(nextTask),
        ]);
        return session;
      },
    );
  }

  async pauseSession(sessionId: string, explicitNow?: Instant): Promise<ReadingSession> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [this.database.sessions, this.database.taskEvents],
      async () => {
        const session = await this.requireSession(sessionId);
        if (session.state === 'paused') return session;
        if (session.state !== 'active') {
          throw new RepositoryError('INVALID_SESSION_STATE', 'Bare en aktiv økt kan pauses.');
        }
        this.assertChronological(session.startedAt, now);
        const next = ReadingSessionSchema.parse({
          ...session,
          state: 'paused',
          pausedAt: now,
          updatedAt: now,
        });
        const event = TaskEventSchema.parse({
          id: this.makeId('task-event:paused'),
          taskId: session.taskId,
          date: session.activityDate,
          type: 'paused',
          status: 'inProgress',
          sessionId,
          createdAt: now,
        });
        await Promise.all([this.database.sessions.put(next), this.database.taskEvents.add(event)]);
        return next;
      },
    );
  }

  async resumeSession(sessionId: string, explicitNow?: Instant): Promise<ReadingSession> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [this.database.sessions, this.database.taskEvents],
      async () => {
        const session = await this.requireSession(sessionId);
        if (session.state === 'active') return session;
        if (session.state !== 'paused' || !session.pausedAt) {
          throw new RepositoryError('INVALID_SESSION_STATE', 'Bare en pauset økt kan fortsettes.');
        }
        this.assertChronological(session.pausedAt, now);
        const pauseSeconds = Math.max(
          0,
          Math.floor((Date.parse(now) - Date.parse(session.pausedAt)) / 1_000),
        );
        const next = ReadingSessionSchema.parse({
          ...session,
          state: 'active',
          pausedAt: undefined,
          accumulatedPauseSeconds: session.accumulatedPauseSeconds + pauseSeconds,
          updatedAt: now,
        });
        const event = TaskEventSchema.parse({
          id: this.makeId('task-event:resumed'),
          taskId: session.taskId,
          date: session.activityDate,
          type: 'resumed',
          status: 'inProgress',
          sessionId,
          createdAt: now,
        });
        await Promise.all([this.database.sessions.put(next), this.database.taskEvents.add(event)]);
        return next;
      },
    );
  }

  async setTimerHidden(
    sessionId: string,
    hidden: boolean,
    explicitNow?: Instant,
  ): Promise<ReadingSession> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction('rw', this.database.sessions, async () => {
      const session = await this.requireSession(sessionId);
      if (session.state === 'completed') {
        throw new RepositoryError(
          'INVALID_SESSION_STATE',
          'Timerinnstillingen kan bare endres for en aktiv økt.',
        );
      }
      const next = ReadingSessionSchema.parse({ ...session, timerHidden: hidden, updatedAt: now });
      await this.database.sessions.put(next);
      return next;
    });
  }

  async completeSession(
    sessionId: string,
    input: CompleteSessionInput,
  ): Promise<SessionCompletionResult> {
    const now = this.timestamp(input.now);
    return this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.bookmarks,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
      ],
      async () => {
        const session = await this.requireSession(sessionId);
        if (session.state === 'completed') {
          const event = await this.database.taskEvents
            .where('sessionId')
            .equals(session.id)
            .filter((candidate) => candidate.type === 'completed')
            .last();
          const status = event?.status;
          if (status === 'completed' || status === 'shortCompleted' || status === 'partial') {
            return { session, status };
          }
          throw new RepositoryError('INVALID_SESSION_STATE', 'Økten er allerede avsluttet.');
        }
        const [task, book] = await Promise.all([
          this.requireTask(session.taskId),
          this.requireBook(session.bookId),
        ]);
        assertIntegerInRange(
          input.endPosition,
          session.startPosition,
          book.totalUnits,
          'Sluttposisjon',
        );
        this.assertChronological(session.startedAt, now);
        const activeSeconds =
          input.activeSecondsOverride === undefined
            ? calculateActiveSeconds(session, now)
            : input.activeSecondsOverride;
        assertIntegerInRange(activeSeconds, 0, Number.MAX_SAFE_INTEGER, 'Aktiv tid');
        const status = classifySessionResult({
          task,
          book,
          startPosition: session.startPosition,
          endPosition: input.endPosition,
          activeSeconds,
          meditationCompleted: input.meditationCompleted,
        });
        const completed = ReadingSessionSchema.parse({
          ...session,
          state: 'completed',
          endedAt: now,
          pausedAt: undefined,
          activeSeconds,
          endPosition: input.endPosition,
          note: cleanNote(input.note),
          updatedAt: now,
        });
        await this.persistCompletedSession(completed, task, book, status, now);
        return { session: completed, status };
      },
    );
  }

  async recordManualSession(input: ManualSessionInput): Promise<SessionCompletionResult> {
    const now = this.timestamp(input.now);
    assertIntegerInRange(input.minutes, 0, 24 * 60, 'Minutter');
    const activeSeconds = input.minutes * 60;
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.books,
        this.database.bookmarks,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
      ],
      async () => {
        const active = await this.getActiveSessionInTransaction();
        if (active) {
          throw new RepositoryError(
            'ACTIVE_SESSION_EXISTS',
            'Avslutt den aktive økten før du registrerer en manuell økt.',
          );
        }
        const [settings, task] = await Promise.all([
          this.requireSettings(),
          this.requireTask(input.taskId),
        ]);
        const book = await this.requireBook(task.bookId);
        const events = await this.database.bookmarks.where('bookId').equals(book.id).toArray();
        const bookmarkPosition = currentBookmark(book, events);
        const unavailable = unavailableReadingReason(
          task.status,
          bookmarkPosition >= book.totalUnits,
        );
        if (unavailable) throw new RepositoryError('INVALID_INPUT', unavailable);
        const startPosition = input.startPosition ?? bookmarkPosition;
        assertIntegerInRange(startPosition, 0, bookmarkPosition, 'Startposisjon');
        assertIntegerInRange(
          input.endPosition,
          Math.max(startPosition, bookmarkPosition),
          book.totalUnits,
          'Sluttposisjon',
        );
        const startedAt = new Date(Date.parse(now) - activeSeconds * 1_000).toISOString();
        const session = ReadingSessionSchema.parse({
          id: input.id ?? this.makeId('session'),
          taskId: task.id,
          bookId: book.id,
          mode: 'manual',
          state: 'completed',
          activityDate: input.activityDate ?? localDateFromInstant(now, settings.timeZone),
          startedAt,
          endedAt: now,
          accumulatedPauseSeconds: 0,
          activeSeconds,
          startPosition,
          endPosition: input.endPosition,
          note: cleanNote(input.note),
          timerHidden: true,
          createdAt: now,
          updatedAt: now,
        });
        const status = classifySessionResult({
          task,
          book,
          startPosition,
          endPosition: input.endPosition,
          activeSeconds,
          meditationCompleted: book.unit === 'day' && input.endPosition > startPosition,
        });
        await this.persistCompletedSession(session, task, book, status, now);
        return { session, status };
      },
    );
  }

  async editSession(sessionId: string, input: EditSessionInput): Promise<SessionCompletionResult> {
    const now = this.timestamp(input.now);
    if (input.minutes !== undefined) assertIntegerInRange(input.minutes, 0, 24 * 60, 'Minutter');
    return this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.bookmarks,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
      ],
      async () => {
        const session = await this.requireSession(sessionId);
        if (session.state !== 'completed') {
          throw new RepositoryError(
            'INVALID_SESSION_STATE',
            'Bare avsluttede økter kan redigeres.',
          );
        }
        if (input.endPosition !== session.endPosition) {
          await this.assertBookPositionEditable(session.bookId);
        }
        const [task, book] = await Promise.all([
          this.requireTask(session.taskId),
          this.requireBook(session.bookId),
        ]);
        assertIntegerInRange(
          input.endPosition,
          session.startPosition,
          book.totalUnits,
          'Sluttposisjon',
        );
        const activeSeconds =
          input.minutes === undefined ? calculateActiveSeconds(session, now) : input.minutes * 60;
        const status = classifySessionResult({
          task,
          book,
          startPosition: session.startPosition,
          endPosition: input.endPosition,
          activeSeconds,
          meditationCompleted: input.meditationCompleted,
        });
        const updated = ReadingSessionSchema.parse({
          ...session,
          activityDate: input.activityDate ?? session.activityDate,
          activeSeconds,
          endPosition: input.endPosition,
          note: input.note === undefined ? session.note : cleanNote(input.note),
          updatedAt: now,
        });
        await this.persistCompletedSession(updated, task, book, status, now);
        return { session: updated, status };
      },
    );
  }

  async deleteSession(sessionId: string, explicitNow?: Instant): Promise<void> {
    const now = this.timestamp(explicitNow);
    await this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.bookmarks,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
      ],
      async () => {
        const session = await this.requireSession(sessionId);
        if (session.state !== 'completed') {
          throw new RepositoryError(
            'INVALID_SESSION_STATE',
            'Bare avsluttede økter kan slettes fra historikken.',
          );
        }
        await this.assertBookPositionEditable(session.bookId);
        const [book, task] = await Promise.all([
          this.requireBook(session.bookId),
          this.requireTask(session.taskId),
        ]);
        await Promise.all([
          this.database.sessions.delete(sessionId),
          this.database.bookmarks.where('sessionId').equals(sessionId).delete(),
          this.database.taskEvents.where('sessionId').equals(sessionId).delete(),
          this.database.tasks.put({ ...task, status: 'notStarted', updatedAt: now }),
        ]);
        await this.reconcileBookTaskStatuses(book, now);
        await this.ensureContinuationTasks(book, session.activityDate, now);
      },
    );
  }

  async skipTask(taskId: string, date?: LocalDate, explicitNow?: Instant): Promise<ReadingTask> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.tasks,
        this.database.taskEvents,
        this.database.sessions,
      ],
      async () => {
        const [settings, task] = await Promise.all([
          this.requireSettings(),
          this.requireTask(taskId),
        ]);
        if ((await this.getActiveSessionInTransaction())?.taskId === taskId) {
          throw new RepositoryError(
            'ACTIVE_SESSION_EXISTS',
            'Avslutt leseøkten før du hopper over oppgaven.',
          );
        }
        if (
          task.status === 'completed' ||
          task.status === 'shortCompleted' ||
          task.status === 'unneeded'
        ) {
          throw new RepositoryError(
            'INVALID_INPUT',
            'En gjennomført oppgave kan ikke hoppes over.',
          );
        }
        const eventDate = LocalDateSchema.parse(
          date ?? localDateFromInstant(now, settings.timeZone),
        );
        const event = TaskEventSchema.parse({
          id: this.makeId('task-event:skipped'),
          taskId,
          date: eventDate,
          type: 'skipped',
          status: 'skipped',
          createdAt: now,
        });
        const next = { ...task, status: 'skipped' as const, updatedAt: now };
        await Promise.all([this.database.tasks.put(next), this.database.taskEvents.add(event)]);
        return next;
      },
    );
  }

  async chooseFlexFree(date: LocalDate, explicitNow?: Instant): Promise<TaskEvent> {
    const now = this.timestamp(explicitNow);
    const localDate = LocalDateSchema.parse(date);
    return this.database.transaction('rw', this.database.taskEvents, async () => {
      const id = `task-event:flex-free:${localDate}`;
      const existing = await this.database.taskEvents.get(id);
      if (existing) return existing;
      const event = TaskEventSchema.parse({
        id,
        date: localDate,
        type: 'flexFree',
        status: 'free',
        createdAt: now,
      });
      await this.database.taskEvents.add(event);
      return event;
    });
  }

  async applyDateChanges(
    preview: PlanAdjustmentPreview,
    options: ApplyDateChangesOptions = {},
  ): Promise<PlanAdjustment> {
    const now = this.timestamp(options.now);
    const requestedPlanStartDate =
      options.updatePlanStartDate ?? options.planStartDateAfter ?? preview.planStartDateAfter;
    const updatePlanStartDate =
      requestedPlanStartDate === undefined
        ? undefined
        : LocalDateSchema.parse(requestedPlanStartDate);
    if (preview.taskChanges.length + preview.promptChanges.length === 0) {
      throw new RepositoryError('INVALID_INPUT', 'Planendringen inneholder ingen endringer.');
    }
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.plan,
        this.database.tasks,
        this.database.reflectionPrompts,
        this.database.planAdjustments,
        this.database.taskEvents,
        this.database.reflectionEntries,
        this.database.sessions,
      ],
      () => this.applyDateChangesInTransaction(preview, options, now, updatePlanStartDate),
    );
  }

  async addAdjustment(adjustment: PlanAdjustment): Promise<void> {
    const parsed = PlanAdjustmentSchema.parse(adjustment);
    await this.applyDateChanges(
      {
        anchorTaskId: parsed.taskChanges[0]?.taskId ?? '',
        anchorDate: parsed.anchorDate,
        newStartDate: parsed.newStartDate,
        taskChanges: parsed.taskChanges,
        promptChanges: parsed.promptChanges,
        collisionTaskIds: [],
        planStartDateBefore: parsed.planStartDateBefore,
        planStartDateAfter: parsed.planStartDateAfter,
      },
      {
        id: parsed.id,
        type: parsed.type,
        inverseOf: parsed.inverseOf,
        updatePlanStartDate: parsed.planStartDateAfter,
        now: parsed.createdAt,
      },
    );
  }

  async undoAdjustment(adjustmentId: string, explicitNow?: Instant): Promise<PlanAdjustment> {
    const now = this.timestamp(explicitNow);
    return this.database.transaction(
      'rw',
      [
        this.database.settings,
        this.database.plan,
        this.database.tasks,
        this.database.sessions,
        this.database.taskEvents,
        this.database.reflectionPrompts,
        this.database.planAdjustments,
        this.database.reflectionEntries,
      ],
      async () => {
        const [adjustment, inverse, tasks, prompts, sessions, events] = await Promise.all([
          this.database.planAdjustments.get(adjustmentId),
          this.database.planAdjustments.where('inverseOf').equals(adjustmentId).first(),
          this.database.tasks.toArray(),
          this.database.reflectionPrompts.toArray(),
          this.database.sessions.toArray(),
          this.database.taskEvents.toArray(),
        ]);
        if (!adjustment) throw new RepositoryError('NOT_FOUND', 'Planjusteringen finnes ikke.');
        if (inverse) {
          throw new RepositoryError('UNDO_NOT_ALLOWED', 'Planjusteringen er allerede angret.');
        }
        let preview: PlanAdjustmentPreview;
        try {
          preview = previewUndoAdjustment(adjustment, tasks, prompts, sessions, events);
        } catch (error) {
          throw new RepositoryError(
            'UNDO_NOT_ALLOWED',
            error instanceof Error ? error.message : 'Planjusteringen kan ikke angres.',
          );
        }
        const updatePlanStartDate =
          preview.planStartDateAfter === undefined
            ? undefined
            : LocalDateSchema.parse(preview.planStartDateAfter);
        return this.applyDateChangesInTransaction(
          preview,
          {
            type: 'undo',
            inverseOf: adjustment.id,
            updatePlanStartDate,
            now,
          },
          now,
          updatePlanStartDate,
        );
      },
    );
  }

  async undoLastAdjustment(explicitNow?: Instant): Promise<PlanAdjustment | undefined> {
    const adjustments = await this.database.planAdjustments
      .orderBy('createdAt')
      .reverse()
      .toArray();
    const inverses = new Set(
      adjustments.flatMap((adjustment) => (adjustment.inverseOf ? [adjustment.inverseOf] : [])),
    );
    const latest = adjustments.find(
      (adjustment) => adjustment.type !== 'undo' && !inverses.has(adjustment.id),
    );
    return latest ? this.undoAdjustment(latest.id, explicitNow) : undefined;
  }

  parseBackup(json: string): { payload: BackupPayload; summary: BackupSummary } {
    return parseBackupJson(json);
  }

  async replaceBackup(input: unknown): Promise<BackupSummary> {
    const payload = validateBackupPayload(input);
    const repairedTasks = normalizeStartingTasks(
      payload.tasks,
      payload.books,
      payload.bookmarks,
      this.timestamp(),
    );
    await this.database.transaction('rw', this.database.domainTables, async () => {
      await Promise.all(this.database.domainTables.map((table) => table.clear()));
      await Promise.all([
        this.database.settings.add(payload.settings),
        this.database.books.bulkAdd(payload.books),
        this.database.plan.add(payload.plan),
        this.database.tasks.bulkAdd(repairedTasks),
        this.database.sessions.bulkAdd(payload.sessions),
        this.database.bookmarks.bulkAdd(payload.bookmarks),
        this.database.taskEvents.bulkAdd(payload.taskEvents),
        this.database.reflectionPrompts.bulkAdd(payload.reflectionPrompts),
        this.database.reflectionEntries.bulkAdd(payload.reflectionEntries),
        this.database.planAdjustments.bulkAdd(payload.planAdjustments),
      ]);
    });
    return {
      books: payload.books.length,
      tasks: payload.tasks.length,
      sessions: payload.sessions.length,
      reflections: payload.reflectionEntries.filter((entry) => entry.value.trim().length > 0)
        .length,
      exportedAt: payload.exportedAt,
      appVersion: payload.appVersion,
    };
  }

  async importBackup(json: string): Promise<BackupSummary> {
    const { payload } = this.parseBackup(json);
    return this.replaceBackup(payload);
  }

  async createBackup(explicitNow?: Instant): Promise<BackupPayload> {
    return createBackupPayload(
      await this.getSnapshot(),
      this.appVersion,
      this.timestamp(explicitNow),
    );
  }

  async exportBackupJson(explicitNow?: Instant): Promise<string> {
    return exportBackupJson(await this.getSnapshot(), this.appVersion, this.timestamp(explicitNow));
  }

  async exportSessionsCsv(): Promise<string> {
    return exportSessionsCsv(await this.getSnapshot());
  }

  async exportReflectionsMarkdown(): Promise<string> {
    return exportReflectionsMarkdown(await this.getSnapshot());
  }

  async exportPlanIcs(explicitNow?: Instant): Promise<string> {
    return exportPlanIcs(await this.getSnapshot(), this.timestamp(explicitNow));
  }

  async clearAll(): Promise<void> {
    await this.database.transaction('rw', this.database.domainTables, async () => {
      await Promise.all(this.database.domainTables.map((table) => table.clear()));
    });
  }

  close(): void {
    this.database.close();
  }

  private async applyDateChangesInTransaction(
    preview: PlanAdjustmentPreview,
    options: ApplyDateChangesOptions,
    now: Instant,
    updatePlanStartDate: LocalDate | undefined,
  ): Promise<PlanAdjustment> {
    const [tasks, prompts, settings, plan, entries, sessions] = await Promise.all([
      this.database.tasks.toArray(),
      this.database.reflectionPrompts.toArray(),
      updatePlanStartDate === undefined ? undefined : this.requireSettings(),
      updatePlanStartDate === undefined ? undefined : this.database.plan.get('primary-plan'),
      this.database.reflectionEntries.toArray(),
      this.database.sessions.toArray(),
    ]);
    if (updatePlanStartDate !== undefined && (!settings || !plan)) {
      throw new RepositoryError('NOT_INITIALIZED', 'Leseflyt er ikke initialisert.');
    }
    if (
      (preview.planStartDateBefore !== undefined &&
        preview.planStartDateBefore !== plan?.currentStartDate) ||
      sessions.some(
        (session) =>
          session.state !== 'completed' &&
          preview.taskChanges.some((change) => change.taskId === session.taskId),
      ) ||
      entries.some(
        (entry) =>
          entry.value.trim().length > 0 &&
          preview.promptChanges.some((change) => change.promptId === entry.promptId),
      )
    ) {
      throw new RepositoryError(
        'STALE_ADJUSTMENT',
        'Planen har fått ny aktivitet etter forhåndsvisningen. Lag en ny forhåndsvisning.',
      );
    }

    let applied;
    try {
      applied = applyPlanAdjustmentPreview(tasks, prompts, preview, {
        ...options,
        now,
        id: options.id ?? this.makeId('adjustment'),
        planStartDateBefore:
          options.planStartDateBefore ?? preview.planStartDateBefore ?? settings?.planStartDate,
        planStartDateAfter: updatePlanStartDate,
      });
    } catch (error) {
      throw new RepositoryError(
        'STALE_ADJUSTMENT',
        error instanceof Error ? error.message : 'Planen ble endret etter forhåndsvisningen.',
      );
    }
    const adjustment = PlanAdjustmentSchema.parse(applied.adjustment);
    const changedTaskIds = new Set(adjustment.taskChanges.map((change) => change.taskId));
    const changedTasks = applied.tasks.filter((task) => changedTaskIds.has(task.id));
    const changedPromptIds = new Set(adjustment.promptChanges.map((change) => change.promptId));
    const changedPrompts = applied.prompts.filter((prompt) => changedPromptIds.has(prompt.id));
    const events = adjustment.taskChanges.map((change) => {
      const task = changedTasks.find((candidate) => candidate.id === change.taskId);
      return TaskEventSchema.parse({
        id: this.makeId('task-event:moved'),
        taskId: change.taskId,
        date: change.toDate,
        type: 'moved',
        status: task?.status ?? 'moved',
        detail: `${change.fromDate} → ${change.toDate}`,
        createdAt: now,
      });
    });
    const writes: Array<Promise<unknown>> = [
      this.database.tasks.bulkPut(changedTasks),
      this.database.reflectionPrompts.bulkPut(changedPrompts),
      this.database.planAdjustments.add(adjustment),
      this.database.taskEvents.bulkAdd(events),
    ];
    if (updatePlanStartDate !== undefined && settings && plan) {
      writes.push(
        this.database.settings.put(
          UserSettingsSchema.parse({
            ...settings,
            planStartDate: updatePlanStartDate,
            updatedAt: now,
          }),
        ),
        this.database.plan.put({
          ...plan,
          currentStartDate: updatePlanStartDate,
          updatedAt: now,
        }),
      );
    }
    await Promise.all(writes);
    return adjustment;
  }

  private async requireSettings(): Promise<UserSettings> {
    const settings = await this.database.settings.get('settings');
    if (!settings) throw new RepositoryError('NOT_INITIALIZED', 'Leseflyt er ikke initialisert.');
    return settings;
  }

  private async requireBook(bookId: BookId): Promise<Book> {
    const book = await this.database.books.get(bookId);
    if (!book) throw new RepositoryError('NOT_FOUND', 'Boken finnes ikke.');
    return book;
  }

  private async requireTask(taskId: string): Promise<ReadingTask> {
    const task = await this.database.tasks.get(taskId);
    if (!task) throw new RepositoryError('NOT_FOUND', 'Leseoppgaven finnes ikke.');
    return task;
  }

  private async requireSession(sessionId: string): Promise<ReadingSession> {
    const session = await this.database.sessions.get(sessionId);
    if (!session) throw new RepositoryError('NOT_FOUND', 'Leseøkten finnes ikke.');
    return session;
  }

  private async getActiveSessionInTransaction(): Promise<ReadingSession | undefined> {
    return this.database.sessions
      .filter((session) => session.state === 'active' || session.state === 'paused')
      .first();
  }

  private async assertBookPositionEditable(bookId: BookId): Promise<void> {
    if ((await this.getActiveSessionInTransaction())?.bookId === bookId) {
      throw new RepositoryError(
        'ACTIVE_SESSION_EXISTS',
        'Avslutt den åpne økten i denne boken før du endrer totalen eller bokmerket.',
      );
    }
  }

  private async writeBookmarkCorrection(
    book: Book,
    position: number,
    events: BookmarkEvent[],
    now: Instant,
  ): Promise<BookmarkEvent> {
    assertIntegerInRange(position, 0, book.totalUnits, 'Bokmerket');
    const event = BookmarkEventSchema.parse({
      id: this.makeId('bookmark:manual'),
      bookId: book.id,
      position,
      source: 'manual',
      effectiveAt: this.nextEffectiveAt(events, now),
      createdAt: now,
    });
    await this.database.bookmarks.add(event);
    return event;
  }

  private async persistCompletedSession(
    session: ReadingSession,
    task: ReadingTask,
    book: Book,
    status: Extract<RhythmStatus, 'completed' | 'shortCompleted' | 'partial'>,
    now: Instant,
  ): Promise<void> {
    if (session.endPosition === undefined) {
      throw new RepositoryError('INVALID_INPUT', 'Den avsluttede økten mangler sluttposisjon.');
    }
    const endedAt = session.endedAt ?? now;
    const bookmark = BookmarkEventSchema.parse({
      id: `bookmark:session:${session.id}`,
      bookId: book.id,
      position: session.endPosition,
      source: 'session',
      sessionId: session.id,
      effectiveAt: endedAt,
      createdAt: session.createdAt,
    });
    const event = TaskEventSchema.parse({
      id: `task-event:completed:${session.id}`,
      taskId: task.id,
      date: session.activityDate,
      type: 'completed',
      status,
      sessionId: session.id,
      createdAt: now,
    });
    await Promise.all([
      this.database.sessions.put(ReadingSessionSchema.parse(session)),
      this.database.bookmarks.put(bookmark),
      this.database.taskEvents.put(event),
      this.database.tasks.put({ ...task, status, updatedAt: now }),
    ]);
    await this.reconcileBookTaskStatuses(book, now);
    await this.ensureContinuationTasks(book, session.activityDate, now);
  }

  private async reconcileBookTaskStatuses(book: Book, now: Instant): Promise<void> {
    const [bookmarkEvents, tasks, events] = await Promise.all([
      this.database.bookmarks.where('bookId').equals(book.id).toArray(),
      this.database.tasks.where('bookId').equals(book.id).toArray(),
      this.database.taskEvents.toArray(),
    ]);
    const position = currentBookmark(book, bookmarkEvents);
    const bookFinished = position >= book.totalUnits;
    const eventsByTask = new Map<string, TaskEvent[]>();
    for (const event of events) {
      if (!event.taskId) continue;
      const values = eventsByTask.get(event.taskId) ?? [];
      values.push(event);
      eventsByTask.set(event.taskId, values);
    }

    const reconciled = tasks.map((task) => {
      const taskEvents = (eventsByTask.get(task.id) ?? []).sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
      );
      const latestStatus = [...taskEvents]
        .reverse()
        .find((event) => event.status !== undefined)?.status;
      const hasCompleted = taskEvents.some((event) => event.status === 'completed');
      const hasShortCompleted = taskEvents.some((event) => event.status === 'shortCompleted');
      const derivedStatus: RhythmStatus | undefined = hasCompleted
        ? 'completed'
        : hasShortCompleted
          ? 'shortCompleted'
          : latestStatus;
      let status: RhythmStatus =
        derivedStatus ?? (task.status === 'unneeded' ? 'notStarted' : task.status);
      if (bookFinished && status !== 'completed' && status !== 'shortCompleted') {
        status = 'unneeded';
      }
      return status === task.status ? task : { ...task, status, updatedAt: now };
    });
    await this.database.tasks.bulkPut(reconciled);
  }

  private async ensureContinuationTasks(
    book: Book,
    asOfDate: LocalDate,
    now: Instant,
  ): Promise<void> {
    const [books, tasks, plan, bookmarkEvents] = await Promise.all([
      this.database.books.toArray(),
      this.database.tasks.toArray(),
      this.database.plan.get('primary-plan'),
      this.database.bookmarks.where('bookId').equals(book.id).toArray(),
    ]);
    if (!plan) throw new RepositoryError('NOT_INITIALIZED', 'Leseflyt er ikke initialisert.');
    const bookmark = currentBookmark(book, bookmarkEvents);
    const generated = generateContinuationTasks({
      book,
      books,
      tasks,
      plan,
      bookmark,
      asOfDate,
      now,
    });
    if (generated.length > 0) await this.database.tasks.bulkAdd(generated);
    await this.reconcileContinuationCapacity(book, [...tasks, ...generated], bookmark, now);
  }

  private async reconcileContinuationCapacity(
    book: Book,
    tasks: ReadingTask[],
    bookmark: number,
    now: Instant,
  ): Promise<void> {
    let remainingUnits = Math.max(0, book.totalUnits - bookmark);
    const pending = tasks
      .filter(
        (task) =>
          task.bookId === book.id &&
          task.kind === 'continuation' &&
          (task.status === 'notStarted' ||
            task.status === 'inProgress' ||
            task.status === 'moved' ||
            task.status === 'unneeded'),
      )
      .sort(
        (left, right) =>
          left.scheduledDate.localeCompare(right.scheduledDate) ||
          (left.timeSlot === right.timeSlot ? 0 : left.timeSlot === 'morning' ? -1 : 1) ||
          left.id.localeCompare(right.id),
      );
    const updates: ReadingTask[] = [];
    for (const task of pending) {
      const shouldBeNeeded = remainingUnits > 0;
      const status: RhythmStatus = shouldBeNeeded
        ? task.status === 'unneeded'
          ? 'notStarted'
          : task.status
        : 'unneeded';
      if (status !== task.status) updates.push({ ...task, status, updatedAt: now });
      if (shouldBeNeeded) remainingUnits = Math.max(0, remainingUnits - task.targetUnits);
    }
    if (updates.length > 0) await this.database.tasks.bulkPut(updates);
  }

  private nextEffectiveAt(events: BookmarkEvent[], requested: Instant): Instant {
    const latest = events.reduce(
      (maximum, event) => Math.max(maximum, Date.parse(event.effectiveAt)),
      Number.NEGATIVE_INFINITY,
    );
    const requestedTime = Date.parse(requested);
    return Number.isFinite(latest) && requestedTime <= latest
      ? new Date(latest + 1).toISOString()
      : requested;
  }

  private assertChronological(start: Instant, end: Instant): void {
    if (Date.parse(end) < Date.parse(start)) {
      throw new RepositoryError('INVALID_INPUT', 'Sluttidspunktet kan ikke være før start.');
    }
  }
}

export function createDexieRepository(options: RepositoryOptions = {}): DexieAppRepository {
  return new DexieAppRepository(options);
}

export const appRepository: AppRepository = createDexieRepository();
