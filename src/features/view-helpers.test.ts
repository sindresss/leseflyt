import { describe, expect, it } from 'vitest';
import { addDays, createDefaultSettings, createSeedBooks, generatePlan } from '../domain';
import type { AppSnapshot, PlanAdjustment } from '../domain/types';
import {
  flexDateForWeek,
  formatDate,
  formatProgressPercent,
  getGreeting,
  projectedTaskRanges,
  planRangeLabel,
  upcomingReading,
} from './view-helpers';

const NOW = '2026-01-01T10:00:00.000Z';

it('lar samme øyeblikk gi riktig hilsen i den valgte tidssonen', () => {
  expect(getGreeting('Europe/Oslo', new Date(NOW))).toBe('God formiddag');
  expect(getGreeting('America/Los_Angeles', new Date(NOW))).toBe('God morgen');
});

function snapshotWith(adjustments: PlanAdjustment[]): AppSnapshot {
  const generated = generatePlan('2026-01-05', NOW);
  return {
    settings: createDefaultSettings('2026-01-05', NOW),
    books: createSeedBooks(NOW),
    plan: generated.plan,
    tasks: generated.tasks,
    sessions: [],
    bookmarks: [],
    taskEvents: [],
    reflectionPrompts: generated.reflectionPrompts,
    reflectionEntries: [],
    planAdjustments: adjustments,
  };
}

describe('neste lesestund', () => {
  it('velger flyttede oppgaver, men verken hoppet over, fortid eller en ferdig bok', () => {
    const snapshot = snapshotWith([]);
    const book = snapshot.books.find((b) => b.id === 'transitions')!;
    const list = snapshot.tasks.filter((t) => t.bookId === book.id);
    list[0]!.status = 'partial';
    list[1]!.status = 'skipped';
    list[2]!.status = 'moved';
    expect(upcomingReading(snapshot, list[1]!.scheduledDate, book.id)[0]?.id).toBe(list[2]!.id);
    book.initialPosition = book.totalUnits;
    expect(upcomingReading(snapshot, list[0]!.scheduledDate, book.id)).toEqual([]);
  });
});

describe('fleksdato i gjeldende plan', () => {
  it('flytter også fleksdagen når alle tidligere oppgaver i uken er fullført', () => {
    const snapshot = snapshotWith([]);
    const task = snapshot.tasks.find((task) => task.dayIndex === 5)!;
    snapshot.planAdjustments = [
      {
        id: 'new-start',
        type: 'reflow',
        createdAt: NOW,
        anchorDate: task.originalDate,
        newStartDate: '2026-09-18',
        planStartDateBefore: '2026-01-05',
        planStartDateAfter: '2026-09-18',
        taskChanges: [{ taskId: task.id, fromDate: task.originalDate, toDate: '2026-09-23' }],
        promptChanges: [],
      },
    ];
    expect(flexDateForWeek(snapshot, 1)).toBe('2026-09-22');
    expect(flexDateForWeek(snapshot, 1, 'original')).toBe('2026-01-09');
  });

  it('flyttes ikke av en enkeltflyttet oppgave', () => {
    const snapshot = snapshotWith([]);
    const task = snapshot.tasks.find((candidate) => candidate.week === 1)!;
    snapshot.planAdjustments = [
      {
        id: 'single-move',
        type: 'single',
        createdAt: NOW,
        anchorDate: task.originalDate,
        newStartDate: addDays(task.originalDate, 2),
        taskChanges: [
          {
            taskId: task.id,
            fromDate: task.originalDate,
            toDate: addDays(task.originalDate, 2),
          },
        ],
        promptChanges: [],
      },
    ];

    expect(flexDateForWeek(snapshot, 1)).toBe('2026-01-09');
  });

  it('følger en bulkjustering og dens inverse angre-diff', () => {
    const snapshot = snapshotWith([]);
    const task = snapshot.tasks.find((candidate) => candidate.week === 1)!;
    const shiftedDate = addDays(task.originalDate, 2);
    const reflow: PlanAdjustment = {
      id: 'reflow',
      type: 'reflow',
      createdAt: NOW,
      anchorDate: task.originalDate,
      newStartDate: shiftedDate,
      taskChanges: [{ taskId: task.id, fromDate: task.originalDate, toDate: shiftedDate }],
      promptChanges: [],
    };
    snapshot.planAdjustments = [reflow];
    expect(flexDateForWeek(snapshot, 1)).toBe('2026-01-11');

    snapshot.planAdjustments.push({
      id: 'undo',
      type: 'undo',
      inverseOf: reflow.id,
      createdAt: '2026-01-01T10:01:00.000Z',
      anchorDate: shiftedDate,
      newStartDate: task.originalDate,
      taskChanges: [{ taskId: task.id, fromDate: shiftedDate, toDate: task.originalDate }],
      promptChanges: [],
    });
    expect(flexDateForWeek(snapshot, 1)).toBe('2026-01-09');
  });
});

