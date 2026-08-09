import { describe, expect, it } from 'vitest';

import { generatePlan } from '../domain/plan';
import { createDefaultSettings, createSeedBooks } from '../domain/seed';
import type { AppSnapshot, BookmarkEvent, ReadingSession, ReflectionEntry } from '../domain/types';
import {
  BackupValidationError,
  createBackupPayload,
  exportPlanIcs,
  exportReflectionsMarkdown,
  exportSessionsCsv,
  parseBackupJson,
  validateBackupPayload,
} from './backup';
import { LocalDateSchema, ReadingSessionSchema } from './schemas';

const NOW = '2026-08-09T10:00:00.000Z';

function createSnapshot(): AppSnapshot {
  const books = createSeedBooks(NOW);
  const settings = createDefaultSettings('2026-08-10', NOW);
  const { plan, tasks, reflectionPrompts } = generatePlan('2026-08-10', NOW);
  const bookmarks: BookmarkEvent[] = books.map((book) => ({
    id: `bookmark:initial:${book.id}`,
    bookId: book.id,
    position: 0,
    source: 'initial',
    effectiveAt: NOW,
    createdAt: NOW,
  }));
  return {
    settings,
    books,
    plan,
    tasks,
    sessions: [],
    bookmarks,
    taskEvents: [],
    reflectionPrompts,
    reflectionEntries: [],
    planAdjustments: [],
  };
}

