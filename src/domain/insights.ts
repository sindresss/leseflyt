import { addDays, compareLocalDates, differenceInCalendarDays, maxLocalDate } from './dates';
import {
  calculateActiveSeconds,
  classifySessionResult,
  currentBookmark,
  sessionUnitsRead,
} from './progress';
import { CANONICAL_PLAN_TEMPLATE } from './template';
import type {
  Book,
  BookInsight,
  BookmarkEvent,
  InsightsSummary,
  LocalDate,
  PlanInstance,
  ReadingSession,
  ReadingTask,
} from './types';

export interface InsightsInput {
  books: Book[];
  tasks: ReadingTask[];
  sessions: ReadingSession[];
  bookmarks: BookmarkEvent[];
  plan: PlanInstance;
  today: LocalDate;
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const right = sorted[middle];
  if (right === undefined) return undefined;
  if (sorted.length % 2 === 1) return right;
  const left = sorted[middle - 1];
  return left === undefined ? right : (left + right) / 2;
}

function completedSessions(sessions: ReadingSession[]): ReadingSession[] {
  return sessions.filter(
    (session) =>
      session.state === 'completed' &&
      session.endedAt !== undefined &&
      session.endPosition !== undefined,
  );
}

function sessionSeconds(session: ReadingSession): number {
  return session.activeSeconds ?? calculateActiveSeconds(session, session.endedAt);
}

function dateForRequiredSession(
  book: Book,
  requiredSessions: number,
  tasks: ReadingTask[],
  today: LocalDate,
  planStartDate: LocalDate,
): LocalDate {
  const futureTasks = tasks
    .filter(
      (task) =>
        task.bookId === book.id &&
        task.status !== 'completed' &&
        task.status !== 'shortCompleted' &&
        task.status !== 'unneeded' &&
        compareLocalDates(task.scheduledDate, today) >= 0,
    )
    .sort(
      (left, right) =>
        compareLocalDates(left.scheduledDate, right.scheduledDate) ||
        left.id.localeCompare(right.id),
    );
  const scheduled = futureTasks[requiredSessions - 1];
  if (scheduled) return scheduled.scheduledDate;

  const standard = tasks.filter((task) => task.bookId === book.id && task.kind === 'standard');
  const cadence = new Set(standard.map((task) => ((task.dayIndex % 7) + 7) % 7));
  const latestKnown = futureTasks.at(-1)?.scheduledDate ?? today;
  let remaining = requiredSessions - futureTasks.length;
  let cursor = latestKnown;
  while (remaining > 0) {
    cursor = addDays(cursor, 1);
    const dayIndex = differenceInCalendarDays(cursor, planStartDate);
    if (cadence.size === 0 || cadence.has(((dayIndex % 7) + 7) % 7)) remaining -= 1;
  }
  return cursor;
}

function estimateBookCompletion(
  book: Book,
  position: number,
  bookSessions: ReadingSession[],
  tasks: ReadingTask[],
  today: LocalDate,
  useActualPace: boolean,
  planStartDate: LocalDate,
  pageFallbackMedian?: number,
): LocalDate | undefined {
  if (position >= book.totalUnits) return today;
  const remaining = book.totalUnits - position;
  if (!useActualPace) {
    return tasks
      .filter(
        (task) =>
          task.bookId === book.id &&
          task.status !== 'unneeded' &&
          task.status !== 'completed' &&
          task.status !== 'shortCompleted',
      )
      .map((task) => task.scheduledDate)
      .sort(compareLocalDates)
      .at(-1);
  }

  const pace =
    median(bookSessions.map(sessionUnitsRead).filter((units) => units > 0)) ??
    (book.unit === 'day' ? 1 : pageFallbackMedian) ??
    median(
      tasks
        .filter((task) => task.bookId === book.id && task.kind === 'standard')
        .map((task) => task.targetUnits),
    );
  if (pace === undefined || pace <= 0) return undefined;
  return dateForRequiredSession(book, Math.ceil(remaining / pace), tasks, today, planStartDate);
}

