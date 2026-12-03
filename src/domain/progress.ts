import type {
  Book,
  BookId,
  BookmarkEvent,
  DynamicRange,
  Instant,
  ReadingSession,
  ReadingTask,
  RhythmStatus,
} from './types';

export const SHORT_SESSION_MINIMUM_UNITS = 5;
export const SHORT_SESSION_MINIMUM_SECONDS = 8 * 60;

/** A template row in the past, or one explicitly skipped, does not consume future reading. */
export function isUpcomingReadingTask(task: ReadingTask, from: string): boolean {
  return (
    task.scheduledDate >= from &&
    ['notStarted', 'partial', 'moved', 'inProgress'].includes(task.status)
  );
}

export function currentBookmark(book: Book, events: BookmarkEvent[]): number {
  const latest = [...events]
    .filter((event) => event.bookId === book.id)
    .sort((left, right) => {
      const timeOrder = Date.parse(left.effectiveAt) - Date.parse(right.effectiveAt);
      if (timeOrder !== 0) return timeOrder;
      const createdOrder = Date.parse(left.createdAt) - Date.parse(right.createdAt);
      if (createdOrder !== 0) return createdOrder;
      return left.id.localeCompare(right.id);
    })
    .at(-1);
  return clampPosition(latest?.position ?? book.initialPosition, book.totalUnits);
}

export function bookmarksByBook(books: Book[], events: BookmarkEvent[]): Record<BookId, number> {
  return Object.fromEntries(
    books.map((book) => [book.id, currentBookmark(book, events)]),
  ) as Record<BookId, number>;
}

function clampPosition(position: number, total: number): number {
  if (!Number.isFinite(position)) return 0;
  return Math.max(0, Math.min(total, Math.floor(position)));
}

export function dynamicRange(
  task: Pick<ReadingTask, 'targetUnits'>,
  book: Pick<Book, 'totalUnits'>,
  bookmark: number,
): DynamicRange {
  const current = clampPosition(bookmark, book.totalUnits);
  if (current >= book.totalUnits) {
    return {
      start: book.totalUnits,
      end: book.totalUnits,
      targetUnits: 0,
      finished: true,
    };
  }
  const targetUnits = Math.max(0, Math.floor(task.targetUnits));
  return {
    start: current + 1,
    end: Math.min(book.totalUnits, current + targetUnits),
    targetUnits: Math.min(targetUnits, book.totalUnits - current),
    finished: false,
  };
}

export interface ProjectedTaskRange {
  taskId: string;
  range: DynamicRange;
}

/**
 * Projects consecutive tasks from the real bookmark. The projection advances a
 * temporary bookmark, so two future cards can never display overlapping ranges.
 */
export function projectDynamicRanges(
  tasks: ReadingTask[],
  book: Book,
  bookmark: number,
): ProjectedTaskRange[] {
  let projectedBookmark = clampPosition(bookmark, book.totalUnits);
  return tasks
    .filter((task) => task.bookId === book.id && task.status !== 'unneeded')
    .sort((left, right) => {
      const byDate = left.scheduledDate.localeCompare(right.scheduledDate);
      return byDate || left.dayIndex - right.dayIndex || left.id.localeCompare(right.id);
    })
    .map((task) => {
      const range = dynamicRange(task, book, projectedBookmark);
      projectedBookmark = range.end;
      return { taskId: task.id, range };
    });
}

export interface SessionClassificationInput {
  task: Pick<ReadingTask, 'targetUnits'>;
  book: Pick<Book, 'unit' | 'totalUnits'>;
  startPosition: number;
  endPosition: number;
  activeSeconds: number;
  meditationCompleted?: boolean;
}

export function classifySessionResult({
  task,
  book,
  startPosition,
  endPosition,
  activeSeconds,
  meditationCompleted = false,
}: SessionClassificationInput): Extract<RhythmStatus, 'completed' | 'shortCompleted' | 'partial'> {
  const start = clampPosition(startPosition, book.totalUnits);
  const end = Math.max(start, clampPosition(endPosition, book.totalUnits));
  const unitsRead = end - start;
  const range = dynamicRange(task, book, start);
  const completedTarget = range.finished || end >= range.end;
  const completedBook = end >= book.totalUnits;
  const completedMeditation = book.unit === 'day' && meditationCompleted;

  if (completedTarget || completedBook || completedMeditation) return 'completed';
  if (unitsRead >= SHORT_SESSION_MINIMUM_UNITS || activeSeconds >= SHORT_SESSION_MINIMUM_SECONDS) {
    return 'shortCompleted';
  }
  return 'partial';
}

export function calculateActiveSeconds(
  session: Pick<
    ReadingSession,
    'state' | 'startedAt' | 'endedAt' | 'pausedAt' | 'accumulatedPauseSeconds' | 'activeSeconds'
  >,
  now: Instant = new Date().toISOString(),
): number {
  if (session.state === 'completed' && session.activeSeconds !== undefined) {
    return Math.max(0, Math.floor(session.activeSeconds));
  }
  const startedAt = Date.parse(session.startedAt);
  const stoppedAt = Date.parse(session.endedAt ?? now);
  if (Number.isNaN(startedAt) || Number.isNaN(stoppedAt)) {
    throw new RangeError('Økten inneholder et ugyldig tidspunkt');
  }

  let pausedSeconds = Math.max(0, session.accumulatedPauseSeconds);
  if (session.state === 'paused' && session.pausedAt !== undefined) {
    const pausedAt = Date.parse(session.pausedAt);
    if (Number.isNaN(pausedAt)) throw new RangeError('Økten har ugyldig pausetidspunkt');
    pausedSeconds += Math.max(0, (stoppedAt - pausedAt) / 1000);
  }
  return Math.max(0, Math.floor((stoppedAt - startedAt) / 1000 - pausedSeconds));
}

export function sessionUnitsRead(
  session: Pick<ReadingSession, 'startPosition' | 'endPosition'>,
): number {
  return Math.max(0, (session.endPosition ?? session.startPosition) - session.startPosition);
}

export function isRhythmComplete(status: RhythmStatus): boolean {
  return status === 'completed' || status === 'shortCompleted';
}

/** A partial or skipped task can still be read, for example on a flex day. */
export function unavailableReadingReason(
  status: RhythmStatus,
  atBookEnd: boolean,
): string | undefined {
  if (atBookEnd) return 'Boken er allerede ferdig.';
  if (isRhythmComplete(status)) return 'Denne leseoppgaven er allerede gjennomført.';
  if (status === 'unneeded') return 'Denne leseoppgaven er ikke lenger nødvendig.';
  return undefined;
}

export function isTerminalTaskStatus(status: RhythmStatus): boolean {
  return (
    isRhythmComplete(status) ||
    status === 'partial' ||
    status === 'skipped' ||
    status === 'unneeded'
  );
}

export function markFinishedBookTasksUnneeded(
  tasks: ReadingTask[],
  books: Book[],
  bookmarkEvents: BookmarkEvent[],
  now: Instant = new Date().toISOString(),
): ReadingTask[] {
  const finished = new Set(
    books
      .filter((book) => currentBookmark(book, bookmarkEvents) >= book.totalUnits)
      .map((book) => book.id),
  );
  return tasks.map((task) => {
    if (
      !finished.has(task.bookId) ||
      task.status === 'completed' ||
      task.status === 'shortCompleted' ||
      task.status === 'unneeded'
    ) {
      return task;
    }
    return { ...task, status: 'unneeded', updatedAt: now };
  });
}
