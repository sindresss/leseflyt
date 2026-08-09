import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../../test/app-fixtures';
import { InsightsPage } from './InsightsPage';

describe('Innsikt', () => {
  it('viser null aktivitet uten falske stolper og holder sekundære tall samlet', () => {
    renderWithApp(<InsightsPage />, undefined, '/innsikt');

    const rhythm = screen.getByRole('list', { name: 'Aktive lesedager per planuke' });
    expect(within(rhythm).getAllByRole('listitem')).toHaveLength(11);
    expect(rhythm.querySelectorAll('.is-empty')).toHaveLength(11);
    expect(screen.getByText('Flere tall')).toBeVisible();
    expect(screen.getByRole('link', { name: /Refleksjoner/ })).toHaveAttribute(
      'href',
      '/refleksjoner',
    );
  });
});
