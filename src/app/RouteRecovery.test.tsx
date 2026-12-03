import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { RouteRecovery } from './RouteRecovery';

function BrokenPage(): never {
  throw new Error('Test av en sidefeil');
}

it('viser et fokusert nytt forsøk og lar den neste ruten åpnes normalt', async () => {
  render(
    <MemoryRouter initialEntries={['/feil']}>
      <Link to="/boker">Til bokhyllen</Link>
      <RouteRecovery>
        <Routes>
          <Route path="/feil" element={<BrokenPage />} />
          <Route path="/boker" element={<h1>Bøker</h1>} />
        </Routes>
      </RouteRecovery>
    </MemoryRouter>,
    { onCaughtError: () => {} },
  );
  expect(screen.getByRole('heading', { name: 'Siden kunne ikke åpnes' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Last inn siden på nytt' })).toBeEnabled();
  fireEvent.click(screen.getByRole('link', { name: 'Til bokhyllen' }));
  expect(await screen.findByRole('heading', { name: 'Bøker' })).toBeVisible();
});
