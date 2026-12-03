import { ZodError } from 'zod';

import { addDays, localDateTimeToInstant } from '../domain/dates';
import { generatePlan } from '../domain/plan';
import {
  CANONICAL_PLAN_TEMPLATE,
  CANONICAL_REFLECTION_FIELD_COUNT,
  CANONICAL_TASK_COUNT,
} from '../domain/template';
import type {
  AppSnapshot,
  BackupPayload,
  Book,
  BookId,
  Instant,
  ReadingSession,
} from '../domain/types';
import { BackupPayloadSchema } from './schemas';

export const BACKUP_SCHEMA_VERSION = 1 as const;

export class BackupValidationError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = 'BackupValidationError';
    this.issues = issues;
  }
}

export interface BackupSummary {
  books: number;
  tasks: number;
  sessions: number;
  reflections: number;
  exportedAt: Instant;
  appVersion: string;
}

function assertUniqueIds<T extends { id: string }>(label: string, values: T[]): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value.id)) {
      throw new BackupValidationError(`Sikkerhetskopien har duplikat i ${label}`, [value.id]);
    }
    seen.add(value.id);
  }
}

function assertUniqueField<T>(label: string, values: T[], field: (value: T) => string): void {
  const seen = new Set<string>();
  for (const value of values) {
    const key = field(value);
    if (seen.has(key)) {
      throw new BackupValidationError(`Sikkerhetskopien har duplikat i ${label}`, [key]);
    }
    seen.add(key);
  }
}

function assertTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('nb-NO', { timeZone }).format(new Date());
  } catch {
    throw new BackupValidationError('Sikkerhetskopien inneholder en ukjent tidssone', [timeZone]);
  }
}

function assertInstantOrder(start: Instant, end: Instant | undefined, message: string): void {
  if (end && new Date(end).getTime() < new Date(start).getTime()) {
    throw new BackupValidationError(message);
  }
}

