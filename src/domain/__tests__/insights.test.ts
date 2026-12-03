import { describe, expect, it } from 'vitest';

import { addDays, calculateInsights, createSeedBooks, generatePlan } from '..';
import type { BookmarkEvent, ReadingSession } from '..';

const NOW = '2026-07-20T12:00:00.000Z';

function session(
  id: string,
  taskId: string,
  bookId: ReadingSession['bookId'],
  date: string,
  start: number,
  end: number,
  seconds: number,
): ReadingSession {
  return {
    id,
    taskId,
    bookId,
    mode: 'normal',
    state: 'completed',
    activityDate: date,
    startedAt: `${date}T19:00:00.000Z`,
    endedAt: `${date}T19:30:00.000Z`,
    accumulatedPauseSeconds: 0,
    activeSeconds: seconds,
    startPosition: start,
    endPosition: end,
    timerHidden: false,
    createdAt: `${date}T19:00:00.000Z`,
    updatedAt: `${date}T19:30:00.000Z`,
  };
}

function bookmark(
  id: string,
  bookId: BookmarkEvent['bookId'],
  position: number,
  date: string,
): BookmarkEvent {
  return {
    id,
    bookId,
    position,
    source: 'session',
    effectiveAt: `${date}T19:30:00.000Z`,
    createdAt: `${date}T19:30:00.000Z`,
  };
}

describe('innsikt', () => {
  it('gir ingen sluttdato i fortiden og teller ikke hoppede oppgaver som neste lesestund', () => {
    const generated = generatePlan('2026-07-27', NOW);
    generated.tasks[0]!.status = 'skipped';
    const input = {
      books: createSeedBooks(NOW),
      tasks: generated.tasks,
      sessions: [],
      bookmarks: [],
      plan: generated.plan,
    };
    const firstDay = calculateInsights({ ...input, today: '2026-07-27' });
    expect(firstDay.books.find((b) => b.bookId === 'transitions')?.nextTaskDate).toBe('2026-07-28');
    const expired = calculateInsights({ ...input, today: '2026-12-01' });
    expect(expired.estimatedEndDate).toBeUndefined();
    expect(expired.books.every((b) => b.nextTaskDate === undefined)).toBe(true);
  });
  it('teller faktisk lesing i riktig planuke etter en stor datoforskyvning', () => {
    const generated = generatePlan('2026-01-05', NOW);
    const tasks = generated.tasks.map((task) => ({
      ...task,
      scheduledDate: addDays('2026-09-18', task.dayIndex),
    }));
    const first = tasks[0]!;
    const result = calculateInsights({
      books: createSeedBooks(NOW),
      tasks,
      bookmarks: [],
      sessions: [session('shifted', first.id, first.bookId, '2026-09-18', 0, 5, 480)],
      plan: { ...generated.plan, currentStartDate: '2026-09-18' },
      today: '2026-09-18',
    });
    expect(result.weeklyRhythm[0]?.activeDays).toBe(1);
    expect(result.activeDays7).toBe(1);
    expect(result.estimatedEndDate).toBe(addDays('2026-09-18', 76));
  });

  it('skiller innholdsprogresjon, registrert lesing og rytme', () => {
    const generated = generatePlan('2026-07-27', NOW);
    const books = createSeedBooks(NOW);
    const transitionTasks = generated.tasks.filter((task) => task.bookId === 'transitions');
    const wineTask = generated.tasks.find((task) => task.bookId === 'wine-route')!;
    const sessions = [
      session('s1', transitionTasks[0]!.id, 'transitions', '2026-08-01', 0, 5, 300),
      session('s2', transitionTasks[1]!.id, 'transitions', '2026-08-03', 5, 23, 600),
      session('s3', wineTask.id, 'wine-route', '2026-08-08', 0, 4, 480),
    ];
    const tasks = generated.tasks.map((task) => {
      if (task.id === transitionTasks[0]!.id || task.id === wineTask.id) {
        return { ...task, status: 'shortCompleted' as const };
      }
      if (task.id === transitionTasks[1]!.id) {
        return { ...task, status: 'completed' as const };
      }
      return task;
    });
    const last = tasks.at(-1)!;
    const shiftedTasks = tasks.map((task) =>
      task.id === last.id ? { ...task, scheduledDate: addDays(task.scheduledDate, 3) } : task,
    );
    const summary = calculateInsights({
      books,
      tasks: shiftedTasks,
      sessions,
      bookmarks: [
        bookmark('b1', 'transitions', 23, '2026-08-03'),
        bookmark('b2', 'wine-route', 4, '2026-08-08'),
        bookmark('b3', 'meditations', 2, '2026-08-08'),
      ],
      plan: generated.plan,
      today: '2026-08-09',
    });

    expect(summary.totalPagesProgress).toBe(27);
    expect(summary.totalPagesConfigured).toBe(1040);
    expect(summary.meditationsProgress).toBe(2);
    expect(summary.totalMinutes).toBe(23);
    expect(summary.sessionCount).toBe(3);
    expect(summary.shortSessionCount).toBe(2);
    expect(summary.averagePagesPerSession).toBe(9);
    expect(summary.activeDays7).toBe(2);
    expect(summary.activeDays30).toBe(3);
    expect(summary.rhythmCompleted).toBe(3);
    expect(summary.actualUnitsToDate).toBe(27);
    expect(summary.planShiftDays).toBe(3);
    expect(summary.estimatedEndDate).toBeDefined();
    expect(summary.books.find((book) => book.bookId === 'transitions')).toMatchObject({
      position: 23,
      sessionCount: 2,
      unitsReadInApp: 23,
    });
  });

  it('bruker gjeldende plan som estimat før tre økter finnes', () => {
    const generated = generatePlan('2026-07-27', NOW);
    const summary = calculateInsights({
      books: createSeedBooks(NOW),
      tasks: generated.tasks,
      sessions: [],
      bookmarks: [],
      plan: generated.plan,
      today: '2026-07-27',
    });

    expect(summary.estimatedEndDate).toBe('2026-10-11');
    expect(summary.originalEndDate).toBe('2026-10-11');
    expect(summary.rhythmEligible).toBe(1);
  });
});
