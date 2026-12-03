import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppContext, type AppContextValue } from '../../app/AppContext';
import { makeApp, renderWithApp } from '../../test/app-fixtures';
import { SettingsPage } from './SettingsPage';

function pageWith(app: AppContextValue) {
  return (
    <AppContext.Provider value={app}>
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    </AppContext.Provider>
  );
}

describe('profil og lesetider', () => {
  it('lagrer hver seksjon for seg og beholder andre utkast når innstillingene oppdateres', async () => {
    const user = userEvent.setup();
    const app = makeApp();
    const view = render(pageWith(app));
    const name = screen.getByLabelText('Navn');
    const evening = screen.getByLabelText('Vanlig kveldsøkt');
    const duration = screen.getByRole('spinbutton', { name: /Foretrukket varighet/ });
    const estimates = screen.getByRole('switch', { name: /Vis tidsestimater/ });

    await user.clear(name);
    await user.type(name, 'Ada');
    await user.selectOptions(screen.getByLabelText('Uken starter'), '0');
    fireEvent.change(evening, { target: { value: '20:15' } });
    fireEvent.change(duration, { target: { value: '42' } });
    await user.click(estimates);
    expect(app.updateSettings).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Lagre profil' }));
    expect(await screen.findByText('Endringene er lagret')).toBeVisible();
    expect(app.updateSettings).toHaveBeenLastCalledWith({
      name: 'Ada',
      timeZone: 'Europe/Oslo',
      weekStartsOn: 0,
    });

    view.rerender(
      pageWith({
        ...app,
        snapshot: {
          ...app.snapshot,
          settings: { ...app.snapshot.settings, name: 'Ada', weekStartsOn: 0, theme: 'dark' },
        },
      }),
    );
    expect(duration).toHaveValue(42);
    expect(estimates).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Lagre lesetider' }));
    expect(await screen.findByText('Lesetidene er lagret')).toBeVisible();
    expect(app.updateSettings).toHaveBeenLastCalledWith({
      preferredEveningTime: '20:15',
      preferredMorningTime: '08:00',
      preferredDurationMinutes: 42,
      showTimeEstimates: false,
    });
  });

  it('validerer hele minutter og utfylte klokkeslett, og lar brukeren prøve igjen ved lagringsfeil', async () => {
    const user = userEvent.setup();
    const app = makeApp();
    vi.mocked(app.updateSettings).mockRejectedValueOnce(new Error('Skrivefeil'));
    renderWithApp(<SettingsPage />, app);
    const save = screen.getByRole('button', { name: 'Lagre lesetider' });
    const duration = screen.getByRole('spinbutton', { name: /Foretrukket varighet/ });
    for (const value of ['', '4', '181', '12.5']) {
      fireEvent.change(duration, { target: { value } });
      expect(duration).toBeInvalid();
      await user.click(save);
    }
    fireEvent.change(duration, { target: { value: '12' } });
    const morning = screen.getByLabelText('Meditations om morgenen');
    fireEvent.change(morning, { target: { value: '' } });
    await user.click(save);
    expect(morning).toBeInvalid();
    expect(app.updateSettings).not.toHaveBeenCalled();
    fireEvent.change(morning, { target: { value: '07:15' } });
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Prøv igjen');
    expect(duration).toHaveValue(12);
    await user.click(save);
    expect(await screen.findByText('Lesetidene er lagret')).toBeVisible();
    expect(app.updateSettings).toHaveBeenCalledTimes(2);
  });
});