function sameStrings(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function assertCanonicalPlan(payload: BackupPayload): void {
  const generated = generatePlan(payload.plan.originalStartDate, payload.plan.createdAt);
  if (
    payload.plan.templateVersion !== CANONICAL_PLAN_TEMPLATE.version ||
    !sameStrings(payload.plan.flexDayOffsets.map(String), generated.plan.flexDayOffsets.map(String))
  ) {
    throw new BackupValidationError('Sikkerhetskopien bruker en ukjent planmalversjon');
  }

  const standardTasks = payload.tasks.filter((task) => task.kind === 'standard');
  if (standardTasks.length !== CANONICAL_TASK_COUNT) {
    throw new BackupValidationError('Sikkerhetskopien inneholder ikke den komplette leseplanen');
  }
  const tasksByKey = new Map(standardTasks.map((task) => [task.templateKey, task]));
  for (const canonical of generated.tasks) {
    const task = tasksByKey.get(canonical.templateKey);
    if (
      !task ||
      task.id !== canonical.id ||
      task.bookId !== canonical.bookId ||
      task.phase !== canonical.phase ||
      task.week !== canonical.week ||
      task.dayIndex !== canonical.dayIndex ||
      task.originalDate !== canonical.originalDate ||
      task.targetUnits !== canonical.targetUnits ||
      task.plannedStart !== canonical.plannedStart ||
      task.plannedEnd !== canonical.plannedEnd ||
      task.timeSlot !== canonical.timeSlot
    ) {
      throw new BackupValidationError('Sikkerhetskopien har en endret kanonisk oppgave', [
        canonical.templateKey,
      ]);
    }
  }

  if (payload.reflectionPrompts.length !== CANONICAL_REFLECTION_FIELD_COUNT) {
    throw new BackupValidationError('Sikkerhetskopien inneholder ikke alle refleksjonsfeltene');
  }
  const promptsByKey = new Map(
    payload.reflectionPrompts.map((prompt) => [prompt.templateKey, prompt]),
  );
  for (const canonical of generated.reflectionPrompts) {
    const prompt = promptsByKey.get(canonical.templateKey);
    if (
      !prompt ||
      prompt.id !== canonical.id ||
      prompt.groupId !== canonical.groupId ||
      !sameStrings(prompt.bookIds, canonical.bookIds) ||
      prompt.phase !== canonical.phase ||
      prompt.week !== canonical.week ||
      prompt.originalDate !== canonical.originalDate ||
      prompt.text !== canonical.text ||
      prompt.label !== canonical.label ||
      prompt.kind !== canonical.kind
    ) {
      throw new BackupValidationError('Sikkerhetskopien har et endret refleksjonsfelt', [
        canonical.templateKey,
      ]);
    }
  }
}

function assertAdjustmentHistory(payload: BackupPayload): void {
  // Replay backwards to recover each task's first scheduled date. A continuation
  // can have been created after a change of plan start.
  const taskDates = new Map(payload.tasks.map((task) => [task.id, task.scheduledDate]));
  const promptDates = new Map(
    payload.reflectionPrompts.map((prompt) => [prompt.id, prompt.scheduledDate]),
  );
  let planStartDate = payload.plan.currentStartDate;
  const adjustments = [...payload.planAdjustments].sort(
    (left, right) =>
      right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
  );

  for (const adjustment of adjustments) {
    for (const change of adjustment.taskChanges) {
      if (change.fromDate === change.toDate || taskDates.get(change.taskId) !== change.toDate) {
        throw new BackupValidationError('Planjusteringshistorikken har et ugyldig oppgaveforløp', [
          adjustment.id,
          change.taskId,
        ]);
      }
      taskDates.set(change.taskId, change.fromDate);
    }
    for (const change of adjustment.promptChanges) {
      if (change.fromDate === change.toDate || promptDates.get(change.promptId) !== change.toDate) {
        throw new BackupValidationError('Planjusteringshistorikken har et ugyldig promptforløp', [
          adjustment.id,
          change.promptId,
        ]);
      }
      promptDates.set(change.promptId, change.fromDate);
    }
    if (adjustment.planStartDateBefore !== undefined) {
      if (adjustment.planStartDateAfter !== planStartDate) {
        throw new BackupValidationError('Planjusteringshistorikken har ugyldig planstart', [
          adjustment.id,
        ]);
      }
      planStartDate = adjustment.planStartDateBefore;
    }
  }

  if (
    payload.tasks.some((task) => {
      const initialDate = taskDates.get(task.id);
      // Standard tasks and legacy continuations were created on their original date.
      if (initialDate === task.originalDate) return false;
      if (task.kind !== 'continuation') return true;
      const creationStart =
        adjustments.find(
          (adjustment) => adjustment.planStartDateAfter && adjustment.createdAt <= task.createdAt,
        )?.planStartDateAfter ?? payload.plan.originalStartDate;
      return initialDate !== addDays(creationStart, task.dayIndex);
    }) ||
    payload.reflectionPrompts.some(
      (prompt) => promptDates.get(prompt.id) !== prompt.originalDate,
    ) ||
    planStartDate !== payload.plan.originalStartDate
  ) {
    throw new BackupValidationError('Gjeldende plan samsvarer ikke med justeringshistorikken');
  }
}

/** Full structural and referential validation. Returns a detached, parsed value. */
export function validateBackupPayload(input: unknown): BackupPayload {
  if (
    typeof input === 'object' &&
    input !== null &&
    'schemaVersion' in input &&
    (input as { schemaVersion?: unknown }).schemaVersion !== BACKUP_SCHEMA_VERSION
  ) {
    throw new BackupValidationError(
      'Sikkerhetskopien bruker en skjemaversjon denne appen ikke støtter',
    );
  }
  let payload: BackupPayload;
  try {
    payload = BackupPayloadSchema.parse(input);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new BackupValidationError(
        'Sikkerhetskopien har ugyldig format',
        error.issues.map((issue) => `${issue.path.join('.') || 'rot'}: ${issue.message}`),
      );
    }
    throw error;
  }

  assertTimeZone(payload.settings.timeZone);

  const collections: Array<[string, Array<{ id: string }>]> = [
    ['bøker', payload.books],
    ['oppgaver', payload.tasks],
    ['økter', payload.sessions],
    ['bokmerker', payload.bookmarks],
    ['oppgavehendelser', payload.taskEvents],
    ['refleksjonsprompter', payload.reflectionPrompts],
    ['refleksjoner', payload.reflectionEntries],
    ['planjusteringer', payload.planAdjustments],
  ];
  for (const [label, values] of collections) assertUniqueIds(label, values);
  assertUniqueField('oppgavemalnøkler', payload.tasks, (task) => task.templateKey);
  assertUniqueField(
    'refleksjonsmalnøkler',
    payload.reflectionPrompts,
    (prompt) => prompt.templateKey,
  );
  assertUniqueField('refleksjonssvar', payload.reflectionEntries, (entry) => entry.promptId);
  assertUniqueField(
    'angrejusteringer',
    payload.planAdjustments.filter(
      (adjustment): adjustment is typeof adjustment & { inverseOf: string } =>
        adjustment.inverseOf !== undefined,
    ),
    (adjustment) => adjustment.inverseOf,
  );

  const books = new Map(payload.books.map((book) => [book.id, book]));
  const tasks = new Map(payload.tasks.map((task) => [task.id, task]));
  const sessions = new Map(payload.sessions.map((session) => [session.id, session]));
  const prompts = new Map(payload.reflectionPrompts.map((prompt) => [prompt.id, prompt]));
  const bookmarksBySession = new Map<string, typeof payload.bookmarks>();
  for (const bookmark of payload.bookmarks) {
    if (!bookmark.sessionId) continue;
    const values = bookmarksBySession.get(bookmark.sessionId) ?? [];
    values.push(bookmark);
    bookmarksBySession.set(bookmark.sessionId, values);
  }
  const eventsBySession = new Map<string, typeof payload.taskEvents>();
  for (const event of payload.taskEvents) {
    if (!event.sessionId) continue;
    const values = eventsBySession.get(event.sessionId) ?? [];
    values.push(event);
    eventsBySession.set(event.sessionId, values);
  }

  const expectedBookIds: BookId[] = [
    'transitions',
    'wine-route',
    'good-enough-job',
    'rest-of-day',
    'meditations',
  ];
  for (const bookId of expectedBookIds) {
    if (!books.has(bookId)) {
      throw new BackupValidationError('Sikkerhetskopien mangler en bok', [bookId]);
    }
  }

  assertCanonicalPlan(payload);
  if (payload.plan.currentStartDate !== payload.settings.planStartDate) {
    throw new BackupValidationError('Planstarten er ikke konsistent med innstillingene');
  }

  for (const task of payload.tasks) {
    const book = books.get(task.bookId);
    if (!book) {
      throw new BackupValidationError('En oppgave peker på en bok som ikke finnes', [task.id]);
    }
    if (task.kind === 'continuation') {
      const match = /^continuation:([^:]+):(\d+)$/.exec(task.templateKey);
      const lastStandard = payload.tasks
        .filter((candidate) => candidate.bookId === task.bookId && candidate.kind === 'standard')
        .sort((left, right) => left.dayIndex - right.dayIndex)
        .at(-1);
      if (
        !match ||
        match[1] !== task.bookId ||
        Number(match[2]) < 1 ||
        task.id !== `task:${task.templateKey}` ||
        task.plannedEnd - task.plannedStart + 1 !== task.targetUnits ||
        task.originalDate !== addDays(payload.plan.originalStartDate, task.dayIndex) ||
        task.week !== Math.floor(task.dayIndex / 7) + 1 ||
        !lastStandard ||
        task.phase !== lastStandard.phase ||
        task.timeSlot !== lastStandard.timeSlot
      ) {
        throw new BackupValidationError('En fortsettelsesoppgave har ugyldig identitet eller mål', [
          task.id,
        ]);
      }
    }
    const events = payload.taskEvents.filter((event) => event.taskId === task.id);
    const hasStatusEvent = (status: typeof task.status) =>
      events.some((event) => event.status === status);
    if (
      task.status === 'free' ||
      ((task.status === 'completed' ||
        task.status === 'shortCompleted' ||
        task.status === 'partial' ||
        task.status === 'inProgress' ||
        task.status === 'skipped' ||
        task.status === 'moved') &&
        !hasStatusEvent(task.status))
    ) {
      throw new BackupValidationError('En oppgavestatus mangler tilhørende historikk', [task.id]);
    }
  }
  for (const book of payload.books) {
    const initial = payload.bookmarks.filter(
      (bookmark) => bookmark.bookId === book.id && bookmark.source === 'initial',
    );
    if (
      initial.length !== 1 ||
      initial[0]?.id !== `bookmark:initial:${book.id}` ||
      initial[0].position !== book.initialPosition
    ) {
      throw new BackupValidationError('En bok mangler sitt entydige startbokmerke', [book.id]);
    }
  }

  let activeSessionCount = 0;
  for (const session of payload.sessions) {
    const task = tasks.get(session.taskId);
    const book = books.get(session.bookId);
    if (!task || !book || task.bookId !== session.bookId) {
      throw new BackupValidationError('En økt har en brutt oppgave- eller bokreferanse', [
        session.id,
      ]);
    }
    if (session.startPosition > book.totalUnits || (session.endPosition ?? 0) > book.totalUnits) {
      throw new BackupValidationError('En økt har en posisjon etter bokslutt', [session.id]);
    }
    assertInstantOrder(session.startedAt, session.endedAt, 'En økt slutter før den starter');
    assertInstantOrder(session.startedAt, session.pausedAt, 'En økt er pauset før den starter');
    const sessionBookmarks = bookmarksBySession.get(session.id) ?? [];
    const sessionEvents = eventsBySession.get(session.id) ?? [];
    if (sessionEvents.some((event) => event.date !== session.activityDate)) {
      throw new BackupValidationError('En økthendelse har en annen aktivitetsdato enn økten', [
        session.id,
      ]);
    }
    const completionEvents = sessionEvents.filter((event) => event.type === 'completed');
    if (session.state === 'completed') {
      const bookmark = sessionBookmarks[0];
      const completion = completionEvents[0];
      if (
        sessionBookmarks.length !== 1 ||
        !bookmark ||
        bookmark.id !== `bookmark:session:${session.id}` ||
        bookmark.effectiveAt !== session.endedAt ||
        bookmark.createdAt !== session.createdAt ||
        completionEvents.length !== 1 ||
        !completion ||
        completion.id !== `task-event:completed:${session.id}` ||
        (completion.status !== 'completed' &&
          completion.status !== 'shortCompleted' &&
          completion.status !== 'partial')
      ) {
        throw new BackupValidationError('En fullført økt mangler entydig bokmerke eller status', [
          session.id,
        ]);
      }
    } else {
      activeSessionCount += 1;
      if (
        sessionBookmarks.length > 0 ||
        completionEvents.length > 0 ||
        !sessionEvents.some((event) => event.type === 'started')
      ) {
        throw new BackupValidationError('En aktiv økt har ugyldige sluttdata eller historikk', [
          session.id,
        ]);
      }
    }
  }
  if (activeSessionCount > 1) {
    throw new BackupValidationError('Sikkerhetskopien inneholder mer enn én aktiv økt');
  }

  for (const bookmark of payload.bookmarks) {
    const book = books.get(bookmark.bookId);
    if (!book || bookmark.position > book.totalUnits) {
      throw new BackupValidationError('Et bokmerke har en ugyldig bok eller posisjon', [
        bookmark.id,
      ]);
    }
    if (bookmark.sessionId) {
      const session = sessions.get(bookmark.sessionId);
      if (
        !session ||
        session.bookId !== bookmark.bookId ||
        session.endPosition !== bookmark.position
      ) {
        throw new BackupValidationError('Et bokmerke har en brutt øktreferanse', [bookmark.id]);
      }
    }
  }

  for (const event of payload.taskEvents) {
    if (event.taskId && !tasks.has(event.taskId)) {
      throw new BackupValidationError('En oppgavehendelse peker på en oppgave som ikke finnes', [
        event.id,
      ]);
    }
    if (event.sessionId) {
      const session = sessions.get(event.sessionId);
      if (!session || event.taskId !== session.taskId) {
        throw new BackupValidationError('En oppgavehendelse peker på en økt som ikke finnes', [
          event.id,
        ]);
      }
    }
  }

  for (const prompt of payload.reflectionPrompts) {
    if (prompt.bookIds.some((bookId) => !books.has(bookId))) {
      throw new BackupValidationError('En refleksjonsprompt peker på en bok som ikke finnes', [
        prompt.id,
      ]);
    }
  }
  for (const entry of payload.reflectionEntries) {
    if (!prompts.has(entry.promptId)) {
      throw new BackupValidationError('En refleksjon peker på en prompt som ikke finnes', [
        entry.id,
      ]);
    }
  }

  for (const adjustment of payload.planAdjustments) {
    assertUniqueField(
      'oppgaveendringer i planjustering',
      adjustment.taskChanges,
      (change) => change.taskId,
    );
    assertUniqueField(
      'promptendringer i planjustering',
      adjustment.promptChanges,
      (change) => change.promptId,
    );
    for (const change of adjustment.taskChanges) {
      if (!tasks.has(change.taskId)) {
        throw new BackupValidationError('En planjustering peker på en oppgave som ikke finnes', [
          adjustment.id,
          change.taskId,
        ]);
      }
    }
    for (const change of adjustment.promptChanges) {
      if (!prompts.has(change.promptId)) {
        throw new BackupValidationError('En planjustering peker på en prompt som ikke finnes', [
          adjustment.id,
          change.promptId,
        ]);
      }
    }
    if ((adjustment.type === 'undo') !== (adjustment.inverseOf !== undefined)) {
      throw new BackupValidationError(
        'En angrejustering har ugyldig type eller originalreferanse',
        [adjustment.id],
      );
    }
    if (adjustment.inverseOf) {
      const original = payload.planAdjustments.find(
        (candidate) => candidate.id === adjustment.inverseOf,
      );
      if (
        adjustment.inverseOf === adjustment.id ||
        !original ||
        original.type === 'undo' ||
        Date.parse(original.createdAt) > Date.parse(adjustment.createdAt)
      ) {
        throw new BackupValidationError('En angrejustering peker på en justering som ikke finnes', [
          adjustment.id,
        ]);
      }
    }
  }

  assertAdjustmentHistory(payload);

  return payload;
}

