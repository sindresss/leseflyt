import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { makeApp, makeSnapshot, renderWithApp } from '../../test/app-fixtures';
import { BookDetailPage } from './BookDetailPage';

it('viser siste uleste side bare én gang på boksiden', () => {
  const app = makeApp(makeSnapshot({ bookPositions: { transitions: 223 } }));
  renderWithApp(
    <Routes>
      <Route path="/boker/:bookId" element={<BookDetailPage />} />
    </Routes>,
    app,
    '/boker/transitions',
  );
  const plan = within(screen.getByRole('region', { name: 'Gjenværende plan' }));
  expect(plan.getAllByText('Side 224', { exact: true })).toHaveLength(1);
  expect(plan.getAllByText('Utgår hvis boken er ferdig')).toHaveLength(11);
});

it('beholder endrede bokfelt ved feil og prøver den samlede lagringen på nytt', async () => {
  const user = userEvent.setup();
  const app = makeApp();
  vi.mocked(app.updateBook).mockRejectedValueOnce(new Error('Avslutt økten først.'));
  renderWithApp(
    <Routes>
      <Route path="/boker/:bookId" element={<BookDetailPage />} />
    </Routes>,
    app,
    '/boker/transitions',
  );
  await user.click(screen.getByRole('button', { name: 'Rediger bok og bokmerke' }));
  const dialog = within(screen.getByRole('dialog'));
  const title = dialog.getByLabelText('Kortnavn');
  const position = dialog.getByLabelText('Nåværende side');
  await user.clear(title);
  await user.type(title, 'Min utgave');
  await user.clear(position);
  await user.type(position, '7');
  await user.click(dialog.getByRole('button', { name: 'Lagre' }));
  expect(dialog.getByRole('alert')).toHaveTextContent('Avslutt økten først.');
  expect(title).toHaveValue('Min utgave');
  expect(position).toHaveValue(7);
  await user.click(dialog.getByRole('button', { name: 'Lagre' }));
  expect(app.updateBook).toHaveBeenCalledTimes(2);
  expect(app.updateBook).toHaveBeenLastCalledWith('transitions', {
    shortTitle: 'Min utgave',
    bookmarkPosition: 7,
  });
  expect(app.correctBookmark).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});
