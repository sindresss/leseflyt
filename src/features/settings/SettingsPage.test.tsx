import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeApp, renderWithApp, TEST_NOW } from '../../test/app-fixtures';
import { SettingsPage } from './SettingsPage';
import { previewPlanStartDateChange } from '../../domain';

describe('planens startdato', () => {
  it('krever egen bekreftelse, viser datoendringer og lagrer uten å starte onboarding på nytt', async () => {
    const user = userEvent.setup();
    const app = makeApp();
    const { snapshot } = app;
    vi.mocked(app.previewStartDateChange).mockImplementation((date) => {
      try {
        return previewPlanStartDateChange(
          snapshot.tasks,
          snapshot.reflectionPrompts,
          [],
          snapshot.plan,
          date,
        );
      } catch {
        return null;
      }
    });
    renderWithApp(<SettingsPage />, app, '/innstillinger');
    fireEvent.change(screen.getByLabelText('Planens startdato'), {
      target: { value: '2026-09-18' },
    });
    expect(app.applyReflow).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Forhåndsvis endring' }));
    const dialog = screen.getByRole('dialog', { name: 'Endre planens startdato' });
    expect(within(dialog).getByText('90 oppgaver berøres')).toBeVisible();
    await user.click(within(dialog).getByText('Se alle datoendringer'));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(90);
    vi.mocked(app.applyReflow).mockRejectedValueOnce(new Error('Prøv igjen uten å endre data.'));
    await user.click(within(dialog).getByRole('button', { name: 'Lagre ny startdato' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Prøv igjen uten å endre data.');
    expect(dialog).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Lagre ny startdato' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(app.applyReflow).toHaveBeenLastCalledWith(
      expect.objectContaining({ planStartDateAfter: '2026-09-18' }),
      '2026-09-18',
    );
    expect(app.completeOnboarding).not.toHaveBeenCalled();
  });

  it('lar ikke en tom dato åpne en ugyldig forhåndsvisning', () => {
    renderWithApp(<SettingsPage />, makeApp(), '/innstillinger');
    fireEvent.change(screen.getByLabelText('Planens startdato'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Forhåndsvis endring' })).toBeDisabled();
  });
});

describe('backupimport i Innstillinger', () => {
  it('fullvaliderer før forhåndsvisning, krever bekreftelse og gjenoppretter fokus', async () => {
    const user = userEvent.setup();
    const app = makeApp();
    vi.mocked(app.previewBackup).mockResolvedValue({
      schema: 1,
      books: 5,
      sessions: 3,
      tasks: 90,
      reflections: 2,
      appVersion: '1.0.0',
      exportedAt: TEST_NOW,
    });
    renderWithApp(<SettingsPage />, app, '/innstillinger');

    const openImport = screen.getByRole('button', { name: /Importer sikkerhetskopi/ });
    await user.click(openImport);
    const dialog = screen.getByRole('dialog', { name: 'Importer sikkerhetskopi' });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lukk' })).toHaveFocus());

    const file = new File(['{"schemaVersion":1}'], 'leseflyt-backup.json', {
      type: 'application/json',
    });
    await user.upload(within(dialog).getByLabelText('Velg en Leseflyt-backup'), file);

    await waitFor(() => expect(app.previewBackup).toHaveBeenCalledWith(file));
    expect(await within(dialog).findByText('schemaVersion 1')).toBeVisible();
    expect(within(dialog).getByText('3')).toBeVisible();
    expect(within(dialog).getByText('2')).toBeVisible();
    const submit = within(dialog).getByRole('button', { name: 'Importer og erstatt' });
    expect(submit).toBeDisabled();

    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'Jeg forstår at nåværende data erstattes',
      }),
    );
    expect(submit).toBeEnabled();
    await user.click(submit);

    expect(app.importBackup).toHaveBeenCalledWith(file);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(openImport).toHaveFocus());
  });
});