export function parseBackupJson(json: string): {
  payload: BackupPayload;
  summary: BackupSummary;
} {
  let input: unknown;
  try {
    input = JSON.parse(json) as unknown;
  } catch {
    throw new BackupValidationError('Filen inneholder ikke gyldig JSON');
  }
  const payload = validateBackupPayload(input);
  return {
    payload,
    summary: {
      books: payload.books.length,
      tasks: payload.tasks.length,
      sessions: payload.sessions.length,
      reflections: payload.reflectionEntries.filter((entry) => entry.value.trim().length > 0)
        .length,
      exportedAt: payload.exportedAt,
      appVersion: payload.appVersion,
    },
  };
}

export function createBackupPayload(
  snapshot: AppSnapshot,
  appVersion = '1.0.0',
  now: Instant = new Date().toISOString(),
): BackupPayload {
  return validateBackupPayload({
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt: now,
    ...snapshot,
  });
}

export function exportBackupJson(
  snapshot: AppSnapshot,
  appVersion = '1.0.0',
  now: Instant = new Date().toISOString(),
): string {
  return `${JSON.stringify(createBackupPayload(snapshot, appVersion, now), null, 2)}\n`;
}

function csvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function sessionUnits(session: ReadingSession): number {
  return session.endPosition === undefined ? 0 : session.endPosition - session.startPosition;
}

