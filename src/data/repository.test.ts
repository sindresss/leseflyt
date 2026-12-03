import { addDays } from '../domain/dates';
import { previewSingleTaskMove, previewPlanStartDateChange } from '../domain/adjustments';
import type { Instant } from '../domain/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupValidationError } from './backup';
import { createDexieRepository, type DexieAppRepository } from './repository';

const INITIAL_NOW = '2026-08-09T10:00:00.000Z';

function uniqueDatabaseName(): string {
  return `leseflyt-test-${crypto.randomUUID()}`;
}

describe('DexieAppRepository', () => {
  let repository: DexieAppRepository;
  let idCounter: number;

  beforeEach(() => {
    idCounter = 0;
    repository = createDexieRepository({
      databaseName: uniqueDatabaseName(),
      appVersion: 'test-version',
      idFactory: (prefix) => `${prefix}:test-${++idCounter}`,
    });
  });

  afterEach(async () => {
    await repository.database.delete();
  });

  it('initialiserer den kanoniske planen idempotent', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const first = await repository.getSnapshot();

    expect(first.settings.planStartDate).toBe('2026-08-10');
    expect(first.books).toHaveLength(5);
    expect(first.tasks).toHaveLength(90);
    expect(first.reflectionPrompts).toHaveLength(22);
    expect(first.bookmarks).toHaveLength(5);

    await repository.initialize({ planStartDate: '2030-01-01', now: '2030-01-01T00:00:00.000Z' });
    const second = await repository.getSnapshot();
    expect(second.settings).toEqual(first.settings);
    expect(second.plan).toEqual(first.plan);
    expect(second.tasks).toEqual(first.tasks);
  });

  it('regenererer hele planen og startbokmerkene atomisk ved fullført onboarding', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });

    const snapshot = await repository.completeOnboarding({
      startDate: '2026-08-12',
      settingsPatch: {
        name: 'Ada',
        preferredEveningTime: '20:45',
        preferredDurationMinutes: 24,
      },
      bookPositions: { transitions: 31, meditations: 2 },
      now: '2026-08-09T11:00:00.000Z',
    });

    expect(snapshot.settings).toMatchObject({
      name: 'Ada',
      planStartDate: '2026-08-12',
      onboardingCompleted: true,
      onboardingStep: 4,
    });
    expect(snapshot.plan.originalStartDate).toBe('2026-08-12');
    expect(snapshot.tasks[0]?.originalDate).toBe('2026-08-12');
    expect(await repository.getCurrentBookmark('transitions')).toBe(31);
    expect(await repository.getCurrentBookmark('meditations')).toBe(2);
  });

  it('bevarer én aktiv økt på tvers av en ny repository-instans', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0];
    expect(task).toBeDefined();
    const session = await repository.startSession({
      taskId: task!.id,
      mode: 'normal',
      id: 'session:stable',
      now: '2026-08-10T19:00:00.000Z',
    });
    await repository.setTimerHidden(session.id, true, '2026-08-10T19:01:00.000Z');

    const secondConnection = createDexieRepository({
      databaseName: repository.database.name,
    });
    const restored = await secondConnection.getActiveSession();
    expect(restored).toMatchObject({ id: session.id, state: 'active', timerHidden: true });

    const otherTask = (await secondConnection.getSnapshot()).tasks[1];
    await expect(
      secondConnection.startSession({
        taskId: otherTask!.id,
        mode: 'normal',
        now: '2026-08-10T19:02:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'ACTIVE_SESSION_EXISTS' });
    secondConnection.close();
  });

  it.each([5, 18])(
    'avviser ny registrering fra en gammel lenke etter %s sider',
    async (endPosition) => {
      await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
      const task = (await repository.getSnapshot()).tasks[0]!;
      await repository.recordManualSession({
        taskId: task.id,
        endPosition,
        minutes: 1,
        now: '2026-08-10T19:00:00.000Z',
      });
      const before = await repository.getSnapshot();
      await expect(
        repository.startSession({ taskId: task.id, mode: 'short' }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(
        repository.recordManualSession({
          taskId: task.id,
          endPosition: endPosition + 1,
          minutes: 1,
        }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      expect(await repository.getSnapshot()).toEqual(before);
    },
  );

  it('lar en delvis eller utsatt fleksoppgave fortsette på neste uleste side', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    await repository.recordManualSession({
      taskId: task.id,
      endPosition: 3,
      minutes: 1,
      now: '2026-08-10T19:00:00.000Z',
    });
    await repository.skipTask(task.id, task.scheduledDate, '2026-08-10T19:01:00.000Z');
    const open = await repository.startSession({
      taskId: task.id,
      mode: 'short',
      now: '2026-08-14T18:00:00.000Z',
    });
    expect(open.startPosition).toBe(3);
    await repository.pauseSession(open.id, '2026-08-14T18:01:00.000Z');
    expect(await repository.startSession({ taskId: task.id, mode: 'short' })).toMatchObject({
      id: open.id,
      state: 'paused',
    });
    await expect(repository.skipTask(task.id)).rejects.toMatchObject({
      code: 'ACTIVE_SESSION_EXISTS',
    });
    await expect(
      repository.recordManualSession({ taskId: task.id, endPosition: 4, minutes: 1 }),
    ).rejects.toMatchObject({ code: 'ACTIVE_SESSION_EXISTS' });
  });

  it('markerer bøker fullført ved oppsett og reparerer gamle urørte rader ved neste åpning', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const setup = await repository.completeOnboarding({
      startDate: '2026-08-10',
      bookPositions: { transitions: 224 },
      now: INITIAL_NOW,
    });
    const tasks = setup.tasks.filter((t) => t.bookId === 'transitions');
    expect(tasks).toHaveLength(12);
    expect(tasks.every((t) => t.status === 'unneeded')).toBe(true);
    await repository.database.tasks.update(tasks[0]!.id, { status: 'notStarted' });
    await expect(
      repository.startSession({ taskId: tasks[0]!.id, mode: 'short' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    const another = createDexieRepository({ databaseName: repository.database.name });
    try {
      await another.initialize();
      expect((await another.getSnapshot()).tasks.find((t) => t.id === tasks[0]!.id)?.status).toBe(
        'unneeded',
      );
    } finally {
      another.close();
    }
  });

  it('lagrer bok og bokmerke samlet, og lar ikke en rettelse overskrive en åpen økt', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    const earlier = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 1,
      minutes: 1,
      now: '2026-08-10T17:00:00.000Z',
    });
    const session = await repository.startSession({
      taskId: task.id,
      mode: 'normal',
      now: '2026-08-10T18:00:00.000Z',
    });
    await repository.pauseSession(session.id, '2026-08-10T18:01:00.000Z');
    const before = await repository.getSnapshot();
    await expect(
      repository.updateBook(task.bookId, { shortTitle: 'Ny tittel', bookmarkPosition: 3 }),
    ).rejects.toMatchObject({ code: 'ACTIVE_SESSION_EXISTS' });
    await expect(repository.correctBookmark(task.bookId, 3)).rejects.toMatchObject({
      code: 'ACTIVE_SESSION_EXISTS',
    });
    await expect(repository.deleteSession(earlier.session.id)).rejects.toMatchObject({
      code: 'ACTIVE_SESSION_EXISTS',
    });
    await expect(
      repository.editSession(earlier.session.id, { endPosition: 2 }),
    ).rejects.toMatchObject({ code: 'ACTIVE_SESSION_EXISTS' });
    await expect(repository.deleteSession(session.id)).rejects.toMatchObject({
      code: 'INVALID_SESSION_STATE',
    });
    expect(await repository.getSnapshot()).toEqual(before);
    await repository.updateBook('wine-route', { bookmarkPosition: 12 });
    expect(await repository.getCurrentBookmark('wine-route')).toBe(12);
    await repository.completeSession(session.id, {
      endPosition: 3,
      now: '2026-08-10T18:03:00.000Z',
    });
    await repository.updateBook(
      task.bookId,
      { shortTitle: 'Ny tittel', bookmarkPosition: 4 },
      '2026-08-10T19:00:00.000Z',
    );
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(4);
    expect(
      (await repository.getSnapshot()).books.find((b) => b.id === task.bookId)?.shortTitle,
    ).toBe('Ny tittel');
  });

  it('trekker pauser fra aktiv tid og klassifiserer 8 minutter som kort økt', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    const session = await repository.startSession({
      taskId: task.id,
      mode: 'short',
      now: '2026-08-10T19:00:00.000Z',
    });
    await repository.pauseSession(session.id, '2026-08-10T19:01:00.000Z');
    await repository.resumeSession(session.id, '2026-08-10T19:02:00.000Z');
    const result = await repository.completeSession(session.id, {
      endPosition: 4,
      now: '2026-08-10T19:09:00.000Z',
    });

    expect(result.status).toBe('shortCompleted');
    expect(result.session.activeSeconds).toBe(8 * 60);
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(4);
    expect((await repository.getSnapshot()).tasks.find((item) => item.id === task.id)?.status).toBe(
      'shortCompleted',
    );
  });

  it('klassifiserer under tersklene som delvis og fem sider som kort økt', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;

    const partial = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 4,
      minutes: 7,
      id: 'session:partial',
      now: '2026-08-10T19:00:00.000Z',
    });
    expect(partial.status).toBe('partial');

    const short = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 9,
      minutes: 1,
      id: 'session:short',
      now: '2026-08-10T20:00:00.000Z',
    });
    expect(short.status).toBe('shortCompleted');
  });

  it('støtter eksplisitt startposisjon for registrering uten timer uten å flytte bakover', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    await repository.correctBookmark(task.bookId, 10, '2026-08-10T17:00:00.000Z');

    const result = await repository.recordManualSession({
      taskId: task.id,
      startPosition: 6,
      endPosition: 15,
      minutes: 12,
      now: '2026-08-10T18:00:00.000Z',
    });
    expect(result.session).toMatchObject({ startPosition: 6, endPosition: 15 });
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(15);

    await expect(
      repository.recordManualSession({
        taskId: task.id,
        startPosition: 16,
        endPosition: 20,
        minutes: 5,
        now: '2026-08-10T19:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      repository.recordManualSession({
        taskId: task.id,
        startPosition: 5,
        endPosition: 14,
        minutes: 5,
        now: '2026-08-10T19:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('lar en notis tømmes uten å runde 7:59 opp til en kort fullført økt', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks.find((t) => t.bookId === 'transitions')!;
    const session = await repository.startSession({
      taskId: task.id,
      mode: 'normal',
      now: '2026-08-10T18:00:00.000Z',
    });
    await repository.completeSession(session.id, {
      endPosition: 4,
      note: 'Fire sider',
      now: '2026-08-10T18:07:59.000Z',
    });
    const edit = await repository.editSession(session.id, {
      endPosition: 4,
      note: '',
      now: '2026-08-10T19:00:00.000Z',
    });
    expect(edit.session.activeSeconds).toBe(479);
    expect(edit.status).toBe('partial');
    expect(edit.session.note).toBeUndefined();
    expect(
      (
        await repository.editSession(session.id, {
          endPosition: 4,
          minutes: 8,
          now: '2026-08-10T19:01:00.000Z',
        })
      ).status,
    ).toBe('shortCompleted');
  });

  it('oppdaterer bokmerke og oppgavestatus ved redigering og sletting', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    const result = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 5,
      minutes: 1,
      id: 'session:editable',
      now: '2026-08-10T19:00:00.000Z',
    });
    expect(result.status).toBe('shortCompleted');

    const edited = await repository.editSession(result.session.id, {
      endPosition: 4,
      minutes: 7,
      now: '2026-08-10T20:00:00.000Z',
    });
    expect(edited.status).toBe('partial');
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(4);

    await repository.deleteSession(result.session.id, '2026-08-10T21:00:00.000Z');
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(0);
    const snapshot = await repository.getSnapshot();
    expect(snapshot.sessions).toHaveLength(0);
    expect(
      snapshot.taskEvents.filter((event) => event.sessionId === result.session.id),
    ).toHaveLength(0);
    expect(snapshot.tasks.find((item) => item.id === task.id)?.status).toBe('notStarted');
  });

  it('lar en eldre øktredigering ikke nedgradere en senere rytmefullføring', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    const first = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 4,
      minutes: 2,
      id: 'session:first-partial',
      now: '2026-08-10T18:00:00.000Z',
    });
    await repository.recordManualSession({
      taskId: task.id,
      endPosition: 9,
      minutes: 2,
      id: 'session:later-short',
      now: '2026-08-10T19:00:00.000Z',
    });

    await repository.editSession(first.session.id, {
      endPosition: 3,
      minutes: 2,
      now: '2026-08-10T20:00:00.000Z',
    });

    const snapshot = await repository.getSnapshot();
    expect(snapshot.tasks.find((item) => item.id === task.id)?.status).toBe('shortCompleted');
    expect(await repository.getCurrentBookmark(task.bookId)).toBe(9);
  });

  it('avviser en boktotal som gjør eldre lesehistorikk ugyldig', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    await repository.recordManualSession({
      taskId: task.id,
      endPosition: 100,
      minutes: 20,
      now: '2026-08-10T18:00:00.000Z',
    });
    await repository.correctBookmark(task.bookId, 50, '2026-08-10T19:00:00.000Z');

    await expect(repository.updateBook(task.bookId, { totalUnits: 60 })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(
      (await repository.getSnapshot()).books.find((book) => book.id === task.bookId)?.totalUnits,
    ).toBe(224);
  });

  it('markerer restoppgaver som unødvendige ved bokslutt og gjenåpner dem ved korreksjon', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const book = (await repository.getSnapshot()).books.find((item) => item.id === 'transitions')!;

    await repository.correctBookmark(book.id, book.totalUnits, '2026-08-10T18:00:00.000Z');
    let tasks = (await repository.getSnapshot()).tasks.filter((task) => task.bookId === book.id);
    expect(tasks.every((task) => task.status === 'unneeded')).toBe(true);
    await expect(
      repository.recordManualSession({
        taskId: tasks[0]!.id,
        endPosition: book.totalUnits,
        minutes: 8,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(repository.skipTask(tasks[0]!.id)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });

    await repository.correctBookmark(book.id, 0, '2026-08-10T18:01:00.000Z');
    tasks = (await repository.getSnapshot()).tasks.filter((task) => task.bookId === book.id);
    expect(tasks.every((task) => task.status === 'notStarted')).toBe(true);
  });

  it('gjenåpner restplanen når en tidlig bokfullføring redigeres eller slettes', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks.find(
      (candidate) => candidate.bookId === 'transitions',
    )!;
    const completed = await repository.recordManualSession({
      taskId: task.id,
      endPosition: 224,
      minutes: 60,
      now: '2026-08-10T18:00:00.000Z',
    });
    let tasks = (await repository.getSnapshot()).tasks.filter(
      (candidate) => candidate.bookId === task.bookId,
    );
    expect(tasks.find((candidate) => candidate.id === task.id)?.status).toBe('completed');
    expect(
      tasks
        .filter((candidate) => candidate.id !== task.id)
        .every((candidate) => candidate.status === 'unneeded'),
    ).toBe(true);

    await repository.editSession(completed.session.id, {
      endPosition: 100,
      minutes: 30,
      now: '2026-08-10T19:00:00.000Z',
    });
    tasks = (await repository.getSnapshot()).tasks.filter(
      (candidate) => candidate.bookId === task.bookId,
    );
    expect(tasks.find((candidate) => candidate.id === task.id)?.status).toBe('completed');
    expect(
      tasks
        .filter((candidate) => candidate.id !== task.id)
        .every((candidate) => candidate.status === 'notStarted'),
    ).toBe(true);

    await repository.deleteSession(completed.session.id, '2026-08-10T20:00:00.000Z');
    expect(
      (await repository.getSnapshot()).tasks
        .filter((candidate) => candidate.bookId === task.bookId)
        .every((candidate) => candidate.status === 'notStarted'),
    ).toBe(true);
  });

  it('oppretter manglende fortsettelsesoppgaver idempotent', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const snapshot = await repository.getSnapshot();
    const standardTasks = snapshot.tasks
      .filter((task) => task.bookId === 'transitions')
      .map((task) => ({ ...task, status: 'skipped' as const }));
    await repository.database.tasks.bulkPut(standardTasks);

    await repository.correctBookmark('transitions', 200, '2026-11-20T12:00:00.000Z');
    const firstCount = (await repository.getSnapshot()).tasks.filter(
      (task) => task.bookId === 'transitions' && task.kind === 'continuation',
    ).length;
    expect(firstCount).toBeGreaterThan(0);

    await repository.correctBookmark('transitions', 200, '2026-11-20T12:01:00.000Z');
    const secondCount = (await repository.getSnapshot()).tasks.filter(
      (task) => task.bookId === 'transitions' && task.kind === 'continuation',
    ).length;
    expect(secondCount).toBe(firstCount);

    await repository.correctBookmark('transitions', 220, '2026-11-20T12:02:00.000Z');
    let continuation = (await repository.getSnapshot()).tasks.filter(
      (task) => task.bookId === 'transitions' && task.kind === 'continuation',
    );
    expect(continuation.filter((task) => task.status !== 'unneeded')).toHaveLength(1);

    await repository.correctBookmark('transitions', 200, '2026-11-20T12:03:00.000Z');
    continuation = (await repository.getSnapshot()).tasks.filter(
      (task) => task.bookId === 'transitions' && task.kind === 'continuation',
    );
    expect(continuation).toHaveLength(firstCount);
    expect(continuation.every((task) => task.status === 'notStarted')).toBe(true);
  });

  it('anvender og angrer en datoflytting', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const before = await repository.getSnapshot();
    const task = before.tasks[0]!;
    const movedDate = addDays(task.scheduledDate, 2);
    const preview = previewSingleTaskMove(before.tasks, task.id, movedDate, task.scheduledDate);
    const adjustment = await repository.applyDateChanges(preview, {
      type: 'single',
      now: '2026-08-09T12:00:00.000Z',
    });
    expect(
      (await repository.getSnapshot()).tasks.find((item) => item.id === task.id)?.scheduledDate,
    ).toBe(movedDate);

    const inverse = await repository.undoAdjustment(adjustment.id, '2026-08-09T12:01:00.000Z');
    expect(inverse.inverseOf).toBe(adjustment.id);
    expect(
      (await repository.getSnapshot()).tasks.find((item) => item.id === task.id)?.scheduledDate,
    ).toBe(task.scheduledDate);
  });

  it('bevarer fortsettelsesoppgaver og backup ved gjentatt endring av planstart', async () => {
    const originalStart = '2026-08-10';
    const newStart = '2026-05-06';
    await repository.initialize({ planStartDate: originalStart, now: '2026-05-01T09:00:00.000Z' });
    async function changeStart(date: string, now: string) {
      const snapshot = await repository.getSnapshot();
      const preview = previewPlanStartDateChange(
        snapshot.tasks,
        snapshot.reflectionPrompts,
        snapshot.reflectionEntries,
        snapshot.plan,
        date,
      );
      return repository.applyDateChanges(preview, { now });
    }
    await changeStart(newStart, '2026-05-01T10:00:00.000Z');
    await repository.correctBookmark('transitions', 200, '2026-05-26T12:00:00.000Z');
    const backup = await repository.createBackup('2026-05-26T12:01:00.000Z');
    const generated = backup.tasks.filter((task) => task.kind === 'continuation');
    expect(generated.map((task) => task.dayIndex)).toEqual([25, 32]);
    for (const task of generated) {
      expect(task.scheduledDate).toBe(addDays(newStart, task.dayIndex));
      expect(task.originalDate).toBe(addDays(originalStart, task.dayIndex));
    }

    const legacy = structuredClone(backup);
    for (const task of legacy.tasks.filter((item) => item.kind === 'continuation')) {
      task.scheduledDate = task.originalDate;
    }
    expect(repository.parseBackup(JSON.stringify(legacy)).payload.tasks).toEqual(legacy.tasks);
    legacy.tasks.find((task) => task.kind === 'continuation')!.scheduledDate = '2026-05-02';
    expect(() => repository.parseBackup(JSON.stringify(legacy))).toThrow(BackupValidationError);

    const secondStart = '2026-06-17';
    const adjustment = await changeStart(secondStart, '2026-05-27T12:00:00.000Z');
    const shifted = await repository.createBackup('2026-05-27T12:01:00.000Z');
    for (const task of generated) {
      expect(shifted.tasks.find((item) => item.id === task.id)).toMatchObject({
        dayIndex: task.dayIndex,
        originalDate: task.originalDate,
        scheduledDate: addDays(secondStart, task.dayIndex),
      });
    }
    await repository.undoAdjustment(adjustment.id, '2026-05-27T12:02:00.000Z');
    const restored = await repository.createBackup('2026-05-27T12:03:00.000Z');
    expect(
      restored.tasks
        .filter((task) => task.kind === 'continuation')
        .map((task) => task.scheduledDate),
    ).toEqual(generated.map((task) => task.scheduledDate));
  });

  it('flytter hele planen etter en prøveøkt, bevarer historikk og tåler gjentakelse, refresh og angre', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const initial = await repository.getSnapshot();
    const first = initial.tasks[0]!;
    await repository.recordManualSession({
      taskId: first.id,
      startPosition: 0,
      endPosition: 5,
      minutes: 8,
      now: '2026-08-10T19:00:00.000Z',
    });
    const before = await repository.getSnapshot();
    const firstPreview = previewPlanStartDateChange(
      before.tasks,
      before.reflectionPrompts,
      before.reflectionEntries,
      before.plan,
      '2026-09-18',
    );
    await repository.applyDateChanges(firstPreview, { now: '2026-09-17T10:00:00.000Z' });
    const moved = await repository.getSnapshot();
    expect(moved.settings.planStartDate).toBe('2026-09-18');
    expect(moved.plan.currentStartDate).toBe('2026-09-18');
    expect(moved.plan.originalStartDate).toBe('2026-08-10');
    expect(moved.sessions).toEqual(before.sessions);
    expect(moved.bookmarks).toEqual(before.bookmarks);
    expect(moved.tasks.find((task) => task.id === first.id)).toEqual(
      before.tasks.find((task) => task.id === first.id),
    );
    for (const task of moved.tasks.filter((task) => task.id !== first.id)) {
      expect(task.scheduledDate).toBe(addDays('2026-09-18', task.dayIndex));
    }
    const secondPreview = previewPlanStartDateChange(
      moved.tasks,
      moved.reflectionPrompts,
      [],
      moved.plan,
      '2026-10-01',
    );
    const adjustment = await repository.applyDateChanges(secondPreview, {
      now: '2026-09-17T11:00:00.000Z',
    });
    const reopened = createDexieRepository({ databaseName: repository.database.name });
    try {
      expect((await reopened.getSnapshot()).settings.planStartDate).toBe('2026-10-01');
    } finally {
      reopened.close();
    }
    await repository.undoAdjustment(adjustment.id, '2026-09-17T12:00:00.000Z');
    const restored = await repository.getSnapshot();
    expect(restored.settings.planStartDate).toBe('2026-09-18');
    expect(restored.tasks.map((task) => task.scheduledDate)).toEqual(
      moved.tasks.map((task) => task.scheduledDate),
    );
    await expect(repository.createBackup()).resolves.toBeDefined();
  });

  it('lagrer før/etter-dato og oppdaterer planstart atomisk ved settings-reflow', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const before = await repository.getSnapshot();
    const task = before.tasks[0]!;
    const newStartDate = '2026-08-17';
    const preview = previewSingleTaskMove(before.tasks, task.id, newStartDate, task.scheduledDate);
    const adjustment = await repository.applyDateChanges(preview, {
      type: 'reflow',
      updatePlanStartDate: newStartDate,
      now: '2026-08-09T12:00:00.000Z',
    });

    expect(adjustment).toMatchObject({
      planStartDateBefore: '2026-08-10',
      planStartDateAfter: '2026-08-17',
    });
    await expect(repository.createBackup('2026-08-09T12:00:30.000Z')).resolves.toBeDefined();
    let snapshot = await repository.getSnapshot();
    expect(snapshot.settings.planStartDate).toBe(newStartDate);
    expect(snapshot.plan.currentStartDate).toBe(newStartDate);

    await repository.undoAdjustment(adjustment.id, '2026-08-09T12:01:00.000Z');
    snapshot = await repository.getSnapshot();
    expect(snapshot.settings.planStartDate).toBe('2026-08-10');
    expect(snapshot.plan.currentStartDate).toBe('2026-08-10');
    await expect(repository.createBackup('2026-08-09T12:01:30.000Z')).resolves.toBeDefined();
  });

  it('avviser en gammel startdatoforhåndsvisning atomisk etter ny refleksjon', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const before = await repository.getSnapshot();
    const preview = previewPlanStartDateChange(
      before.tasks,
      before.reflectionPrompts,
      [],
      before.plan,
      '2026-09-18',
    );
    await repository.saveReflection({
      promptId: before.reflectionPrompts[0]!.id,
      value: 'Skal bli på faktisk dato.',
      now: '2026-08-10T10:00:00.000Z',
    });
    const afterWriting = await repository.getSnapshot();
    await expect(repository.applyDateChanges(preview)).rejects.toMatchObject({
      code: 'STALE_ADJUSTMENT',
    });
    expect(await repository.getSnapshot()).toEqual(afterWriting);
  });

  it('beholder skrivedato ved retting og skjuling, og lar et tømt felt følge planen igjen', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const snapshot = await repository.getSnapshot();
    const promptId = snapshot.reflectionPrompts.find((p) => p.kind === 'reflection')!.id;
    await repository.saveReflection({
      promptId,
      value: 'Første ord',
      now: '2026-08-16T10:00:00.000Z',
    });
    const changed = await repository.saveReflection({
      promptId,
      value: 'Rettet',
      hiddenFromToday: true,
      now: '2026-08-18T10:00:00.000Z',
    });
    expect(changed.writtenDate).toBe('2026-08-16');
    const cleared = await repository.saveReflection({
      promptId,
      value: '',
      now: '2026-08-19T10:00:00.000Z',
    });
    expect(cleared.hiddenFromToday).toBe(false);
    const preview = previewPlanStartDateChange(
      snapshot.tasks,
      snapshot.reflectionPrompts,
      [cleared],
      snapshot.plan,
      '2026-09-18',
    );
    expect(preview.promptChanges.some((change) => change.promptId === promptId)).toBe(true);
    await repository.applyDateChanges(preview, { type: 'reflow', now: '2026-08-20T10:00:00.000Z' });
    expect(
      (
        await repository.saveReflection({
          promptId,
          value: 'Ny refleksjon',
          now: '2026-08-21T10:00:00.000Z',
        })
      ).writtenDate,
    ).toBe('2026-08-21');
  });

  it('ruller hele angreoperasjonen tilbake ved skrivefeil', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const before = await repository.getSnapshot();
    const task = before.tasks[0]!;
    const movedDate = addDays(task.scheduledDate, 1);
    const preview = previewSingleTaskMove(before.tasks, task.id, movedDate, task.scheduledDate);
    const adjustment = await repository.applyDateChanges(preview, {
      type: 'single',
      now: '2026-08-09T12:00:00.000Z',
    });
    const movedSnapshot = await repository.getSnapshot();
    const failedWrite = vi
      .spyOn(repository.database.taskEvents, 'bulkAdd')
      .mockRejectedValueOnce(new Error('simulert angrefeil'));

    await expect(
      repository.undoAdjustment(adjustment.id, '2026-08-09T12:01:00.000Z'),
    ).rejects.toThrow('simulert angrefeil');
    expect(await repository.getSnapshot()).toEqual(movedSnapshot);
    failedWrite.mockRestore();
  });

  it('avviser angre etter ny aktivitet på en berørt oppgave', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const before = await repository.getSnapshot();
    const task = before.tasks[0]!;
    const preview = previewSingleTaskMove(
      before.tasks,
      task.id,
      addDays(task.scheduledDate, 1),
      task.scheduledDate,
    );
    const adjustment = await repository.applyDateChanges(preview, {
      type: 'single',
      now: '2026-08-09T12:00:00.000Z',
    });
    await repository.startSession({
      taskId: task.id,
      mode: 'normal',
      now: '2026-08-09T13:00:00.000Z',
    });

    await expect(
      repository.undoAdjustment(adjustment.id, '2026-08-09T14:00:00.000Z'),
    ).rejects.toMatchObject({ code: 'UNDO_NOT_ALLOWED' });
  });

  it('erstatter data fra backup og lar ugyldig import stå uten bivirkninger', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    await repository.recordManualSession({
      taskId: task.id,
      endPosition: 6,
      minutes: 12,
      note: 'En fin økt',
      now: '2026-08-10T19:00:00.000Z',
    });
    const json = await repository.exportBackupJson('2026-08-10T20:00:00.000Z');
    const parsed = repository.parseBackup(json);
    expect(parsed.summary).toMatchObject({ books: 5, tasks: 90, sessions: 1 });

    const target = createDexieRepository({ databaseName: uniqueDatabaseName() });
    await target.initialize({ planStartDate: '2030-01-01', now: '2030-01-01T00:00:00.000Z' });
    await target.replaceBackup(parsed.payload);
    expect((await target.getSnapshot()).sessions).toHaveLength(1);

    const invalid = structuredClone(parsed.payload);
    invalid.bookmarks[0]!.position = 999_999;
    const beforeInvalidImport = await target.getSnapshot();
    await expect(target.replaceBackup(invalid)).rejects.toBeInstanceOf(BackupValidationError);
    expect(await target.getSnapshot()).toEqual(beforeInvalidImport);

    const otherwiseValid = structuredClone(parsed.payload);
    otherwiseValid.settings.name = 'Skal rulles tilbake';
    const failedWrite = vi
      .spyOn(target.database.sessions, 'bulkAdd')
      .mockRejectedValueOnce(new Error('simulert skrivefeil'));
    await expect(target.replaceBackup(otherwiseValid)).rejects.toThrow('simulert skrivefeil');
    expect(await target.getSnapshot()).toEqual(beforeInvalidImport);
    failedWrite.mockRestore();
    await target.database.delete();
  });

  it('fullfører onboarding-replay uten å endre eksisterende lesedata', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    const task = (await repository.getSnapshot()).tasks[0]!;
    await repository.recordManualSession({
      taskId: task.id,
      endPosition: 4,
      minutes: 6,
      now: '2026-08-10T19:00:00.000Z',
    });
    await repository.resetOnboarding('2026-08-10T19:30:00.000Z');
    const beforeReplay = await repository.getSnapshot();

    const afterReplay = await repository.completeOnboarding({
      startDate: '2026-08-17',
      settingsPatch: { preferredDurationMinutes: 45 },
      bookPositions: { transitions: 99 },
      now: '2026-08-10T20:00:00.000Z',
    });

    expect(afterReplay.settings).toMatchObject({
      planStartDate: '2026-08-10',
      preferredDurationMinutes: 45,
      onboardingCompleted: true,
      onboardingStep: 4,
    });
    expect(afterReplay.books).toEqual(beforeReplay.books);
    expect(afterReplay.tasks).toEqual(beforeReplay.tasks);
    expect(afterReplay.sessions).toEqual(beforeReplay.sessions);
    expect(afterReplay.bookmarks).toEqual(beforeReplay.bookmarks);
    expect(afterReplay.taskEvents).toEqual(beforeReplay.taskEvents);
  });

  it('kan slettes helt og initialiseres på nytt', async () => {
    await repository.initialize({ planStartDate: '2026-08-10', now: INITIAL_NOW });
    await repository.clearAll();
    await expect(repository.getSnapshot()).rejects.toMatchObject({ code: 'NOT_INITIALIZED' });

    const later: Instant = '2026-08-20T10:00:00.000Z';
    await repository.initialize({ planStartDate: '2026-08-24', now: later });
    expect((await repository.getSnapshot()).settings.planStartDate).toBe('2026-08-24');
  });
});
