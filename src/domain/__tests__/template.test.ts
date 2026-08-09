import { describe, expect, it } from 'vitest';

import {
  CANONICAL_PLAN_TEMPLATE,
  addDays,
  buildScheduledDays,
  createSeedBooks,
  flexDayLabel,
  generatePlan,
  localDateFromInstant,
  localDateTimeToInstant,
} from '..';

const NOW = '2026-01-01T12:00:00.000Z';

describe('den kanoniske leseplanen', () => {
  it('genererer 77 kalenderdager og 90 oppgaver fra en vilkårlig mandag', () => {
    const generated = generatePlan('2026-01-05', NOW);

    expect(generated.plan.originalStartDate).toBe('2026-01-05');
    expect(CANONICAL_PLAN_TEMPLATE.durationDays).toBe(77);
    expect(generated.tasks).toHaveLength(90);
    expect(generated.tasks[0]).toMatchObject({
      bookId: 'transitions',
      originalDate: '2026-01-05',
      plannedStart: 1,
      plannedEnd: 18,
    });
    expect(generated.tasks.every((task) => task.originalDate === task.scheduledDate)).toBe(true);
    expect(addDays(generated.plan.originalStartDate, 76)).toBe('2026-03-22');
    const days = buildScheduledDays(generated.plan, generated.tasks, generated.reflectionPrompts);
    expect(days).toHaveLength(77);
    expect(days.every((day, index) => day.date === addDays('2026-01-05', index))).toBe(true);
  });

  it('beholder hele rytmen når dag 1 ikke er mandag', () => {
    const generated = generatePlan('2026-01-07', NOW);

    expect(generated.tasks).toHaveLength(90);
    expect(generated.tasks[0]?.originalDate).toBe('2026-01-07');
    expect(addDays(generated.plan.originalStartDate, generated.plan.flexDayOffsets[0] ?? -1)).toBe(
      '2026-01-11',
    );
    expect(flexDayLabel(generated.plan)).toBe('Fleksdag');
  });

  it.each([
    ['transitions', 12, 224],
    ['wine-route', 14, 288],
    ['good-enough-job', 16, 272],
    ['rest-of-day', 20, 256],
    ['meditations', 28, 28],
  ] as const)('%s har korrekt antall økter og enheter', (bookId, count, units) => {
    const tasks = CANONICAL_PLAN_TEMPLATE.tasks.filter((task) => task.bookId === bookId);
    expect(tasks).toHaveLength(count);
    expect(tasks.reduce((sum, task) => sum + task.targetUnits, 0)).toBe(units);
  });

  it('har riktige uke 1- og uke 11-avslutninger', () => {
    const weekOne = CANONICAL_PLAN_TEMPLATE.tasks.filter((task) => task.week === 1);
    expect(weekOne.map((task) => [task.bookId, task.plannedStart, task.plannedEnd])).toEqual([
      ['transitions', 1, 18],
      ['transitions', 19, 36],
      ['wine-route', 1, 24],
      ['transitions', 37, 54],
      ['wine-route', 25, 48],
      ['transitions', 55, 72],
    ]);
    expect(CANONICAL_PLAN_TEMPLATE.tasks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ bookId: 'meditations', week: 11, plannedEnd: 28 }),
        expect.objectContaining({ bookId: 'rest-of-day', week: 11, plannedEnd: 256 }),
      ]),
    );
  });

  it('har 22 refleksjonsfelt på 10 anledninger', () => {
    const reflections = CANONICAL_PLAN_TEMPLATE.prompts.filter(
      (prompt) => prompt.kind === 'reflection',
    );
    expect(reflections).toHaveLength(22);
    expect(new Set(reflections.map((prompt) => prompt.groupId)).size).toBe(10);
    expect(CANONICAL_PLAN_TEMPLATE.prompts).toHaveLength(22);
  });

  it('seeder fire sidebøker med 1040 sider og 28 dagstekster', () => {
    const books = createSeedBooks(NOW);
    expect(
      books.filter((book) => book.unit === 'page').reduce((sum, book) => sum + book.totalUnits, 0),
    ).toBe(1040);
    expect(books.find((book) => book.id === 'meditations')?.totalUnits).toBe(28);
    expect(books.every((book) => book.personalNotes === '')).toBe(true);
  });
});

describe('kalenderdatoer i Europe/Oslo', () => {
  it('beholder kalenderdager over vårens sommertidsskifte', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(localDateTimeToInstant('2026-03-29', '08:00')).toBe('2026-03-29T06:00:00.000Z');
  });

  it('beholder kalenderdager over høstens sommertidsskifte', () => {
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(localDateTimeToInstant('2026-10-25', '08:00')).toBe('2026-10-25T07:00:00.000Z');
  });

  it('finner Oslo-datoen rundt UTC-midnatt', () => {
    expect(localDateFromInstant('2026-01-01T23:30:00.000Z')).toBe('2026-01-02');
    expect(localDateFromInstant('2026-07-01T22:30:00.000Z')).toBe('2026-07-02');
  });
});