const sessionModeLabels: Record<ReadingSession['mode'], string> = {
  normal: 'Normal',
  short: '8 minutter',
  untimed: 'Uten timer',
  manual: 'Manuell',
};

export function exportSessionsCsv(snapshot: AppSnapshot): string {
  const books = new Map(snapshot.books.map((book) => [book.id, book]));
  const header = [
    'Dato',
    'Bok',
    'Startposisjon',
    'Sluttposisjon',
    'Enheter',
    'Aktive minutter',
    'Modus',
    'Notat',
  ];
  const rows = [...snapshot.sessions]
    .sort((left, right) => left.startedAt.localeCompare(right.startedAt))
    .map((session) => {
      const book = books.get(session.bookId);
      return [
        session.activityDate,
        book?.shortTitle ?? session.bookId,
        session.startPosition,
        session.endPosition ?? '',
        sessionUnits(session),
        session.activeSeconds === undefined ? '' : Math.round(session.activeSeconds / 60),
        sessionModeLabels[session.mode],
        session.note ?? '',
      ];
    });
  return [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

function escapeMarkdownInline(value: string): string {
  return value.replaceAll('\\', '\\\\').replace(/([*_`[\]])/g, '\\$1');
}

export function exportReflectionsMarkdown(snapshot: AppSnapshot): string {
  const prompts = new Map(snapshot.reflectionPrompts.map((prompt) => [prompt.id, prompt]));
  const entries = [...snapshot.reflectionEntries]
    .filter((entry) => entry.value.trim().length > 0)
    .sort(
      (left, right) =>
        left.writtenDate.localeCompare(right.writtenDate) ||
        left.createdAt.localeCompare(right.createdAt),
    );

  const sections = entries.map((entry) => {
    const prompt = prompts.get(entry.promptId);
    const title = prompt?.label || prompt?.text || 'Refleksjon';
    const promptLine = prompt?.label
      ? `\n**Spørsmål:** ${escapeMarkdownInline(prompt.text)}\n`
      : '';
    return `## ${entry.writtenDate} – ${escapeMarkdownInline(title)}\n${promptLine}\n${entry.value.trim()}`;
  });
  return `# Refleksjoner\n\n${sections.length ? sections.join('\n\n---\n\n') : '_Ingen skrevne refleksjoner._'}\n`;
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const folded: string[] = [];
  let current = '';
  let byteLimit = 75;
  for (const character of line) {
    if (encoder.encode(current + character).length > byteLimit) {
      folded.push(current);
      current = ` ${character}`;
      byteLimit = 75;
    } else {
      current += character;
    }
  }
  folded.push(current);
  return folded.join('\r\n');
}

function compactUtcInstant(instant: Instant): string {
  return new Date(instant)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function compactLocalDateTime(date: string, time: string): string {
  return `${date.replaceAll('-', '')}T${time.replace(':', '')}00`;
}

function offsetMinutesAt(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const representedAsUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second),
  );
  return Math.round((representedAsUtc - instant) / 60_000);
}

function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);
  return `${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}${String(absolute % 60).padStart(2, '0')}`;
}

