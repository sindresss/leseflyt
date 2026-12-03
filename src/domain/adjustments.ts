import { addDays, compareLocalDates, differenceInCalendarDays, parseLocalDate } from './dates';
import { compareTasks } from './plan';
import { isRhythmComplete } from './progress';
import type {
  Instant,
  LocalDate,
  PlanAdjustment,
  PlanAdjustmentPreview,
  PlanInstance,
  ReadingSession,
  ReadingTask,
  ReflectionEntry,
  ReflectionPrompt,
  TaskEvent,
} from './types';

export class PlanAdjustmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanAdjustmentError';
  }
}

function isMovable(task: ReadingTask): boolean {
  return (
    !isRhythmComplete(task.status) && task.status !== 'unneeded' && task.status !== 'inProgress'
  );
}

/** A whole-plan start is day 1, not the date of the first unfinished task. */
export function previewPlanStartDateChange(
  tasks: ReadingTask[],
  prompts: ReflectionPrompt[],
  entries: ReflectionEntry[],
  plan: PlanInstance,
  newStartDate: LocalDate,
): PlanAdjustmentPreview {
  return {
    ...previewPlanReflow(tasks, prompts, entries, newStartDate, plan.originalStartDate),
    planStartDateBefore: plan.currentStartDate,
    planStartDateAfter: newStartDate,
  };
}

export function previewPlanReflow(
  tasks: ReadingTask[],
  prompts: ReflectionPrompt[],
  entries: ReflectionEntry[],
  newStartDate: LocalDate,
  originalStartDate?: LocalDate,
): PlanAdjustmentPreview {
  parseLocalDate(newStartDate);
  if (tasks.some((task) => task.status === 'inProgress')) {
    throw new PlanAdjustmentError('Avslutt den aktive leseøkten før du flytter planen.');
  }
  const movable = [...tasks].filter(isMovable).sort((left, right) => {
    const originalOrder = compareLocalDates(left.originalDate, right.originalDate);
    return originalOrder || compareTasks(left, right);
  });
  const anchor = movable[0];
  if (!anchor) throw new PlanAdjustmentError('Planen har ingen ufullførte oppgaver å flytte.');
  const origin = originalStartDate ?? anchor.originalDate;

  const taskChanges = movable
    .filter((task) => compareLocalDates(task.originalDate, anchor.originalDate) >= 0)
    .map((task) => ({
      taskId: task.id,
      fromDate: task.scheduledDate,
      toDate: addDays(newStartDate, differenceInCalendarDays(task.originalDate, origin)),
    }))
    .filter((change) => change.fromDate !== change.toDate);

  const answeredPromptIds = new Set(
    entries.filter((entry) => entry.value.trim()).map((entry) => entry.promptId),
  );
  const promptChanges = prompts
    .filter(
      (prompt) =>
        !answeredPromptIds.has(prompt.id) && compareLocalDates(prompt.originalDate, origin) >= 0,
    )
    .map((prompt) => ({
      promptId: prompt.id,
      fromDate: prompt.scheduledDate,
      toDate: addDays(newStartDate, differenceInCalendarDays(prompt.originalDate, origin)),
    }))
    .filter((change) => change.fromDate !== change.toDate);

  const movingIds = new Set(taskChanges.map((change) => change.taskId));
  const targetSlots = new Set(
    taskChanges.map((change) => {
      const task = tasks.find((item) => item.id === change.taskId);
      return `${change.toDate}:${task?.timeSlot ?? 'evening'}`;
    }),
  );
  const collisionTaskIds = tasks
    .filter(
      (task) =>
        !movingIds.has(task.id) && targetSlots.has(`${task.scheduledDate}:${task.timeSlot}`),
    )
    .map((task) => task.id);

  return {
    anchorTaskId: anchor.id,
    anchorDate: anchor.scheduledDate,
    newStartDate,
    taskChanges,
    promptChanges,
    collisionTaskIds,
  };
}

export function previewSingleTaskMove(
  tasks: ReadingTask[],
  taskId: string,
  newDate: LocalDate,
  today: LocalDate,
): PlanAdjustmentPreview {
  parseLocalDate(newDate);
  parseLocalDate(today);
  const task = tasks.find((item) => item.id === taskId);
  if (!task) throw new PlanAdjustmentError('Leseoppgaven finnes ikke.');
  if (!isMovable(task)) throw new PlanAdjustmentError('En gjennomført oppgave kan ikke flyttes.');
  if (compareLocalDates(task.scheduledDate, today) < 0) {
    throw new PlanAdjustmentError('Bare dagens eller fremtidige oppgaver kan flyttes enkeltvis.');
  }
  if (compareLocalDates(newDate, today) < 0) {
    throw new PlanAdjustmentError('En oppgave kan ikke flyttes til en historisk dato.');
  }

  const collisionTaskIds = tasks
    .filter(
      (candidate) =>
        candidate.id !== task.id &&
        candidate.scheduledDate === newDate &&
        candidate.timeSlot === task.timeSlot,
    )
    .map((candidate) => candidate.id);

  return {
    anchorTaskId: task.id,
    anchorDate: task.scheduledDate,
    newStartDate: newDate,
    taskChanges:
      task.scheduledDate === newDate
        ? []
        : [{ taskId: task.id, fromDate: task.scheduledDate, toDate: newDate }],
    promptChanges: [],
    collisionTaskIds,
  };
}

