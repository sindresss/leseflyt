import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDays } from '../../domain';
import {
  makeApp,
  makeSnapshot,
  renderWithApp,
  TEST_NOW,
  TEST_TODAY,
} from '../../test/app-fixtures';
import { TodayPage } from './TodayPage';

describe('I dag', () => {
  it('viser én dynamisk oppgave med én hovedhandling', () => {
    renderWithApp(<TodayPage />);

    expect(screen.getByText('Dagens lesing')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Transitions' })).toBeVisible();
    expect(screen.getByText('Side 1–18')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Start leseøkt/ })).toHaveLength(1);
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
});