function localTransitionTime(instant: number, offsetBefore: number): string {
  const local = new Date(instant + offsetBefore * 60_000);
  return `${String(local.getUTCFullYear()).padStart(4, '0')}${String(local.getUTCMonth() + 1).padStart(2, '0')}${String(local.getUTCDate()).padStart(2, '0')}T${String(local.getUTCHours()).padStart(2, '0')}${String(local.getUTCMinutes()).padStart(2, '0')}00`;
}

function timeZoneComponent(timeZone: string, minimumYear: number, maximumYear: number): string[] {
  const from = Date.UTC(minimumYear - 1, 0, 1);
  const to = Date.UTC(maximumYear + 2, 0, 1);
  const step = 24 * 60 * 60 * 1_000;
  const transitions: Array<{ instant: number; before: number; after: number }> = [];
  let previousInstant = from;
  let previousOffset = offsetMinutesAt(previousInstant, timeZone);

  for (let cursor = from + step; cursor <= to; cursor += step) {
    const offset = offsetMinutesAt(cursor, timeZone);
    if (offset !== previousOffset) {
      let low = previousInstant;
      let high = cursor;
      while (high - low > 60_000) {
        let middle = Math.floor((low + (high - low) / 2) / 60_000) * 60_000;
        if (middle <= low) middle = low + 60_000;
        if (middle >= high) middle = high - 60_000;
        if (offsetMinutesAt(middle, timeZone) === previousOffset) low = middle;
        else high = middle;
      }
      const instant = Math.ceil(high / 60_000) * 60_000;
      transitions.push({ instant, before: previousOffset, after: offset });
      previousOffset = offset;
    }
    previousInstant = cursor;
  }

  const lines = [
    'BEGIN:VTIMEZONE',
    `TZID:${escapeIcsText(timeZone)}`,
    `X-LIC-LOCATION:${escapeIcsText(timeZone)}`,
  ];
  if (transitions.length === 0) {
    const offset = offsetMinutesAt(from, timeZone);
    lines.push(
      'BEGIN:STANDARD',
      `DTSTART:${minimumYear}0101T000000`,
      `TZOFFSETFROM:${formatUtcOffset(offset)}`,
      `TZOFFSETTO:${formatUtcOffset(offset)}`,
      'END:STANDARD',
    );
  } else {
    for (const transition of transitions) {
      lines.push(
        transition.after > transition.before ? 'BEGIN:DAYLIGHT' : 'BEGIN:STANDARD',
        `DTSTART:${localTransitionTime(transition.instant, transition.before)}`,
        `TZOFFSETFROM:${formatUtcOffset(transition.before)}`,
        `TZOFFSETTO:${formatUtcOffset(transition.after)}`,
        transition.after > transition.before ? 'END:DAYLIGHT' : 'END:STANDARD',
      );
    }
  }
  lines.push('END:VTIMEZONE');
  return lines;
}