describe('backupvalidering', () => {
  it('godtar en komplett rundtur og avviser fremtidig skjemaversjon', () => {
    const backup = createBackupPayload(createSnapshot(), '1.2.3', NOW);
    const parsed = parseBackupJson(JSON.stringify(backup));
    expect(parsed.payload).toEqual(backup);
    expect(parsed.summary).toMatchObject({ books: 5, tasks: 90, appVersion: '1.2.3' });

    expect(() => validateBackupPayload({ ...backup, schemaVersion: 2 })).toThrow(
      BackupValidationError,
    );
  });

  it('avviser ugyldige kalenderdatoer, duplikater og brutte referanser', () => {
    expect(LocalDateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(LocalDateSchema.safeParse('2028-02-29').success).toBe(true);

    const duplicate = createBackupPayload(createSnapshot(), '1.0.0', NOW);
    duplicate.sessions = [];
    duplicate.tasks = [...duplicate.tasks, duplicate.tasks[0]!];
    expect(() => validateBackupPayload(duplicate)).toThrow(/duplikat/i);

    const broken = createBackupPayload(createSnapshot(), '1.0.0', NOW);
    broken.reflectionEntries.push({
      id: 'reflection:missing',
      promptId: 'prompt:missing',
      value: 'Svar',
      writtenDate: '2026-08-10',
      hiddenFromToday: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(() => validateBackupPayload(broken)).toThrow(/prompt/i);
  });

  it('avviser endret kanonisk plan og fullført økt uten koblet historikk', () => {
    const changedPlan = createBackupPayload(createSnapshot(), '1.0.0', NOW);
    changedPlan.tasks[0]!.targetUnits += 1;
    expect(() => validateBackupPayload(changedPlan)).toThrow(/kanonisk oppgave/i);

    const orphanedSession = createBackupPayload(createSnapshot(), '1.0.0', NOW);
    const task = orphanedSession.tasks[0]!;
    orphanedSession.sessions.push({
      id: 'session:orphaned',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'manual',
      state: 'completed',
      activityDate: '2026-08-10',
      startedAt: '2026-08-10T18:00:00.000Z',
      endedAt: '2026-08-10T18:10:00.000Z',
      accumulatedPauseSeconds: 0,
      activeSeconds: 600,
      startPosition: 0,
      endPosition: 5,
      timerHidden: true,
      createdAt: '2026-08-10T18:10:00.000Z',
      updatedAt: '2026-08-10T18:10:00.000Z',
    });
    expect(() => validateBackupPayload(orphanedSession)).toThrow(/bokmerke eller status/i);
  });

  it('validerer tilstandsinvariantene for aktive og fullførte økter', () => {
    const snapshot = createSnapshot();
    const task = snapshot.tasks[0]!;
    const active: ReadingSession = {
      id: 'session:1',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'normal',
      state: 'active',
      activityDate: '2026-08-10',
      startedAt: '2026-08-10T18:00:00.000Z',
      accumulatedPauseSeconds: 0,
      startPosition: 0,
      timerHidden: false,
      createdAt: '2026-08-10T18:00:00.000Z',
      updatedAt: '2026-08-10T18:00:00.000Z',
    };
    expect(ReadingSessionSchema.safeParse(active).success).toBe(true);
    expect(
      ReadingSessionSchema.safeParse({ ...active, state: 'completed', endedAt: NOW }).success,
    ).toBe(false);
  });
});

describe('eksportformatene', () => {
  it('CSV-escaper semikolon, anførselstegn og linjeskift', () => {
    const snapshot = createSnapshot();
    const task = snapshot.tasks[0]!;
    snapshot.sessions.push({
      id: 'session:csv',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'manual',
      state: 'completed',
      activityDate: '2026-08-10',
      startedAt: '2026-08-10T18:00:00.000Z',
      endedAt: '2026-08-10T18:12:00.000Z',
      accumulatedPauseSeconds: 0,
      activeSeconds: 720,
      startPosition: 0,
      endPosition: 7,
      note: 'A; "sitat"\nny linje',
      timerHidden: true,
      createdAt: '2026-08-10T18:12:00.000Z',
      updatedAt: '2026-08-10T18:12:00.000Z',
    });

    const csv = exportSessionsCsv(snapshot);
    expect(csv).toContain('"Dato";"Bok";"Startposisjon"');
    expect(csv).toContain('"A; ""sitat""\nny linje"');
    expect(csv).toContain('"7";"12";"Manuell"');
  });

  it('Markdown sorterer skrevne refleksjoner og utelater tomme utkast', () => {
    const snapshot = createSnapshot();
    const [firstPrompt, secondPrompt] = snapshot.reflectionPrompts;
    expect(firstPrompt).toBeDefined();
    expect(secondPrompt).toBeDefined();
    const entries: ReflectionEntry[] = [
      {
        id: 'reflection:later',
        promptId: secondPrompt!.id,
        value: 'Senere svar',
        writtenDate: '2026-08-20',
        hiddenFromToday: false,
        createdAt: '2026-08-20T10:00:00.000Z',
        updatedAt: '2026-08-20T10:00:00.000Z',
      },
      {
        id: 'reflection:first',
        promptId: firstPrompt!.id,
        value: 'Første svar',
        writtenDate: '2026-08-12',
        hiddenFromToday: false,
        createdAt: '2026-08-12T10:00:00.000Z',
        updatedAt: '2026-08-12T10:00:00.000Z',
      },
      {
        id: 'reflection:empty',
        promptId: snapshot.reflectionPrompts[2]!.id,
        value: '  ',
        writtenDate: '2026-08-11',
        hiddenFromToday: false,
        createdAt: '2026-08-11T10:00:00.000Z',
        updatedAt: '2026-08-11T10:00:00.000Z',
      },
    ];
    snapshot.reflectionEntries = entries;

    const markdown = exportReflectionsMarkdown(snapshot);
    expect(markdown.indexOf('Første svar')).toBeLessThan(markdown.indexOf('Senere svar'));
    expect(markdown).not.toContain('reflection:empty');
  });

  it('ICS bruker stabile UID-er, lokale lesetider og inneholder ingen private tekster', () => {
    const snapshot = createSnapshot();
    snapshot.settings.preferredMorningTime = '07:45';
    snapshot.settings.preferredEveningTime = '20:30';
    snapshot.settings.preferredDurationMinutes = 25;
    snapshot.books[0]!.personalNotes = 'HEMMELIG BOKNOTAT';
    snapshot.reflectionEntries = [
      {
        id: 'reflection:private',
        promptId: snapshot.reflectionPrompts[0]!.id,
        value: 'HEMMELIG REFLEKSJON',
        writtenDate: '2026-08-12',
        hiddenFromToday: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];

    const ics = exportPlanIcs(snapshot, NOW);
    const firstTask = snapshot.tasks[0]!;
    expect(ics).toContain(`UID:${firstTask.id}@leseflyt.local`);
    expect(ics).toContain('X-WR-TIMEZONE:Europe/Oslo');
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('TZID:Europe/Oslo');
    expect(ics).toContain('TZOFFSETFROM:+0100');
    expect(ics).toContain('TZOFFSETTO:+0200');
    expect(ics).toContain('DTSTART;TZID=Europe/Oslo:20260810T203000');
    expect(ics).toContain('DURATION:PT25M');
    expect(ics).not.toContain('HEMMELIG BOKNOTAT');
    expect(ics).not.toContain('HEMMELIG REFLEKSJON');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(
      ics
        .split('\r\n')
        .filter(Boolean)
        .every((line) => new TextEncoder().encode(line).length <= 75),
    ).toBe(true);
  });

  it('normaliserer et ikke-eksisterende klokkeslett ved vårens sommertidshopp', () => {
    const snapshot = createSnapshot();
    snapshot.tasks = [{ ...snapshot.tasks[0]!, scheduledDate: '2026-03-29' }];
    snapshot.settings.preferredEveningTime = '02:30';

    const ics = exportPlanIcs(snapshot, NOW);
    expect(ics).toContain('DTSTART;TZID=Europe/Oslo:20260329T033000');
  });
});