describe('projiserte oppgaveintervaller', () => {
  it('lar en gammel eller hoppet økt stå uten å forskuttere sider i neste økt', () => {
    const snapshot = snapshotWith([]);
    const book = snapshot.books.find((b) => b.id === 'transitions')!;
    book.initialPosition = 223;
    const tasks = snapshot.tasks.filter((task) => task.bookId === book.id);
    tasks[0]!.status = 'partial';
    tasks[1]!.status = 'skipped';
    const ranges = projectedTaskRanges(snapshot, tasks[1]!.scheduledDate);
    expect(ranges.has(tasks[0]!.id)).toBe(false);
    expect(ranges.has(tasks[1]!.id)).toBe(false);
    expect(planRangeLabel(snapshot, tasks[2]!, 'current', ranges.get(tasks[2]!.id))).toBe(
      'Side 224',
    );
    expect(planRangeLabel(snapshot, tasks[3]!, 'current', ranges.get(tasks[3]!.id))).toBe(
      'Utgår hvis boken er ferdig',
    );
    expect(planRangeLabel(snapshot, tasks[0]!, 'original')).toBe('Side 1–18');
  });
  it('viser faktiske sider på korte økter i gjeldende plan, og malens mål i originalplanen', () => {
    const snapshot = snapshotWith([]);
    const task = snapshot.tasks[0]!;
    task.status = 'shortCompleted';
    snapshot.sessions.push({
      id: 'session:short',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'short',
      state: 'completed',
      activityDate: task.scheduledDate,
      startedAt: NOW,
      endedAt: NOW,
      activeSeconds: 480,
      accumulatedPauseSeconds: 0,
      startPosition: 40,
      endPosition: 45,
      timerHidden: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(planRangeLabel(snapshot, task, 'current')).toBe('Side 41–45');
    expect(planRangeLabel(snapshot, task, 'original')).toBe('Side 1–18');
  });
  it('starter etter faktisk bokmerke og overlapper ikke fremtidige oppgaver', () => {
    const snapshot = snapshotWith([]);
    const book = snapshot.books.find((candidate) => candidate.id === 'transitions')!;
    book.initialPosition = 10;
    const tasks = snapshot.tasks
      .filter((task) => task.bookId === book.id)
      .sort((left, right) => left.scheduledDate.localeCompare(right.scheduledDate));
    const ranges = projectedTaskRanges(snapshot, tasks[0]!.scheduledDate);
    const first = ranges.get(tasks[0]!.id)!;
    const second = ranges.get(tasks[1]!.id)!;

    expect(first.start).toBe(11);
    expect(second.start).toBe(first.end + 1);
  });
});

describe('prosentvis bokprogresjon', () => {
  it.each([
    [0, 224, '0 %'],
    [1, 224, '<1 %'],
    [18, 224, '8 %'],
    [223, 224, '99 %'],
    [224, 224, '100 %'],
  ])('formaterer %s av %s som %s', (position, total, expected) => {
    expect(formatProgressPercent(position, total)).toBe(expected);
  });
});

describe('norske kalenderdatoer', () => {
  it.each([
    ['2026-03-30', 'mandag', 'Mandag'],
    ['2026-03-31', 'tirsdag', 'Tirsdag'],
    ['2026-04-01', 'onsdag', 'Onsdag'],
    ['2026-04-02', 'torsdag', 'Torsdag'],
    ['2026-04-03', 'fredag', 'Fredag'],
    ['2026-04-04', 'lørdag', 'Lørdag'],
    ['2026-04-05', 'søndag', 'Søndag'],
  ])('skiller setning og frittstående etikett for %s', (date, inline, standalone) => {
    expect(formatDate(date, 'EEEE', 'inline')).toBe(inline);
    expect(formatDate(date, 'EEEE')).toBe(standalone);
  });

  it.each(['2026-03-29', '2026-10-25'])(
    'beholder kalenderdatoen gjennom sommertidsskiftet %s',
    (date) => {
      expect(formatDate(date, 'yyyy-MM-dd', 'inline')).toBe(date);
    },
  );
});