function normalizedLocalDateTime(
  date: string,
  time: string,
  timeZone: string,
): { date: string; time: string } {
  const instant = localDateTimeToInstant(date, time, timeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function taskDescription(book: Book, targetUnits: number): string {
  const noun = book.unit === 'day' ? 'dag' : targetUnits === 1 ? 'side' : 'sider';
  return `Mål: ${targetUnits} ${noun}`;
}

/** Exports the current scheduled plan. Private notes and reflections are never included. */
export function exportPlanIcs(
  snapshot: AppSnapshot,
  now: Instant = new Date().toISOString(),
): string {
  const { settings } = snapshot;
  const books = new Map(snapshot.books.map((book) => [book.id, book]));
  const exportedTasks = snapshot.tasks.filter((task) => task.status !== 'unneeded');
  const years = exportedTasks.map((task) => Number(task.scheduledDate.slice(0, 4)));
  const minimumYear =
    years.length > 0 ? Math.min(...years) : Number(settings.planStartDate.slice(0, 4));
  const maximumYear = years.length > 0 ? Math.max(...years) : minimumYear;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LESERFLYT//Leserplan//NB',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:LESERFLYT',
    `X-WR-TIMEZONE:${escapeIcsText(settings.timeZone)}`,
    ...timeZoneComponent(settings.timeZone, minimumYear, maximumYear),
  ];

  const sortedTasks = exportedTasks.sort(
    (left, right) =>
      left.scheduledDate.localeCompare(right.scheduledDate) ||
      left.timeSlot.localeCompare(right.timeSlot) ||
      left.id.localeCompare(right.id),
  );
  for (const task of sortedTasks) {
    const book = books.get(task.bookId);
    if (!book) continue;
    const time =
      task.timeSlot === 'morning' ? settings.preferredMorningTime : settings.preferredEveningTime;
    // Non-existent wall times during the spring DST jump are normalized by TZDate.
    const localStart = normalizedLocalDateTime(task.scheduledDate, time, settings.timeZone);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeIcsText(task.id)}@leseflyt.local`,
      `DTSTAMP:${compactUtcInstant(now)}`,
      `LAST-MODIFIED:${compactUtcInstant(task.updatedAt)}`,
      `DTSTART;TZID=${escapeIcsText(settings.timeZone)}:${compactLocalDateTime(localStart.date, localStart.time)}`,
      `DURATION:PT${settings.preferredDurationMinutes}M`,
      `SUMMARY:${escapeIcsText(`Les: ${book.shortTitle}`)}`,
      `DESCRIPTION:${escapeIcsText(taskDescription(book, task.targetUnits))}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
