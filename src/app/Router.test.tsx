import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeApp, makeSnapshot, renderWithApp } from '../test/app-fixtures';
import { AppRouter } from './Router';

vi.mock('./PwaUpdatePrompt', () => ({ PwaUpdatePrompt: () => null }));
vi.mock('../features/onboarding/OnboardingPage', () => ({
  OnboardingPage: () => <h1>LESERFLYT</h1>,
}));
vi.mock('../features/today/TodayPage', () => ({
  TodayPage: () => <h1>I dag-test</h1>,
}));

describe('rutevern og rotvalg', () => {
  beforeEach(() => localStorage.clear());

  it('sender en bruker uten fullført onboarding til onboarding', async () => {
    const snapshot = makeSnapshot({ onboardingCompleted: false });

    renderWithApp(<AppRouter />, makeApp(snapshot), '/plan');

    expect(await screen.findByRole('heading', { name: 'LESERFLYT' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Plan' })).not.toBeInTheDocument();
  });

  it('velger I dag som rot for en ferdig onboardet bruker', async () => {
    renderWithApp(<AppRouter />, makeApp(), '/');

    expect(await screen.findByRole('heading', { name: 'I dag-test' })).toBeVisible();
    expect(screen.getAllByRole('navigation', { name: 'Hovedmeny' })).toHaveLength(2);
  });
});
