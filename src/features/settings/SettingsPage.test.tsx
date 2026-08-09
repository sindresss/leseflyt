import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeApp, renderWithApp, TEST_NOW } from '../../test/app-fixtures';
import { SettingsPage } from './SettingsPage';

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
