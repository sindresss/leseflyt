import { describe, expect, it } from 'vitest';

import {
  calculateActiveSeconds,
  classifySessionResult,
  createSeedBooks,
  currentBookmark,
  dynamicRange,
  generatePlan,
  markFinishedBookTasksUnneeded,
  projectDynamicRanges,
} from '..';
import type { BookmarkEvent, ReadingSession } from '..';

const NOW = '2026-01-01T12:00:00.000Z';
const books = createSeedBooks(NOW);
const transitions = books.find((book) => book.id === 'transitions')!;
const generated = generatePlan('2026-01-05', NOW);
const firstTask = generated.tasks.find((task) => task.bookId === 'transitions')!;

function bookmark(
  position: number,
  effectiveAt: string,
  id = `bookmark-${position}`,
): BookmarkEvent {
  return {
    id,
    bookId: 'transitions',
    position,
    source: 'session',
    effectiveAt,
    createdAt: effectiveAt,
  };
}

describe('bokmerker og dynamiske intervaller', () => {
  it('bruker siste bokmerke, også når en manuell korreksjon går bakover', () => {
    expect(
      currentBookmark(transitions, [
        bookmark(18, '2026-01-05T21:30:00.000Z'),
        bookmark(12, '2026-01-06T09:00:00.000Z'),
      ]),
    ).toBe(12);
  });

  it('starter neste intervall rett etter faktisk bokmerke uten å doble målet', () => {
    expect(dynamicRange(firstTask, transitions, 7)).toEqual({
      start: 8,
      end: 25,
      targetUnits: 18,
      finished: false,
    });
  });

  it('projiserer flere fremtidige økter uten overlapp eller hull', () => {
    const next = generated.tasks.filter((task) => task.bookId === 'transitions').slice(0, 3);
    expect(projectDynamicRanges(next, transitions, 7).map((item) => item.range)).toEqual([
      { start: 8, end: 25, targetUnits: 18, finished: false },
      { start: 26, end: 43, targetUnits: 18, finished: false },
      { start: 44, end: 61, targetUnits: 18, finished: false },
    ]);
  });

  it('stopper ved bokslutt og markerer senere intervaller som ferdige', () => {
    expect(dynamicRange(firstTask, transitions, 220)).toEqual({
      start: 221,
      end: 224,
      targetUnits: 4,
      finished: false,
    });
    expect(dynamicRange(firstTask, transitions, 224).finished).toBe(true);
  });
});

describe('klassifisering av økter', () => {
  it('skiller nøyaktig mellom fire og fem sider', () => {
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 0,
        endPosition: 4,
        activeSeconds: 120,
      }),
    ).toBe('partial');
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 0,
        endPosition: 5,
        activeSeconds: 120,
      }),
    ).toBe('shortCompleted');
  });

  it('skiller nøyaktig mellom 7:59 og 8:00 minutter', () => {
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 0,
        endPosition: 1,
        activeSeconds: 479,
      }),
    ).toBe('partial');
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 0,
        endPosition: 1,
        activeSeconds: 480,
      }),
    ).toBe('shortCompleted');
  });

  it('klassifiserer fullt dynamisk mål og bokslutt som gjennomført', () => {
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 7,
        endPosition: 25,
        activeSeconds: 60,
      }),
    ).toBe('completed');
    expect(
      classifySessionResult({
        task: firstTask,
        book: transitions,
        startPosition: 220,
        endPosition: 224,
        activeSeconds: 60,
      }),
    ).toBe('completed');
  });

  it('beregner aktiv tid fra tidsstempler og pause, ikke fra UI-ticks', () => {
    const session: ReadingSession = {
      id: 'session-1',
      taskId: firstTask.id,
      bookId: 'transitions',
      mode: 'normal',
      state: 'paused',
      activityDate: '2026-01-05',
      startedAt: '2026-01-05T20:00:00.000Z',
      pausedAt: '2026-01-05T20:09:00.000Z',
      accumulatedPauseSeconds: 60,
      startPosition: 0,
      timerHidden: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(calculateActiveSeconds(session, '2026-01-05T20:10:00.000Z')).toBe(480);
  });
});

describe('tidlig bokfullføring', () => {
  it('beholder historiske gjennomføringer og markerer resten som ikke nødvendig', () => {
    const firstCompleted = { ...firstTask, status: 'completed' as const };
    const tasks = [
      firstCompleted,
      ...generated.tasks.filter(
        (task) => task.bookId === 'transitions' && task.id !== firstCompleted.id,
      ),
    ];
    const updated = markFinishedBookTasksUnneeded(
      tasks,
      books,
      [bookmark(224, '2026-01-06T22:00:00.000Z')],
      '2026-01-06T22:00:01.000Z',
    );
    expect(updated.find((task) => task.id === firstCompleted.id)?.status).toBe('completed');
    expect(
      updated
        .filter((task) => task.bookId === 'transitions' && task.id !== firstCompleted.id)
        .every((task) => task.status === 'unneeded'),
    ).toBe(true);
  });
});
