import { addDays, compareLocalDates, differenceInCalendarDays, isoWeekday } from './dates';
import type {
  Instant,
  LocalDate,
  PlanInstance,
  ReadingTask,
  ReadingSession,
  TaskEvent,
} from './types';

const FLEX_CANDIDATE_STATUSES = new Set<ReadingTask['status']>([
  'notStarted',
  'partial',
  'skipped',
]);

export interface FlexDayResult {
  isFlexDay: boolean;
  week?: number;
  suggestion?: ReadingTask;
  isFree: boolean;
}

export function flexDates(plan: PlanInstance): LocalDate[] {
  return plan.flexDayOffsets.map((dayOffset) => addDays(plan.currentStartDate, dayOffset));
}

export function isFlexDay(plan: PlanInstance, date: LocalDate): boolean {
  const dayOffset = differenceInCalendarDays(date, plan.currentStartDate);
  return plan.flexDayOffsets.includes(dayOffset);
}

export function flexDayLabel(plan: PlanInstance): 'Fredag' | 'Fleksdag' {
  return isoWeekday(plan.currentStartDate) === 1 ? 'Fredag' : 'Fleksdag';
}

export function getFlexDay(
  plan: PlanInstance,
  tasks: ReadingTask[],
  date: LocalDate,
): FlexDayResult {
  const dayOffset = differenceInCalendarDays(date, plan.currentStartDate);
  const week = Math.floor(dayOffset / 7) + 1;
  if (!plan.flexDayOffsets.includes(dayOffset) || week < 1 || week > 7) {
    return { isFlexDay: false, isFree: false };
  }

  const suggestion = flexSuggestion(tasks, week, date);
  return { isFlexDay: true, week, suggestion, isFree: suggestion === undefined };
}

/** A flex day has room for one earlier task, even after a refresh. A partial can be resumed. */
export function flexSuggestion(
  tasks: ReadingTask[],
  week: number,
  date: LocalDate,
  readings: ReadingSession[] = [],
): ReadingTask | undefined {
  const attempted = readings.find((session) => session.activityDate === date);
  return tasks
    .filter(
      (task) =>
        (!attempted || attempted.taskId === task.id) &&
        task.kind === 'standard' &&
        task.week === week &&
        compareLocalDates(task.scheduledDate, date) < 0 &&
        FLEX_CANDIDATE_STATUSES.has(task.status),
    )
    .sort((left, right) => {
      const byDate = compareLocalDates(left.scheduledDate, right.scheduledDate);
      return byDate || left.dayIndex - right.dayIndex || left.id.localeCompare(right.id);
    })[0];
}

export function createFlexFreeEvent(
  date: LocalDate,
  now: Instant = new Date().toISOString(),
): TaskEvent {
  return {
    id: `event:flex-free:${date}:${now}`,
    date,
    type: 'flexFree',
    status: 'free',
    detail: 'Fleksdag valgt som fri',
    createdAt: now,
  };
}
