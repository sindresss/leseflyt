import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDays, previewPlanReflow } from '../../domain';
import {
  makeApp,
  makeSnapshot,
  renderWithApp,
  TEST_NOW,
  TEST_TODAY,
} from '../../test/app-fixtures';
import { TodayPage } from './TodayPage';

describe('I dag', () => {
  it('tilbyr en forhåndsvisning etter lang pause, uten å endre noe ved avbryt', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, -90) });
    const app = makeApp(snapshot);
    app.previewReflow = (date) =>
      previewPlanReflow(
        snapshot.tasks,
        snapshot.reflectionPrompts,
        snapshot.reflectionEntries,
        date,
      );
    renderWithApp(<TodayPage />, app);
    await user.click(screen.getByRole('button', { name: 'Fortsett leseplanen' }));
    const dialog = screen.getByRole('dialog', { name: 'Juster resten av planen' });
    expect(within(dialog).getByLabelText('Ny startdato for første ufullførte økt')).toHaveValue(
      TEST_TODAY,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Avbryt' }));
    expect(app.applyReflow).not.toHaveBeenCalled();
  });

  it('bruker liten forbokstav på ukedagen midt i en setning', () => {
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, 1) });

    renderWithApp(<TodayPage />, makeApp(snapshot));

    expect(screen.getByText('Neste planlagte økt er tirsdag 31. mars.')).toBeVisible();
    expect(screen.queryByText(/er Tirsdag/)).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Din første lesestund' })).getByRole('link', {
        name: /Transitions/,
      }),
    ).toHaveAttribute('href', '/boker/transitions');
    expect(screen.queryByText(/gjøre dagens lille økt/)).not.toBeInTheDocument();
  });

  it('viser én dynamisk oppgave med én hovedhandling', () => {
    renderWithApp(<TodayPage />);

    expect(screen.getByText('Dagens lesing')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Transitions' })).toBeVisible();
    expect(screen.getByText('Side 1–18')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Start leseøkt/ })).toHaveLength(1);
  });

  it('beholder det faktisk leste intervallet når oppgaven er fullført', () => {
    const snapshot = makeSnapshot();
    const task = snapshot.tasks.find((item) => item.scheduledDate === TEST_TODAY);
    if (!task) throw new Error('Testplanen mangler dagens oppgave');
    task.status = 'completed';
    snapshot.sessions.push({
      id: 'session:completed',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'normal',
      state: 'completed',
      activityDate: TEST_TODAY,
      startedAt: TEST_NOW,
      endedAt: TEST_NOW,
      accumulatedPauseSeconds: 0,
      activeSeconds: 600,
      startPosition: 0,
      endPosition: 18,
      timerHidden: false,
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
    });
    snapshot.bookmarks.push({
      id: 'bookmark:session:completed',
      bookId: task.bookId,
      position: 18,
      source: 'session',
      sessionId: 'session:completed',
      effectiveAt: TEST_NOW,
      createdAt: TEST_NOW,
    });

    renderWithApp(<TodayPage />, makeApp(snapshot));

    expect(screen.getByText('Side 1–18')).toBeVisible();
    const receipt = screen.getByRole('region', { name: 'Du er ferdig for i dag.' });
    expect(within(receipt).getByText(/10 min/)).toBeVisible();
    expect(within(receipt).queryByText('Side 19–36')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Neste lesestund' })).getByText('Side 19–36'),
    ).toBeVisible();
  });

  it('viser at en tidsbasert kort økt ikke registrerte sider', () => {
    const snapshot = makeSnapshot();
    const task = snapshot.tasks.find((item) => item.scheduledDate === TEST_TODAY);
    if (!task) throw new Error('Testplanen mangler dagens oppgave');
    task.status = 'shortCompleted';
    snapshot.sessions.push({
      id: 'session:time-only',
      taskId: task.id,
      bookId: task.bookId,
      mode: 'short',
      state: 'completed',
      activityDate: TEST_TODAY,
      startedAt: TEST_NOW,
      endedAt: TEST_NOW,
      accumulatedPauseSeconds: 0,
      activeSeconds: 480,
      startPosition: 0,
      endPosition: 0,
      timerHidden: false,
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
    });

    renderWithApp(<TodayPage />, makeApp(snapshot));

    expect(screen.getByText('Ingen sider registrert')).toBeVisible();
  });

  it('skiller morgen- og kveldsoppgaven i fase 3', () => {
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, -49) });

    renderWithApp(<TodayPage />, makeApp(snapshot));

    expect(screen.getByText('Dagens to økter')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Meditations for Mortals' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Resten av dagen' })).toBeVisible();
    expect(screen.getByText('Morgen')).toBeVisible();
    expect(screen.getAllByText('Kveld')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Start leseøkt/ })).toHaveLength(2);
  });

  it('viser en eldre kandidat på fleksdag og lar brukeren velge fri', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, -4) });
    const app = makeApp(snapshot);
    const view = renderWithApp(<TodayPage />, app);

    expect(screen.getByRole('heading', { name: 'Én økt kan få plass i dag' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ta økten' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Velg fri' }));
    expect(app.chooseFlexFree).toHaveBeenCalledWith(TEST_TODAY);

    view.unmount();
    snapshot.taskEvents.push({
      id: `task-event:flex-free:${TEST_TODAY}`,
      date: TEST_TODAY,
      type: 'flexFree',
      status: 'free',
      createdAt: TEST_NOW,
    });
    renderWithApp(<TodayPage />, makeApp(snapshot));

    expect(
      screen.getByRole('heading', { name: 'Fleksdag – fri med god samvittighet' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ta økten' })).not.toBeInTheDocument();
  });

  it('registrerer en manuell økt med eksplisitt start og slutt', async () => {
    const user = userEvent.setup();
    const app = makeApp();
    renderWithApp(<TodayPage />, app);

    await user.click(screen.getByText('Flere valg'));
    await user.click(screen.getByRole('button', { name: /Registrer uten timer/ }));
    const dialog = screen.getByRole('dialog', { name: 'Registrer leseøkt' });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lukk' })).toHaveFocus());

    const start = screen.getByLabelText('Faktisk startside');
    const end = screen.getByLabelText('Faktisk sluttside');
    const minutes = screen.getByLabelText('Faktisk tid i minutter');
    await user.clear(start);
    await user.type(start, '0');
    await user.clear(end);
    await user.type(end, '5');
    await user.clear(minutes);
    await user.type(minutes, '9');
    await user.type(screen.getByLabelText('Valgfri énlinjesnotis'), 'Et lite avsnitt');
    await user.click(screen.getByRole('button', { name: 'Lagre økten' }));

    expect(app.recordManualSession).toHaveBeenCalledWith('task:w01-mon-transitions', {
      startPosition: 0,
      endPosition: 5,
      minutes: 9,
      note: 'Et lite avsnitt',
    });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('holder notis og varighet adskilt når man åpner kveldens skjema etter morgenens', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, -49) });
    renderWithApp(<TodayPage />, makeApp(snapshot));
    const [morning, evening] = screen.getAllByRole('article');
    for (const card of [morning!, evening!]) {
      await user.click(within(card).getByText('Flere valg'));
      await user.click(within(card).getByRole('button', { name: 'Registrer uten timer' }));
      const note = screen.getByLabelText('Valgfri énlinjesnotis');
      const minutes = screen.getByLabelText('Faktisk tid i minutter');
      expect(note).toHaveValue('');
      expect(minutes).toHaveValue(8);
      await user.type(note, 'Morgennotis');
      await user.clear(minutes);
      await user.type(minutes, '15');
      await user.click(screen.getByRole('button', { name: 'Avbryt' }));
    }
  });

  it('viser hoppet over uten å telle dagen som gjennomført', () => {
    const app = makeApp();
    app.snapshot.tasks.find((task) => task.scheduledDate === TEST_TODAY)!.status = 'skipped';
    renderWithApp(<TodayPage />, app);
    expect(screen.getByText('Hoppet over')).toBeVisible();
    expect(screen.queryByText('Du er ferdig for i dag.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start leseøkt/ })).not.toBeInTheDocument();
  });
});