export function calculateInsights({
  books,
  tasks,
  sessions,
  bookmarks,
  plan,
  today,
}: InsightsInput): InsightsSummary {
  const finishedSessions = completedSessions(sessions);
  const bookMap = new Map(books.map((book) => [book.id, book]));
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const positions = new Map(books.map((book) => [book.id, currentBookmark(book, bookmarks)]));
  const totalSeconds = finishedSessions.reduce((sum, session) => sum + sessionSeconds(session), 0);
  const pageSessions = finishedSessions.filter(
    (session) => bookMap.get(session.bookId)?.unit === 'page',
  );
  const unitsReadInPageSessions = pageSessions.reduce(
    (sum, session) => sum + sessionUnitsRead(session),
    0,
  );
  const globalPageMedian = median(pageSessions.map(sessionUnitsRead).filter((units) => units > 0));
  const useActualPace = finishedSessions.length >= 3;

  const bookInsights: BookInsight[] = books.map((book) => {
    const position = positions.get(book.id) ?? book.initialPosition;
    const bookSessions = finishedSessions.filter((session) => session.bookId === book.id);
    const bookSeconds = bookSessions.reduce((sum, session) => sum + sessionSeconds(session), 0);
    const nextTaskDate = tasks
      .filter(
        (task) =>
          task.bookId === book.id &&
          task.status !== 'completed' &&
          task.status !== 'shortCompleted' &&
          task.status !== 'unneeded' &&
          compareLocalDates(task.scheduledDate, today) >= 0,
      )
      .map((task) => task.scheduledDate)
      .sort(compareLocalDates)[0];
    return {
      bookId: book.id,
      position,
      total: book.totalUnits,
      percent: book.totalUnits === 0 ? 100 : Math.min(100, (position / book.totalUnits) * 100),
      sessionCount: bookSessions.length,
      minutes: Math.round(bookSeconds / 60),
      unitsReadInApp: bookSessions.reduce((sum, session) => sum + sessionUnitsRead(session), 0),
      nextTaskDate,
      estimatedCompletionDate: estimateBookCompletion(
        book,
        position,
        bookSessions,
        tasks,
        today,
        useActualPace,
        plan.currentStartDate,
        globalPageMedian,
      ),
    };
  });

  const shortSessionCount = finishedSessions.filter((session) => {
    const task = taskMap.get(session.taskId);
    const book = bookMap.get(session.bookId);
    if (!task || !book || session.endPosition === undefined) return false;
    return (
      classifySessionResult({
        task,
        book,
        startPosition: session.startPosition,
        endPosition: session.endPosition,
        activeSeconds: sessionSeconds(session),
      }) === 'shortCompleted'
    );
  }).length;

  const activeDates = new Set(finishedSessions.map((session) => session.activityDate));
  const countRecentActiveDays = (days: number): number =>
    [...activeDates].filter((date) => {
      const ago = differenceInCalendarDays(today, date);
      return ago >= 0 && ago < days;
    }).length;

  const weeklyRhythm = Array.from({ length: 11 }, (_, index) => {
    const week = index + 1;
    const plannedDays = new Set(
      tasks
        .filter(
          (task) => task.kind === 'standard' && task.week === week && task.status !== 'unneeded',
        )
        .map((task) => task.scheduledDate),
    ).size;
    // Plan weeks follow their tasks, while the actual reading dates stay historical.
    const activeDays = new Set(
      finishedSessions
        .filter((session) => taskMap.get(session.taskId)?.week === week)
        .map((session) => session.activityDate),
    ).size;
    return { week, activeDays, plannedDays };
  });

  const dueTasks = tasks.filter(
    (task) => task.status !== 'unneeded' && compareLocalDates(task.scheduledDate, today) <= 0,
  );
  const rhythmCompleted = dueTasks.filter(
    (task) => task.status === 'completed' || task.status === 'shortCompleted',
  ).length;
  const originalEndDate = addDays(plan.originalStartDate, CANONICAL_PLAN_TEMPLATE.durationDays - 1);
  const latestScheduledStandard = tasks
    .filter((task) => task.kind === 'standard')
    .map((task) => task.scheduledDate)
    .sort(compareLocalDates)
    .at(-1);
  const estimatedDates = bookInsights
    .map((book) => book.estimatedCompletionDate)
    .filter((date): date is LocalDate => date !== undefined);
  const pageBooks = books.filter((book) => book.unit === 'page');

  return {
    totalPagesProgress: pageBooks.reduce(
      (sum, book) => sum + (positions.get(book.id) ?? book.initialPosition),
      0,
    ),
    totalPagesConfigured: pageBooks.reduce((sum, book) => sum + book.totalUnits, 0),
    meditationsProgress: positions.get('meditations') ?? 0,
    totalMinutes: Math.round(totalSeconds / 60),
    sessionCount: finishedSessions.length,
    shortSessionCount,
    activeDays7: countRecentActiveDays(7),
    activeDays30: countRecentActiveDays(30),
    averagePagesPerSession:
      pageSessions.length === 0 ? 0 : unitsReadInPageSessions / pageSessions.length,
    averageSessionMinutes:
      finishedSessions.length === 0 ? 0 : totalSeconds / 60 / finishedSessions.length,
    rhythmCompleted,
    rhythmEligible: dueTasks.length,
    rhythmPercent: dueTasks.length === 0 ? 0 : (rhythmCompleted / dueTasks.length) * 100,
    plannedUnitsToDate: dueTasks
      .filter((task) => bookMap.get(task.bookId)?.unit === 'page')
      .reduce((sum, task) => sum + task.targetUnits, 0),
    actualUnitsToDate: unitsReadInPageSessions,
    planShiftDays:
      latestScheduledStandard === undefined
        ? 0
        : differenceInCalendarDays(latestScheduledStandard, originalEndDate),
    originalEndDate,
    estimatedEndDate: estimatedDates.length === 0 ? undefined : maxLocalDate(...estimatedDates),
    weeklyRhythm,
    books: bookInsights,
  };
}
