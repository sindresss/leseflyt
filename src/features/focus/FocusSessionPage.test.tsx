import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { ReadingSession } from '../../domain/types';
import { makeApp, renderWithApp, TEST_NOW, TEST_TODAY } from '../../test/app-fixtures';
import { FocusSessionPage } from './FocusSessionPage';

function openFocus(patch: Partial<ReadingSession> = {}, openOtherTask = false) {
  const app = makeApp();
  const task = app.snapshot.tasks.find((item) => item.bookId === (patch.bookId ?? 'transitions'))!;
  const session: ReadingSession = {
    id: 'session:focus',
    taskId: task.id,
    bookId: task.bookId,
    state: 'active',
    mode: 'normal',
    activityDate: TEST_TODAY,
    startedAt: TEST_NOW,
    accumulatedPauseSeconds: 0,
    startPosition: 220,
    timerHidden: false,
    createdAt: TEST_NOW,
    updatedAt: TEST_NOW,
    ...patch,
  };
  app.snapshot.sessions.push(session);
  const requested = openOtherTask ? app.snapshot.tasks.find((item) => item.id !== task.id)! : task;
  renderWithApp(
    <Routes>
      <Route path="/okt/:taskId" element={<FocusSessionPage />} />
    </Routes>,
    app,
    `/okt/${requested.id}`,
  );
  return app;
}

describe('aktiv leseøkt', () => {
  it.each(['completed', 'shortCompleted', 'unneeded'] as const)(
    'starter ikke en avsluttet oppgave (%s) fra en lagret hurtiglenke',
    (status) => {
      const app = makeApp();
      const task = app.snapshot.tasks[0]!;
      task.status = status;
      renderWithApp(
        <Routes>
          <Route path="/okt/:taskId" element={<FocusSessionPage />} />
        </Routes>,
        app,
        `/okt/${task.id}?mode=short`,
      );
      expect(screen.getByRole('link', { name: 'Tilbake til I dag' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /Normal økt/ })).toBeNull();
      expect(app.startSession).not.toHaveBeenCalled();
    },
  );
  it.each([false, true])(
    'flytter bare Meditations-bokmerket når teksten er lest (%s)',
    async (read) => {
      const user = userEvent.setup();
      const app = openFocus({ bookId: 'meditations', startPosition: 3 });
      await user.click(screen.getByRole('button', { name: 'Avslutt økt' }));
      const textRead = screen.getByRole('checkbox', { name: /Jeg leste dagens tekst/ });
      expect(textRead).not.toBeChecked();
      if (read) await user.click(textRead);
      await user.click(screen.getByRole('button', { name: 'Lagre økten' }));
      expect(app.completeSession).toHaveBeenCalledWith(
        'session:focus',
        expect.objectContaining({ endPosition: read ? 4 : 3 }),
      );
    },
  );
  it('viser de gjenværende sidene som mål fra øktens faktiske start', () => {
    openFocus();
    expect(screen.getByRole('heading', { name: 'Fra side 221' })).toBeVisible();
    expect(screen.getByText('Dagens mål er 4 sider.')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Tid mot øktmål' })).toBeVisible();
  });

  it.each(['normal', 'short', 'untimed'] as const)(
    'skjuler alle tidsmål i %s når klokken er skjult',
    async (mode) => {
      const app = openFocus({ mode, timerHidden: true });
      expect(screen.getByText('Økten pågår')).toBeVisible();
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(screen.queryByLabelText(/minutter lest/)).toBeNull();
      expect(screen.queryByText(/ønsket tid|Rolig mål/)).toBeNull();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Vis timer' }));
      expect(app.setTimerHidden).toHaveBeenCalledWith('session:focus', false);
    },
  );

  it('viser kun forløpt tid ved eksplisitt visning i en økt uten timer', () => {
    openFocus({ mode: 'untimed', timerHidden: false });
    expect(screen.getByLabelText(/minutter lest/)).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('leder tilbake til en pauset økt når en annen oppgave åpnes', async () => {
    openFocus({ state: 'paused', pausedAt: TEST_NOW }, true);
    expect(screen.getByText('En annen økt er satt på pause')).toBeVisible();
    expect(screen.getByText('Avslutt den åpne økten før du starter en ny.')).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gå til økten' }));
    expect(screen.getByRole('button', { name: 'Fortsett' })).toBeVisible();
  });
});
