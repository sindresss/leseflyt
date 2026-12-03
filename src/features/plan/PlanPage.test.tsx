import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDays } from '../../domain';
import { makeApp, makeSnapshot, renderWithApp, TEST_TODAY } from '../../test/app-fixtures';
import { formatDate } from '../view-helpers';
import { PlanPage } from './PlanPage';

describe('planvisninger', () => {
  it('åpner fortsettelsesuken etter uke 11 uten å legge den i originalplanen', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ planStartDate: addDays(TEST_TODAY, -77) });
    const base = snapshot.tasks[0]!;
    snapshot.tasks.push({
      ...base,
      id: 'task:continuation:transitions:1',
      kind: 'continuation',
      week: 12,
      dayIndex: 77,
      scheduledDate: TEST_TODAY,
      originalDate: TEST_TODAY,
    });
    renderWithApp(<PlanPage />, makeApp(snapshot));
    expect(screen.getByRole('heading', { name: 'Fortsettelse' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Uke 12' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Velg planversjon'), 'original');
    expect(screen.queryByRole('option', { name: 'Uke 12' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Uke 11' })).toBeVisible();
  });

  it('kan bla i mobilkalenderen uten å åpne en dag, og skiller side fra dag', async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot({ bookPositions: { transitions: 223 } });
    renderWithApp(<PlanPage />, makeApp(snapshot));
    await user.click(screen.getByRole('button', { name: 'Kalender', exact: true }));
    expect(screen.getByText('Side 224')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Neste kalenderuke' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const nextMonday = addDays(TEST_TODAY, 7);
    await user.click(
      within(screen.getByRole('group', { name: 'Dager i valgt uke' })).getByRole('button', {
        name: new RegExp('^' + formatDate(nextMonday) + ','),
      }),
    );
    const dialog = screen.getByRole('dialog', { name: formatDate(nextMonday) });
    expect(within(dialog).getByText('Utgår hvis boken er ferdig')).toBeVisible();
  });
});
