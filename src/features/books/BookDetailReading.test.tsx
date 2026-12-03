import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { makeApp, makeSnapshot, renderWithApp } from '../../test/app-fixtures';
import { BookDetailPage } from './BookDetailPage';

it('viser full boktittel og bevarer bokmerkets presisjon når prosentverdien avrundes', () => {
  const snapshot = makeSnapshot({ bookPositions: { transitions: 223 } });
  const book = snapshot.books.find((item) => item.id === 'transitions')!;
  renderWithApp(
    <Routes>
      <Route path="/boker/:bookId" element={<BookDetailPage />} />
    </Routes>,
    makeApp(snapshot),
    '/boker/transitions',
  );
  expect(screen.getByRole('heading', { level: 1, name: book.title })).toBeVisible();
  expect(screen.getByText(book.authors.join(' og '))).toBeVisible();
  expect(screen.getByRole('button', { name: 'Rediger bok og bokmerke' })).toHaveTextContent(
    'Rediger',
  );
  const bookmark = within(screen.getByRole('region', { name: '223 av 224 sider' }));
  expect(bookmark.getByText('99 % fullført')).toBeVisible();
  expect(bookmark.getByRole('progressbar', { name: 'Bokprogresjon' })).toHaveAttribute(
    'aria-valuenow',
    '223',
  );
});
