import { describe, expect, it } from 'vitest';

import {
  PlanAdjustmentError,
  applyPlanAdjustmentPreview,
  createSeedBooks,
  generateContinuationTasks,
  generatePlan,
  getFlexDay,
  previewPlanReflow,
  previewSingleTaskMove,
  previewUndoAdjustment,
} from '..';
import type { ReflectionEntry, TaskEvent } from '..';

const NOW = '2026-01-01T12:00:00.000Z';

describe('fleksdag', () => {
  it('foreslår maksimalt én eldre, ufullført oppgave fra samme planuke', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const result = getFlexDay(generated.plan, generated.tasks, '2026-01-09');

    expect(result.isFlexDay).toBe(true);
    expect(result.suggestion?.originalDate).toBe('2026-01-05');
    expect(result.week).toBe(1);
  });

  it('er fri når alle tidligere oppgaver i uken er rytmemessig gjennomført', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const tasks = generated.tasks.map((task) =>
      task.week === 1 && task.scheduledDate < '2026-01-09'
        ? { ...task, status: 'shortCompleted' as const }
        : task,
    );

    expect(getFlexDay(generated.plan, tasks, '2026-01-09')).toMatchObject({
      isFlexDay: true,
      suggestion: undefined,
      isFree: true,
    });
  });
});

describe('skånsom omplanlegging', () => {
  it('flytter bare ufullførte oppgaver etter original rytme og lar besvart refleksjon stå', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const firstTwoIds = generated.tasks.slice(0, 2).map((task) => task.id);
    const tasks = generated.tasks.map((task, index) =>
      index === 0
        ? { ...task, status: 'completed' as const }
        : index === 1
          ? { ...task, status: 'shortCompleted' as const }
          : task,
    );
    const weekOnePrompt = generated.reflectionPrompts.find(
      (prompt) => prompt.groupId === 'week-01',
    )!;
    const entry: ReflectionEntry = {
      id: 'entry-1',
      promptId: weekOnePrompt.id,
      value: 'Et svar',
      writtenDate: weekOnePrompt.scheduledDate,
      hiddenFromToday: false,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const preview = previewPlanReflow(tasks, generated.reflectionPrompts, [entry], '2026-01-12');
    expect(preview.anchorTaskId).toBe(tasks[2]?.id);
    expect(preview.taskChanges.some((change) => firstTwoIds.includes(change.taskId))).toBe(false);
    expect(preview.promptChanges.some((change) => change.promptId === weekOnePrompt.id)).toBe(
      false,
    );

    const applied = applyPlanAdjustmentPreview(tasks, generated.reflectionPrompts, preview, {
      now: '2026-01-08T12:00:00.000Z',
      id: 'adjustment-1',
    });
    expect(applied.tasks[0]?.scheduledDate).toBe('2026-01-05');
    expect(applied.tasks[1]?.scheduledDate).toBe('2026-01-06');
    expect(applied.tasks.find((task) => task.id === preview.anchorTaskId)?.scheduledDate).toBe(
      '2026-01-12',
    );
    expect(applied.tasks.find((task) => task.id === preview.anchorTaskId)?.status).toBe(
      'notStarted',
    );

    const weekEightTasks = applied.tasks.filter(
      (task) => task.week === 8 && task.dayIndex % 7 === 0,
    );
    expect(new Set(weekEightTasks.map((task) => task.scheduledDate)).size).toBe(1);
  });

  it('kan angres når ingen berørt oppgave har fått aktivitet', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const preview = previewPlanReflow(
      generated.tasks,
      generated.reflectionPrompts,
      [],
      '2026-01-12',
    );
    const applied = applyPlanAdjustmentPreview(
      generated.tasks,
      generated.reflectionPrompts,
      preview,
      {
        now: '2026-01-02T12:00:00.000Z',
        id: 'adjustment-1',
        planStartDateBefore: '2026-01-05',
        planStartDateAfter: '2026-01-12',
      },
    );
    const undo = previewUndoAdjustment(applied.adjustment, applied.tasks, applied.prompts, [], []);
    const restored = applyPlanAdjustmentPreview(applied.tasks, applied.prompts, undo, {
      type: 'undo',
      inverseOf: applied.adjustment.id,
      now: '2026-01-02T12:01:00.000Z',
    });

    expect(restored.tasks.map((task) => task.scheduledDate)).toEqual(
      generated.tasks.map((task) => task.scheduledDate),
    );
    expect(restored.adjustment).toMatchObject({
      planStartDateBefore: '2026-01-12',
      planStartDateAfter: '2026-01-05',
    });
  });

  it('avviser angre etter ny aktivitet på en berørt oppgave', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const preview = previewPlanReflow(
      generated.tasks,
      generated.reflectionPrompts,
      [],
      '2026-01-12',
    );
    const applied = applyPlanAdjustmentPreview(
      generated.tasks,
      generated.reflectionPrompts,
      preview,
      { now: '2026-01-02T12:00:00.000Z', id: 'adjustment-1' },
    );
    const event: TaskEvent = {
      id: 'event-1',
      taskId: preview.anchorTaskId,
      date: '2026-01-12',
      type: 'started',
      createdAt: '2026-01-02T13:00:00.000Z',
    };

    expect(() =>
      previewUndoAdjustment(applied.adjustment, applied.tasks, applied.prompts, [], [event]),
    ).toThrow(PlanAdjustmentError);
  });

  it('varsler om kollisjon før enkeltflytting', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const restTasks = generated.tasks.filter((task) => task.bookId === 'rest-of-day');
    const monday = restTasks[0]!;
    const tuesday = restTasks[1]!;
    const preview = previewSingleTaskMove(
      generated.tasks,
      monday.id,
      tuesday.scheduledDate,
      '2026-01-05',
    );
    expect(preview.collisionTaskIds).toContain(tuesday.id);
  });
});

describe('fortsettelsesoppgaver', () => {
  it('bruker ledige dager, siste normale mål og genereres idempotent', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const books = createSeedBooks(NOW);
    const transitions = books.find((book) => book.id === 'transitions')!;
    const usedTasks = generated.tasks.map((task) =>
      task.bookId === 'transitions' ? { ...task, status: 'shortCompleted' as const } : task,
    );
    const continuation = generateContinuationTasks({
      book: transitions,
      books,
      tasks: usedTasks,
      plan: generated.plan,
      bookmark: 200,
      asOfDate: '2026-01-25',
      now: '2026-01-25T22:00:00.000Z',
    });

    expect(continuation).toHaveLength(2);
    expect(continuation.map((task) => task.targetUnits)).toEqual([20, 4]);
    expect(continuation.map((task) => task.scheduledDate)).toEqual(['2026-01-30', '2026-02-06']);
    expect(
      generateContinuationTasks({
        book: transitions,
        books,
        tasks: [...usedTasks, ...continuation],
        plan: generated.plan,
        bookmark: 200,
        asOfDate: '2026-01-25',
      }),
    ).toEqual([]);
  });
});