export interface ApplyAdjustmentOptions {
  type?: PlanAdjustment['type'];
  id?: string;
  now?: Instant;
  inverseOf?: string;
  planStartDateBefore?: LocalDate;
  planStartDateAfter?: LocalDate;
}

export interface AppliedPlanAdjustment {
  tasks: ReadingTask[];
  prompts: ReflectionPrompt[];
  adjustment: PlanAdjustment;
}

export function applyPlanAdjustmentPreview(
  tasks: ReadingTask[],
  prompts: ReflectionPrompt[],
  preview: PlanAdjustmentPreview,
  options: ApplyAdjustmentOptions = {},
): AppliedPlanAdjustment {
  const now = options.now ?? new Date().toISOString();
  const taskChanges = new Map(preview.taskChanges.map((change) => [change.taskId, change]));
  const promptChanges = new Map(preview.promptChanges.map((change) => [change.promptId, change]));

  for (const change of preview.taskChanges) {
    const current = tasks.find((task) => task.id === change.taskId);
    if (!current || current.scheduledDate !== change.fromDate || !isMovable(current)) {
      throw new PlanAdjustmentError(
        'Planen ble endret etter forhåndsvisningen. Lag en ny forhåndsvisning.',
      );
    }
  }
  for (const change of preview.promptChanges) {
    const current = prompts.find((prompt) => prompt.id === change.promptId);
    if (!current || current.scheduledDate !== change.fromDate) {
      throw new PlanAdjustmentError('Refleksjonsplanen ble endret etter forhåndsvisningen.');
    }
  }

  return {
    tasks: tasks.map((task) => {
      const change = taskChanges.get(task.id);
      return change ? { ...task, scheduledDate: change.toDate, updatedAt: now } : task;
    }),
    prompts: prompts.map((prompt) => {
      const change = promptChanges.get(prompt.id);
      return change ? { ...prompt, scheduledDate: change.toDate } : prompt;
    }),
    adjustment: {
      id: options.id ?? `adjustment:${now}`,
      type: options.type ?? 'reflow',
      createdAt: now,
      anchorDate: preview.anchorDate,
      newStartDate: preview.newStartDate,
      taskChanges: preview.taskChanges.map((change) => ({ ...change })),
      promptChanges: preview.promptChanges.map((change) => ({ ...change })),
      inverseOf: options.inverseOf,
      planStartDateBefore: options.planStartDateBefore ?? preview.planStartDateBefore,
      planStartDateAfter: options.planStartDateAfter ?? preview.planStartDateAfter,
    },
  };
}

export function previewUndoAdjustment(
  adjustment: PlanAdjustment,
  tasks: ReadingTask[],
  prompts: ReflectionPrompt[],
  sessions: ReadingSession[],
  taskEvents: TaskEvent[],
): PlanAdjustmentPreview {
  const affectedTaskIds = new Set(adjustment.taskChanges.map((change) => change.taskId));
  const changedAfterAdjustment =
    sessions.some(
      (session) =>
        affectedTaskIds.has(session.taskId) &&
        Date.parse(session.createdAt) > Date.parse(adjustment.createdAt),
    ) ||
    taskEvents.some(
      (event) =>
        event.taskId !== undefined &&
        affectedTaskIds.has(event.taskId) &&
        Date.parse(event.createdAt) > Date.parse(adjustment.createdAt),
    );
  if (changedAfterAdjustment) {
    throw new PlanAdjustmentError(
      'Planendringen kan ikke angres fordi en berørt oppgave har fått ny aktivitet.',
    );
  }

  const reverseTaskChanges = adjustment.taskChanges.map((change) => {
    const current = tasks.find((task) => task.id === change.taskId);
    if (!current || current.scheduledDate !== change.toDate) {
      throw new PlanAdjustmentError('En nyere planendring må angres først.');
    }
    return { taskId: change.taskId, fromDate: change.toDate, toDate: change.fromDate };
  });
  const reversePromptChanges = adjustment.promptChanges.map((change) => {
    const current = prompts.find((prompt) => prompt.id === change.promptId);
    if (!current || current.scheduledDate !== change.toDate) {
      throw new PlanAdjustmentError('En nyere refleksjonsendring må angres først.');
    }
    return { promptId: change.promptId, fromDate: change.toDate, toDate: change.fromDate };
  });
  const firstTaskChange = reverseTaskChanges[0];
  if (!firstTaskChange) throw new PlanAdjustmentError('Planendringen inneholder ingen oppgaver.');

  return {
    anchorTaskId: firstTaskChange.taskId,
    anchorDate: firstTaskChange.fromDate,
    newStartDate: firstTaskChange.toDate,
    taskChanges: reverseTaskChanges,
    promptChanges: reversePromptChanges,
    collisionTaskIds: [],
    planStartDateBefore: adjustment.planStartDateAfter,
    planStartDateAfter: adjustment.planStartDateBefore,
  };
}
