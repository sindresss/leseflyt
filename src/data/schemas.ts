import { z } from 'zod';

import type {
  AppSnapshot,
  BackupPayload,
  Book,
  BookmarkEvent,
  PlanAdjustment,
  PlanDateChange,
  PlanInstance,
  PlanTemplate,
  PlanTemplatePrompt,
  PlanTemplateTask,
  PromptDateChange,
  ReadingSession,
  ReadingTask,
  ReflectionEntry,
  ReflectionPrompt,
  ScheduledDay,
  TaskEvent,
  UserSettings,
} from '../domain/types';

function isRealLocalDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function isKnownTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('nb-NO', { timeZone: value }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export const LocalDateSchema = z
  .string()
  .refine(isRealLocalDate, 'Dato må være en gyldig kalenderdato på formatet YYYY-MM-DD');

export const LocalTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Klokkeslett må være på formatet HH:mm');

export const InstantSchema = z
  .string()
  .datetime({ offset: true })
  .refine((value) => value.endsWith('Z'), 'Tidspunkt må være et UTC ISO-tidspunkt');

export const BookIdSchema = z.enum([
  'transitions',
  'wine-route',
  'good-enough-job',
  'rest-of-day',
  'meditations',
]);
export const BookUnitSchema = z.enum(['page', 'day']);
export const TimeSlotSchema = z.enum(['morning', 'evening']);
export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system']);
export const SessionModeSchema = z.enum(['normal', 'short', 'untimed', 'manual']);
export const SessionStateSchema = z.enum(['active', 'paused', 'completed']);
export const RhythmStatusSchema = z.enum([
  'notStarted',
  'inProgress',
  'completed',
  'shortCompleted',
  'partial',
  'skipped',
  'moved',
  'free',
  'unneeded',
]);

const nonNegativeInteger = z.number().int().nonnegative();
const positiveInteger = z.number().int().positive();

export const UserSettingsSchema: z.ZodType<UserSettings> = z
  .object({
    id: z.literal('settings'),
    name: z.string().max(100),
    locale: z.literal('nb-NO'),
    timeZone: z.string().min(1).max(100),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    planStartDate: LocalDateSchema,
    preferredEveningTime: LocalTimeSchema,
    preferredMorningTime: LocalTimeSchema,
    preferredDurationMinutes: z
      .number()
      .int()
      .min(1)
      .max(24 * 60),
    theme: ThemePreferenceSchema,
    showTimeEstimates: z.boolean(),
    onboardingCompleted: z.boolean(),
    onboardingStep: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict()
  .refine((settings) => isKnownTimeZone(settings.timeZone), {
    message: 'Tidssonen må være et kjent IANA-navn',
    path: ['timeZone'],
  });

export const BookSchema: z.ZodType<Book> = z
  .object({
    id: BookIdSchema,
    title: z.string().min(1).max(300),
    authors: z.array(z.string().min(1).max(200)).min(1),
    shortTitle: z.string().min(1).max(100),
    isbn: z.string().min(1).max(32).optional(),
    totalUnits: positiveInteger,
    defaultTotalUnits: positiveInteger,
    unit: BookUnitSchema,
    role: z.string().min(1).max(300),
    personalNotes: z.string().max(20_000),
    initialPosition: nonNegativeInteger,
    visualKey: z.enum(['linen', 'clay', 'forest', 'ink', 'sand']),
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict()
  .refine((book) => book.initialPosition <= book.totalUnits, {
    message: 'Startbokmerket kan ikke være etter bokslutt',
    path: ['initialPosition'],
  });

export const PlanInstanceSchema: z.ZodType<PlanInstance> = z
  .object({
    id: z.literal('primary-plan'),
    templateVersion: positiveInteger,
    originalStartDate: LocalDateSchema,
    currentStartDate: LocalDateSchema,
    flexDayOffsets: z.array(nonNegativeInteger),
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict();

export const PlanTemplateTaskSchema: z.ZodType<PlanTemplateTask> = z
  .object({
    key: z.string().min(1),
    bookId: BookIdSchema,
    phase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    week: positiveInteger,
    dayIndex: nonNegativeInteger,
    targetUnits: positiveInteger,
    plannedStart: nonNegativeInteger,
    plannedEnd: positiveInteger,
    timeSlot: TimeSlotSchema,
  })
  .strict()
  .refine((task) => task.plannedEnd >= task.plannedStart, {
    message: 'Planlagt slutt kan ikke være før start',
    path: ['plannedEnd'],
  });

export const PlanTemplatePromptSchema: z.ZodType<PlanTemplatePrompt> = z
  .object({
    key: z.string().min(1),
    groupId: z.string().min(1),
    bookIds: z.array(BookIdSchema).min(1),
    phase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    week: positiveInteger,
    dayIndex: nonNegativeInteger,
    text: z.string().min(1),
    label: z.string().min(1).optional(),
    kind: z.enum(['reflection', 'observation']),
  })
  .strict();

export const PlanTemplateSchema: z.ZodType<PlanTemplate> = z
  .object({
    version: positiveInteger,
    durationDays: positiveInteger,
    tasks: z.array(PlanTemplateTaskSchema),
    prompts: z.array(PlanTemplatePromptSchema),
    flexDayOffsets: z.array(nonNegativeInteger),
  })
  .strict();

export const ReadingTaskSchema: z.ZodType<ReadingTask> = z
  .object({
    id: z.string().min(1),
    templateKey: z.string().min(1),
    bookId: BookIdSchema,
    phase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    week: positiveInteger,
    dayIndex: nonNegativeInteger,
    originalDate: LocalDateSchema,
    scheduledDate: LocalDateSchema,
    targetUnits: positiveInteger,
    plannedStart: nonNegativeInteger,
    plannedEnd: positiveInteger,
    timeSlot: TimeSlotSchema,
    kind: z.enum(['standard', 'continuation']),
    status: RhythmStatusSchema,
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict()
  .refine((task) => task.plannedEnd >= task.plannedStart, {
    message: 'Planlagt slutt kan ikke være før start',
    path: ['plannedEnd'],
  });

export const ReadingSessionSchema: z.ZodType<ReadingSession> = z
  .object({
    id: z.string().min(1),
    taskId: z.string().min(1),
    bookId: BookIdSchema,
    mode: SessionModeSchema,
    state: SessionStateSchema,
    activityDate: LocalDateSchema,
    startedAt: InstantSchema,
    endedAt: InstantSchema.optional(),
    pausedAt: InstantSchema.optional(),
    accumulatedPauseSeconds: nonNegativeInteger,
    activeSeconds: nonNegativeInteger.optional(),
    startPosition: nonNegativeInteger,
    endPosition: nonNegativeInteger.optional(),
    note: z.string().max(2_000).optional(),
    timerHidden: z.boolean(),
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict()
  .superRefine((session, context) => {
    if (session.state === 'paused' && !session.pausedAt) {
      context.addIssue({
        code: 'custom',
        message: 'En pauset økt må ha pausedAt',
        path: ['pausedAt'],
      });
    }
    if (session.state !== 'paused' && session.pausedAt) {
      context.addIssue({
        code: 'custom',
        message: 'Bare en pauset økt kan ha pausedAt',
        path: ['pausedAt'],
      });
    }
    if (
      session.state === 'completed' &&
      (!session.endedAt || session.activeSeconds === undefined || session.endPosition === undefined)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'En fullført økt må ha sluttid, aktiv tid og sluttposisjon',
      });
    }
    if (
      session.state !== 'completed' &&
      (session.endedAt !== undefined ||
        session.activeSeconds !== undefined ||
        session.endPosition !== undefined)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'En aktiv eller pauset økt kan ikke ha sluttdata',
      });
    }
    if (session.mode === 'manual' && session.state !== 'completed') {
      context.addIssue({
        code: 'custom',
        message: 'En manuelt registrert økt må være fullført',
        path: ['state'],
      });
    }
    if (session.endPosition !== undefined && session.endPosition < session.startPosition) {
      context.addIssue({
        code: 'custom',
        message: 'Sluttposisjonen kan ikke være før startposisjonen',
        path: ['endPosition'],
      });
    }
  });

export const BookmarkEventSchema: z.ZodType<BookmarkEvent> = z
  .object({
    id: z.string().min(1),
    bookId: BookIdSchema,
    position: nonNegativeInteger,
    source: z.enum(['initial', 'session', 'manual', 'import']),
    sessionId: z.string().min(1).optional(),
    effectiveAt: InstantSchema,
    createdAt: InstantSchema,
  })
  .strict()
  .superRefine((event, context) => {
    if (event.source === 'session' && !event.sessionId) {
      context.addIssue({
        code: 'custom',
        message: 'Et øktbokmerke må peke på en økt',
        path: ['sessionId'],
      });
    }
    if (event.source !== 'session' && event.sessionId) {
      context.addIssue({
        code: 'custom',
        message: 'Bare øktbokmerker kan peke på en økt',
        path: ['sessionId'],
      });
    }
  });

export const TaskEventSchema: z.ZodType<TaskEvent> = z
  .object({
    id: z.string().min(1),
    taskId: z.string().min(1).optional(),
    date: LocalDateSchema,
    type: z.enum(['started', 'paused', 'resumed', 'completed', 'skipped', 'moved', 'flexFree']),
    status: RhythmStatusSchema.optional(),
    sessionId: z.string().min(1).optional(),
    detail: z.string().max(2_000).optional(),
    createdAt: InstantSchema,
  })
  .strict()
  .superRefine((event, context) => {
    const sessionEvent =
      event.type === 'started' ||
      event.type === 'paused' ||
      event.type === 'resumed' ||
      event.type === 'completed';
    if (sessionEvent && !event.sessionId) {
      context.addIssue({
        code: 'custom',
        message: 'En økthendelse må peke på en økt',
        path: ['sessionId'],
      });
    }
    if (!sessionEvent && event.sessionId) {
      context.addIssue({
        code: 'custom',
        message: 'Bare økthendelser kan peke på en økt',
        path: ['sessionId'],
      });
    }
    if (
      (event.type === 'started' || event.type === 'paused' || event.type === 'resumed') &&
      event.status !== 'inProgress'
    ) {
      context.addIssue({ code: 'custom', message: 'Økthendelsen må ha status inProgress' });
    }
    if (
      event.type === 'completed' &&
      event.status !== 'completed' &&
      event.status !== 'shortCompleted' &&
      event.status !== 'partial'
    ) {
      context.addIssue({ code: 'custom', message: 'Avslutningshendelsen har ugyldig status' });
    }
    if (event.type === 'skipped' && event.status !== 'skipped') {
      context.addIssue({ code: 'custom', message: 'Hopphendelsen må ha status skipped' });
    }
    if (event.type === 'moved' && event.status === undefined) {
      context.addIssue({ code: 'custom', message: 'Flyttehendelsen må ha en status' });
    }
    if (event.type === 'flexFree' && event.status !== 'free') {
      context.addIssue({ code: 'custom', message: 'Fridagshendelsen må ha status free' });
    }
    if (event.type === 'flexFree' && event.taskId) {
      context.addIssue({ code: 'custom', message: 'En fridag kan ikke peke på en oppgave' });
    }
    if (event.type !== 'flexFree' && !event.taskId) {
      context.addIssue({
        code: 'custom',
        message: 'Oppgavehendelsen mangler oppgave',
        path: ['taskId'],
      });
    }
  });

export const ReflectionPromptSchema: z.ZodType<ReflectionPrompt> = z
  .object({
    id: z.string().min(1),
    templateKey: z.string().min(1),
    groupId: z.string().min(1),
    bookIds: z.array(BookIdSchema).min(1),
    phase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    week: positiveInteger,
    originalDate: LocalDateSchema,
    scheduledDate: LocalDateSchema,
    text: z.string().min(1),
    label: z.string().min(1).optional(),
    kind: z.enum(['reflection', 'observation']),
  })
  .strict();

export const ReflectionEntrySchema: z.ZodType<ReflectionEntry> = z
  .object({
    id: z.string().min(1),
    promptId: z.string().min(1),
    value: z.string().max(20_000),
    writtenDate: LocalDateSchema,
    hiddenFromToday: z.boolean(),
    createdAt: InstantSchema,
    updatedAt: InstantSchema,
  })
  .strict();

export const PlanDateChangeSchema: z.ZodType<PlanDateChange> = z
  .object({
    taskId: z.string().min(1),
    fromDate: LocalDateSchema,
    toDate: LocalDateSchema,
  })
  .strict();

export const PromptDateChangeSchema: z.ZodType<PromptDateChange> = z
  .object({
    promptId: z.string().min(1),
    fromDate: LocalDateSchema,
    toDate: LocalDateSchema,
  })
  .strict();

export const PlanAdjustmentSchema: z.ZodType<PlanAdjustment> = z
  .object({
    id: z.string().min(1),
    type: z.enum(['single', 'reflow', 'undo']),
    createdAt: InstantSchema,
    anchorDate: LocalDateSchema,
    newStartDate: LocalDateSchema,
    taskChanges: z.array(PlanDateChangeSchema),
    promptChanges: z.array(PromptDateChangeSchema),
    inverseOf: z.string().min(1).optional(),
    planStartDateBefore: LocalDateSchema.optional(),
    planStartDateAfter: LocalDateSchema.optional(),
  })
  .strict()
  .refine((adjustment) => adjustment.taskChanges.length + adjustment.promptChanges.length > 0, {
    message: 'En planjustering må inneholde minst én endring',
  })
  .refine(
    (adjustment) =>
      (adjustment.planStartDateBefore === undefined) ===
      (adjustment.planStartDateAfter === undefined),
    {
      message: 'En planstartendring må ha både før- og etterdato',
    },
  );

export const ScheduledDaySchema: z.ZodType<ScheduledDay> = z
  .object({
    date: LocalDateSchema,
    originalDate: LocalDateSchema.optional(),
    phase: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    week: positiveInteger.optional(),
    isFlexDay: z.boolean(),
    tasks: z.array(ReadingTaskSchema),
    prompts: z.array(ReflectionPromptSchema),
  })
  .strict();

export const AppSnapshotSchema: z.ZodType<AppSnapshot> = z
  .object({
    settings: UserSettingsSchema,
    books: z.array(BookSchema),
    plan: PlanInstanceSchema,
    tasks: z.array(ReadingTaskSchema),
    sessions: z.array(ReadingSessionSchema),
    bookmarks: z.array(BookmarkEventSchema),
    taskEvents: z.array(TaskEventSchema),
    reflectionPrompts: z.array(ReflectionPromptSchema),
    reflectionEntries: z.array(ReflectionEntrySchema),
    planAdjustments: z.array(PlanAdjustmentSchema),
  })
  .strict();

export const BackupPayloadSchema: z.ZodType<BackupPayload> = z
  .object({
    schemaVersion: z.literal(1),
    appVersion: z.string().min(1).max(100),
    exportedAt: InstantSchema,
    settings: UserSettingsSchema,
    books: z.array(BookSchema),
    plan: PlanInstanceSchema,
    tasks: z.array(ReadingTaskSchema),
    sessions: z.array(ReadingSessionSchema),
    bookmarks: z.array(BookmarkEventSchema),
    taskEvents: z.array(TaskEventSchema),
    reflectionPrompts: z.array(ReflectionPromptSchema),
    reflectionEntries: z.array(ReflectionEntrySchema),
    planAdjustments: z.array(PlanAdjustmentSchema),
  })
  .strict();
