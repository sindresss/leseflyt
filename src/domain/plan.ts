import {
  addDays,
  compareLocalDates,
  differenceInCalendarDays,
  maxLocalDate,
  minLocalDate,
  parseLocalDate,
} from './dates';
import { CANONICAL_PLAN_TEMPLATE } from './template';
import type {
  Instant,
  LocalDate,
  PlanInstance,
  PlanTemplate,
  ReadingTask,
  ReflectionPrompt,
  ScheduledDay,
} from './types';

export interface GeneratedPlan {
  plan: PlanInstance;
  tasks: ReadingTask[];
  reflectionPrompts: ReflectionPrompt[];
}

function checkedInstant(now?: Instant): Instant {
  const value = now ?? new Date().toISOString();
  if (Number.isNaN(new Date(value).getTime())) {
    throw new RangeError(`Ugyldig tidspunkt: ${value}`);
  }
  return value;
}

export function generatePlan(
  planStartDate: LocalDate,
  now?: Instant,
  template: PlanTemplate = CANONICAL_PLAN_TEMPLATE,
): GeneratedPlan {
  parseLocalDate(planStartDate);
  const timestamp = checkedInstant(now);
  const keys = new Set<string>();
  for (const templateTask of template.tasks) {
    if (keys.has(templateTask.key)) {
      throw new Error(`Duplikat i planmalen: ${templateTask.key}`);
    }
    keys.add(templateTask.key);
  }
  const promptKeys = new Set<string>();
  for (const prompt of template.prompts) {
    if (promptKeys.has(prompt.key)) {
      throw new Error(`Duplikat i refleksjonsmalen: ${prompt.key}`);
    }
    promptKeys.add(prompt.key);
  }

  const tasks: ReadingTask[] = template.tasks
    .map((templateTask) => {
      const date = addDays(planStartDate, templateTask.dayIndex);
      return {
        id: `task:${templateTask.key}`,
        templateKey: templateTask.key,
        bookId: templateTask.bookId,
        phase: templateTask.phase,
        week: templateTask.week,
        dayIndex: templateTask.dayIndex,
        originalDate: date,
        scheduledDate: date,
        targetUnits: templateTask.targetUnits,
        plannedStart: templateTask.plannedStart,
        plannedEnd: templateTask.plannedEnd,
        timeSlot: templateTask.timeSlot,
        kind: 'standard' as const,
        status: 'notStarted' as const,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    })
    .sort(compareTasks);

  const reflectionPrompts: ReflectionPrompt[] = template.prompts.map((prompt) => {
    const date = addDays(planStartDate, prompt.dayIndex);
    return {
      id: `prompt:${prompt.key}`,
      templateKey: prompt.key,
      groupId: prompt.groupId,
      bookIds: [...prompt.bookIds],
      phase: prompt.phase,
      week: prompt.week,
      originalDate: date,
      scheduledDate: date,
      text: prompt.text,
      label: prompt.label,
      kind: prompt.kind,
    };
  });

  return {
    plan: {
      id: 'primary-plan',
      templateVersion: template.version,
      originalStartDate: planStartDate,
      currentStartDate: planStartDate,
      flexDayOffsets: [...template.flexDayOffsets],
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    tasks,
    reflectionPrompts,
  };
}

export function compareTasks(left: ReadingTask, right: ReadingTask): number {
  const dateOrder = compareLocalDates(left.scheduledDate, right.scheduledDate);
  if (dateOrder !== 0) return dateOrder;
  if (left.timeSlot !== right.timeSlot) return left.timeSlot === 'morning' ? -1 : 1;
  return left.id.localeCompare(right.id, 'nb-NO');
}

export function getPlanDayIndex(plan: PlanInstance, date: LocalDate): number {
  return differenceInCalendarDays(date, plan.originalStartDate);
}

export function getPlanWeek(plan: PlanInstance, date: LocalDate): number | undefined {
  const dayIndex = getPlanDayIndex(plan, date);
  if (dayIndex < 0) return undefined;
  return Math.floor(dayIndex / 7) + 1;
}

export interface ScheduledDayOptions {
  from?: LocalDate;
  to?: LocalDate;
  templateDurationDays?: number;
}

export function buildScheduledDays(
  plan: PlanInstance,
  tasks: ReadingTask[],
  prompts: ReflectionPrompt[],
  options: ScheduledDayOptions = {},
): ScheduledDay[] {
  const canonicalEnd = addDays(
    plan.originalStartDate,
    (options.templateDurationDays ?? CANONICAL_PLAN_TEMPLATE.durationDays) - 1,
  );
  const durationDays = options.templateDurationDays ?? CANONICAL_PLAN_TEMPLATE.durationDays;
  const taskDates = tasks.flatMap((task) => [task.originalDate, task.scheduledDate]);
  const promptDates = prompts.flatMap((prompt) => [prompt.originalDate, prompt.scheduledDate]);
  const allDates = [plan.originalStartDate, canonicalEnd, ...taskDates, ...promptDates];
  const from = options.from ?? minLocalDate(...allDates);
  const to = options.to ?? maxLocalDate(...allDates);
  const days: ScheduledDay[] = [];

  for (let date = from; compareLocalDates(date, to) <= 0; date = addDays(date, 1)) {
    const dateTasks = tasks.filter((task) => task.scheduledDate === date).sort(compareTasks);
    const datePrompts = prompts.filter((prompt) => prompt.scheduledDate === date);
    const dayIndex = getPlanDayIndex(plan, date);
    const isOriginalPlanDay = dayIndex >= 0 && dayIndex < durationDays;
    const representative = dateTasks[0] ?? undefined;
    const week = representative?.week ?? (dayIndex >= 0 ? Math.floor(dayIndex / 7) + 1 : undefined);
    const phase =
      representative?.phase ?? (week === undefined ? undefined : week <= 3 ? 1 : week <= 7 ? 2 : 3);

    days.push({
      date,
      originalDate: isOriginalPlanDay ? date : undefined,
      phase,
      week,
      isFlexDay: plan.flexDayOffsets.includes(dayIndex),
      tasks: dateTasks,
      prompts: datePrompts,
    });
  }

  return days;
}
