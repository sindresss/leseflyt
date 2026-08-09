import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeApp, makeSnapshot, renderWithApp } from '../../test/app-fixtures';
import { BooksPage } from './BooksPage';

describe('bokoversikten', () => {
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
