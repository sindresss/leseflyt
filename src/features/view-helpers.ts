import { format } from 'date-fns/format';
import { nb } from 'date-fns/locale/nb';
import { parseISO } from 'date-fns/parseISO';
import {
  addDays as addLocalDays,
  currentBookmark as calculateCurrentBookmark,
  compareTasks,
  differenceInCalendarDays,
  dynamicRange as calculateDynamicRange,
  projectDynamicRanges,
  isUpcomingReadingTask,
} from '../domain';
import type {
  AppSnapshot,
  Book,
  BookId,
  DynamicRange,
  ReadingSession,
  ReadingTask,
  RhythmStatus,
} from '../domain/types';

const BOOK_ORDER: BookId[] = [
  'transitions',
  'wine-route',
  'good-enough-job',
  'rest-of-day',
  'meditations',
];

export function orderedBooks(snapshot: AppSnapshot): Book[] {
  return [...snapshot.books].sort(
    (left, right) => BOOK_ORDER.indexOf(left.id) - BOOK_ORDER.indexOf(right.id),
  );
}

export function flexDateForWeek(
  snapshot: AppSnapshot,
  week: number,
  mode: 'current' | 'original' = 'current',
): string {
  const originalFlexDate = addLocalDays(snapshot.plan.originalStartDate, (week - 1) * 7 + 4);
  if (mode === 'original') return originalFlexDate;
  const taskById = new Map(snapshot.tasks.map((task) => [task.id, task]));
  const adjustmentById = new Map(
    snapshot.planAdjustments.map((adjustment) => [adjustment.id, adjustment]),
  );
  let flexDate = originalFlexDate;

  for (const adjustment of [...snapshot.planAdjustments].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
  )) {
    const reversed = adjustment.inverseOf ? adjustmentById.get(adjustment.inverseOf) : undefined;
    const movesRhythm =
      adjustment.type === 'reflow' || (adjustment.type === 'undo' && reversed?.type === 'reflow');
    if (!movesRhythm) continue;
    if (adjustment.planStartDateAfter !== undefined) {
      flexDate = addLocalDays(adjustment.planStartDateAfter, (week - 1) * 7 + 4);
      continue;
    }

    const nearestChangeBeforeFlex = adjustment.taskChanges
      .filter((change) => taskById.get(change.taskId)?.week === week && change.fromDate <= flexDate)
      .sort((left, right) => right.fromDate.localeCompare(left.fromDate))[0];
    if (!nearestChangeBeforeFlex) continue;
    flexDate = addLocalDays(
      flexDate,
      differenceInCalendarDays(nearestChangeBeforeFlex.toDate, nearestChangeBeforeFlex.fromDate),
    );
  }

  return flexDate;
}

export type DateTextContext = 'standalone' | 'inline';

export function getGreeting(timeZone: string, instant = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('nb-NO', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(
      instant,
    ),
  );
  if (hour < 10) return 'God morgen';
  if (hour < 12) return 'God formiddag';
  if (hour < 17) return 'God ettermiddag';
  return 'God kveld';
}

export function formatDate(
  date: string,
  pattern = 'EEEE d. MMMM',
  context: DateTextContext = 'standalone',
): string {
  const value = format(parseISO(date), pattern, { locale: nb });
  if (context === 'inline' || value.length === 0) return value;
  return value.charAt(0).toLocaleUpperCase('nb-NO') + value.slice(1);
}

export function formatShortDate(date: string): string {
  return format(parseISO(date), 'd. MMM', { locale: nb });
}

