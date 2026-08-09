import { expect, test } from '@playwright/test';
import { addCalendarDays, completeOnboarding, norwayToday } from './support';

test.describe('plan, fleks og refleksjon', () => {
  test('lar en fleksdag bli valgt som fri og husker valget', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Kjøres én gang på mobil.');
    const today = norwayToday();
    await completeOnboarding(page, { startDate: addCalendarDays(today, -4) });

    await expect(page.getByRole('heading', { name: 'Én økt kan få plass i dag' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ta økten' })).toBeVisible();
    await page.getByRole('button', { name: 'Velg fri' }).click();
    await expect(
      page.getByRole('heading', { name: 'Fleksdag – fri med god samvittighet' }),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Fleksdag – fri med god samvittighet' }),
    ).toBeVisible();
  });

  test('forhåndsviser, lagrer og angrer omplanlegging', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop-flyt for planverktøyet.');
    const today = norwayToday();
    await completeOnboarding(page, { startDate: today });
    await page.goto('/#/plan');

    await page.getByRole('button', { name: /Juster resten/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Juster resten av planen' });
    await dialog
      .getByLabel('Ny startdato for første ufullførte økt')
      .fill(addCalendarDays(today, 2));
    await expect(dialog.getByText(/oppgaver får ny dato/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Lagre justeringen' }).click();

    await expect(page.getByText('Resten av planen justert')).toBeVisible();
    await page.getByLabel('Velg planversjon').selectOption('original');
    await expect(page.getByText(/Du ser den opprinnelige planen/)).toBeVisible();
    await page.getByLabel('Velg planversjon').selectOption('current');
    await page.getByRole('button', { name: 'Angre siste planendring' }).click();
    await expect(page.getByText('Planendring angret')).toBeVisible();
  });

  test('autosparer dagens refleksjon og viser den i refleksjonsarkivet', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Kjøres én gang som autolagringsflyt.');
    const today = norwayToday();
    await completeOnboarding(page, { startDate: addCalendarDays(today, -6) });

    await expect(page.getByRole('heading', { name: 'Dagens refleksjon' })).toBeVisible();
    const reflection = page.getByRole('textbox', {
      name: /Det jeg kjenner mest igjen fra denne uken/,
    });
    await reflection.fill('Jeg vil holde fast i den rolige rytmen.');
    await page.getByRole('heading', { name: /God (morgen|ettermiddag|kveld)/ }).click();
    await expect(page.getByText('Lagret på denne enheten').first()).toBeVisible();

    await page.goto('/#/refleksjoner');
    await expect(page.getByRole('heading', { name: 'Refleksjoner' })).toBeVisible();
    const archivedReflection = page.getByRole('textbox', {
      name: /Det jeg kjenner mest igjen fra denne uken/,
    });
    await expect(archivedReflection).toHaveValue('Jeg vil holde fast i den rolige rytmen.');
    await page.reload();
    await expect(archivedReflection).toHaveValue('Jeg vil holde fast i den rolige rytmen.');
  });
});
