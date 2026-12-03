import { addDays, compareLocalDates, differenceInCalendarDays, maxLocalDate } from './dates';
import { isTerminalTaskStatus } from './progress';
import { CANONICAL_PLAN_TEMPLATE } from './template';
import type { Book, Instant, LocalDate, PlanInstance, ReadingTask } from './types';

export interface ContinuationInput {
  book: Book;
  books: Book[];
  tasks: ReadingTask[];
  plan: PlanInstance;
  bookmark: number;
  asOfDate: LocalDate;
  now?: Instant;
}

function isPageBookId(bookId: ReadingTask['bookId'], books: Book[]): boolean {
  return books.find((book) => book.id === bookId)?.unit !== 'day';
}

function isStandardTaskUsed(task: ReadingTask, asOfDate: LocalDate): boolean {
  if (task.status === 'inProgress') return false;
  return isTerminalTaskStatus(task.status) || compareLocalDates(task.scheduledDate, asOfDate) <= 0;
}

function continuationSequence(task: ReadingTask): number | undefined {
  const match = /^continuation:[^:]+:(\d+)$/.exec(task.templateKey);
  return match ? Number(match[1]) : undefined;
}

function taskOccupiesDate(
  date: LocalDate,
  timeSlot: ReadingTask['timeSlot'],
  book: Book,
  books: Book[],
  tasks: ReadingTask[],
): boolean {
  return tasks.some((task) => {
    if (task.status === 'unneeded' || task.scheduledDate !== date) return false;
    if (task.timeSlot === timeSlot) return true;
    return book.unit === 'page' && isPageBookId(task.bookId, books);
  });
}

/**
 * Produces only missing continuation tasks. Add the result to `tasks` before
 * calling again; the next call then returns an empty array (idempotent ensure).
 */
export function generateContinuationTasks(input: ContinuationInput): ReadingTask[] {
  const { book, books, tasks, plan, asOfDate } = input;
  const now = input.now ?? new Date().toISOString();
  const remainingUnits = Math.max(0, book.totalUnits - Math.max(0, input.bookmark));
  if (remainingUnits === 0) return [];

  const standardTasks = tasks
    .filter((task) => task.bookId === book.id && task.kind === 'standard')
    .sort((left, right) => left.dayIndex - right.dayIndex || left.id.localeCompare(right.id));
  if (
    standardTasks.length === 0 ||
    !standardTasks.every((task) => isStandardTaskUsed(task, asOfDate))
  ) {
    return [];
  }

  const lastStandard = standardTasks.at(-1);
  if (!lastStandard) return [];
  const normalTarget = Math.max(1, lastStandard.targetUnits);
  const existingPending = tasks
    .filter(
      (task) =>
        task.bookId === book.id &&
        task.kind === 'continuation' &&
        (task.status === 'notStarted' || task.status === 'inProgress' || task.status === 'moved'),
    )
    .sort((left, right) => left.dayIndex - right.dayIndex);
  const pendingCapacity = existingPending.reduce((sum, task) => sum + task.targetUnits, 0);
  let unitsToSchedule = Math.max(0, remainingUnits - pendingCapacity);
  if (unitsToSchedule === 0) return [];

  const existingSequences = tasks
    .filter((task) => task.bookId === book.id && task.kind === 'continuation')
    .map(continuationSequence)
    .filter((sequence): sequence is number => sequence !== undefined);
  let sequence = Math.max(0, ...existingSequences) + 1;
  const timeSlot = lastStandard.timeSlot;
  const planEndDate = addDays(plan.currentStartDate, CANONICAL_PLAN_TEMPLATE.durationDays - 1);
  const cadenceWeekdays = new Set(standardTasks.map((task) => task.dayIndex % 7));
  const occupiedTasks = [...tasks];
  const generated: ReadingTask[] = [];
  let cursor = maxLocalDate(addDays(asOfDate, 1), plan.currentStartDate);
  let plannedCursor = Math.max(0, input.bookmark) + pendingCapacity;
  let attempts = 0;

  while (unitsToSchedule > 0) {
    attempts += 1;
    if (attempts > 2_000) {
      throw new Error('Fant ingen ledig dato for fortsettelsesoppgaver.');
    }
    const dayIndex = differenceInCalendarDays(cursor, plan.currentStartDate);
    const withinPlan = compareLocalDates(cursor, planEndDate) <= 0;
    const followsCadence = cadenceWeekdays.has(dayIndex % 7);
    const available = !taskOccupiesDate(cursor, timeSlot, book, books, occupiedTasks);

    // After day 77, use the book's reading days relative to the current day 1.
    if (available && (withinPlan || followsCadence)) {
      const targetUnits = Math.min(normalTarget, unitsToSchedule);
      const task: ReadingTask = {
        id: `task:continuation:${book.id}:${sequence}`,
        templateKey: `continuation:${book.id}:${sequence}`,
        bookId: book.id,
        phase: lastStandard.phase,
        week: Math.floor(dayIndex / 7) + 1,
        dayIndex,
        originalDate: addDays(plan.originalStartDate, dayIndex),
        scheduledDate: cursor,
        targetUnits,
        plannedStart: plannedCursor + 1,
        plannedEnd: Math.min(book.totalUnits, plannedCursor + targetUnits),
        timeSlot,
        kind: 'continuation',
        status: 'notStarted',
        createdAt: now,
        updatedAt: now,
      };
      generated.push(task);
      occupiedTasks.push(task);
      plannedCursor += targetUnits;
      unitsToSchedule -= targetUnits;
      sequence += 1;
    }
    cursor = addDays(cursor, 1);
  }

  return generated;
}

export function ensureContinuationTasks(input: ContinuationInput): ReadingTask[] {
  return [...input.tasks, ...generateContinuationTasks(input)];
}