export function formatMinutes(seconds?: number): string {
  if (!seconds) return '0 min';
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} min`;
}

export function formatProgressPercent(position: number, total: number): string {
  if (total <= 0 || position <= 0) return '0 %';
  if (position >= total) return '100 %';
  const percentage = (position / total) * 100;
  if (percentage < 1) return '<1 %';
  return `${Math.floor(percentage)} %`;
}

export function currentBookmark(snapshot: AppSnapshot, bookId: BookId): number {
  const book = snapshot.books.find((item) => item.id === bookId);
  if (!book) return 0;
  return calculateCurrentBookmark(book, snapshot.bookmarks);
}

export function dynamicRange(snapshot: AppSnapshot, task: ReadingTask): DynamicRange {
  const book = snapshot.books.find((item) => item.id === task.bookId);
  if (!book) return { start: 0, end: 0, targetUnits: 0, finished: true };
  return calculateDynamicRange(task, book, currentBookmark(snapshot, task.bookId));
}

/** Upcoming reading, not historical template rows or work a finished book no longer needs. */
export function upcomingReading(
  snapshot: AppSnapshot,
  from: string,
  bookId?: BookId,
): ReadingTask[] {
  const unfinished = new Set(
    snapshot.books
      .filter(
        (book) =>
          (!bookId || book.id === bookId) && currentBookmark(snapshot, book.id) < book.totalUnits,
      )
      .map((book) => book.id),
  );
  return snapshot.tasks
    .filter((task) => unfinished.has(task.bookId) && isUpcomingReadingTask(task, from))
    .sort(compareTasks);
}

export function sessionRangeLabel(session: ReadingSession, book: Book): string {
  const start = session.startPosition + 1;
  const end = session.endPosition ?? session.startPosition;
  if (end < start) return book.unit === 'day' ? 'Ingen tekst registrert' : 'Ingen sider registrert';
  return readingRangeLabel(book.unit, start, end);
}

export function readingRangeLabel(unit: Book['unit'], start: number, end: number): string {
  const prefix = unit === 'day' ? 'Dag' : 'Side';
  return start === end ? `${prefix} ${end}` : `${prefix} ${start}–${end}`;
}

export function taskDisplayRange(snapshot: AppSnapshot, task: ReadingTask): DynamicRange {
  if (task.status !== 'completed' && task.status !== 'shortCompleted') {
    return dynamicRange(snapshot, task);
  }

  const book = snapshot.books.find((item) => item.id === task.bookId);
  const completedSessions = snapshot.sessions.filter(
    (session) =>
      session.taskId === task.id &&
      session.state === 'completed' &&
      session.endPosition !== undefined,
  );
  if (!book || completedSessions.length === 0) return dynamicRange(snapshot, task);

  const startPosition = Math.min(...completedSessions.map((session) => session.startPosition));
  const endPosition = Math.max(...completedSessions.map((session) => session.endPosition ?? 0));
  if (endPosition <= startPosition) {
    return {
      start: startPosition,
      end: startPosition,
      targetUnits: 0,
      finished: startPosition >= book.totalUnits,
    };
  }
  return {
    start: Math.min(book.totalUnits, startPosition + 1),
    end: Math.min(book.totalUnits, endPosition),
    targetUnits: Math.max(0, endPosition - startPosition),
    finished: endPosition >= book.totalUnits,
  };
}

export function projectedTaskRanges(
  snapshot: AppSnapshot,
  today: string,
): Map<string, DynamicRange> {
  const ranges = new Map<string, DynamicRange>();
  const upcoming = upcomingReading(snapshot, today);
  for (const book of snapshot.books) {
    for (const projected of projectDynamicRanges(
      upcoming,
      book,
      currentBookmark(snapshot, book.id),
    )) {
      ranges.set(projected.taskId, projected.range);
    }
  }
  return ranges;
}

/** All three plan surfaces present the same meaning for an interval. */
export function planRangeLabel(
  snapshot: AppSnapshot,
  task: ReadingTask,
  mode: 'current' | 'original',
  projected?: DynamicRange,
): string {
  const book = getBook(snapshot, task.bookId);
  const rangeLabel = (start: number, end: number) => readingRangeLabel(book.unit, start, end);
  if (mode === 'original') return rangeLabel(task.plannedStart, task.plannedEnd);
  if (projected)
    return projected.targetUnits === 0
      ? 'Utgår hvis boken er ferdig'
      : rangeLabel(projected.start, projected.end);
  const recorded = snapshot.sessions
    .filter((s) => s.taskId === task.id && s.state === 'completed')
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  if (recorded.length) return recorded.map((s) => sessionRangeLabel(s, book)).join(' · ');
  if (task.status === 'unneeded' || currentBookmark(snapshot, book.id) >= book.totalUnits)
    return 'Boken er ferdig';
  return book.unit === 'day'
    ? 'Planlagt: én dagstekst'
    : `Planlagt: ${task.targetUnits} ${task.targetUnits === 1 ? 'side' : 'sider'}`;
}

export function getBook(snapshot: AppSnapshot, bookId: BookId): Book {
  const book = snapshot.books.find((item) => item.id === bookId);
  if (!book) throw new Error(`Ukjent bok: ${bookId}`);
  return book;
}

export function taskLabel(snapshot: AppSnapshot, task: ReadingTask): string {
  const book = getBook(snapshot, task.bookId);
  const range = dynamicRange(snapshot, task);
  if (range.finished) return 'Boken er ferdig';
  return readingRangeLabel(book.unit, range.start, range.end);
}

export const statusLabels: Record<RhythmStatus, string> = {
  notStarted: 'Ikke startet',
  inProgress: 'Pågår',
  completed: 'Gjennomført',
  shortCompleted: 'Kort økt gjennomført',
  partial: 'Delvis',
  skipped: 'Hoppet over',
  moved: 'Flyttet',
  free: 'Fri / fleks',
  unneeded: 'Ikke nødvendig',
};

export function activeDurationSeconds(session: ReadingSession, now = Date.now()): number {
  if (session.state === 'completed') return session.activeSeconds ?? 0;
  const end = session.state === 'paused' && session.pausedAt ? Date.parse(session.pausedAt) : now;
  return Math.max(
    0,
    Math.floor((end - Date.parse(session.startedAt)) / 1000) - session.accumulatedPauseSeconds,
  );
}

export function sessionsForBook(snapshot: AppSnapshot, bookId: BookId): ReadingSession[] {
  return snapshot.sessions
    .filter((session) => session.bookId === bookId && session.state === 'completed')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function taskStatusTone(status: RhythmStatus): 'neutral' | 'active' | 'success' | 'quiet' {
  if (status === 'completed' || status === 'shortCompleted') return 'success';
  if (status === 'inProgress') return 'active';
  if (status === 'skipped' || status === 'moved' || status === 'free' || status === 'unneeded')
    return 'quiet';
  return 'neutral';
}
