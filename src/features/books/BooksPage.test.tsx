import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  makeApp,
  makeSnapshot,
  renderWithApp,
  TEST_NOW,
  TEST_TODAY,
} from '../../test/app-fixtures';
import { BookDetailPage } from './BookDetailPage';
import { BooksPage } from './BooksPage';

describe('bokoversikten', () => {
  it('viser en ferdig bok uten nye mål og lar en notis fjernes uten å endre lesetiden', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ bookPositions: { transitions: 224 } });
    snapshot.sessions.push({
      id: 'session:notes',
      taskId: snapshot.tasks.find((t) => t.bookId === 'transitions')!.id,
      bookId: 'transitions',
      state: 'completed',
      mode: 'normal',
      activityDate: TEST_TODAY,
      startedAt: TEST_NOW,
      endedAt: TEST_NOW,
      accumulatedPauseSeconds: 0,
      activeSeconds: 479,
      startPosition: 220,
      endPosition: 224,
      note: 'Husk dette',
      timerHidden: false,
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
    });
    const app = makeApp(snapshot);
    renderWithApp(
      <Routes>
        <Route path="/boker/:bookId" element={<BookDetailPage />} />
      </Routes>,
      app,
      '/boker/transitions',
    );
    expect(screen.getByText('Boken er ferdig')).toBeVisible();
    expect(screen.getByText('Ingen gjenværende økter.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Husk dette/ }));
    await user.clear(screen.getByLabelText('Notis'));
    await user.click(screen.getByRole('button', { name: 'Lagre endring' }));
    expect(app.editSession).toHaveBeenCalledWith('session:notes', { endPosition: 224, note: '' });
  });
  it('viser ekte omslag og prosent sammen med faktisk bokmerke', () => {
    const snapshot = makeSnapshot({ bookPositions: { transitions: 112 } });
    renderWithApp(<BooksPage />, makeApp(snapshot), '/boker');

    expect(document.querySelectorAll('.book-cover img')).toHaveLength(5);
    const book = screen.getByRole('link', { name: 'Transitions – 50 % fullført' });
    expect(book.querySelector('img')).toBeVisible();
    expect(within(book).queryByRole('img')).not.toBeInTheDocument();

    const progress = within(book).getByRole('progressbar', { name: '112 av 224 sider' });
    expect(progress).toHaveAttribute('aria-valuenow', '112');
    expect(progress).toHaveAttribute('aria-valuemax', '224');
    expect(progress).toHaveAttribute('aria-valuetext', '50 % fullført');
    expect(within(book).getByText('50 % fullført')).toBeVisible();
  });
});
