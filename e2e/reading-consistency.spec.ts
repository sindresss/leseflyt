import { expect, test } from '@playwright/test';
import { completeOnboarding, addCalendarDays, norwayToday, recordManualSession } from './support';

test('én kort fleksøkt er nok, også når appen åpnes igjen', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-webkit', 'Fleksdag på iPhone-størrelse.');
  await completeOnboarding(page, { startDate: addCalendarDays(norwayToday(), -4) });
  await page.getByRole('button', { name: 'Ta økten' }).click();
  await page.getByRole('button', { name: /Normal økt/ }).click();
  await page.getByRole('button', { name: /Avslutt økt/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Avslutt leseøkten' });
  await dialog.getByLabel('Faktisk sluttside').fill('5');
  await dialog.getByRole('button', { name: 'Lagre økten' }).click();
  await expect(page).toHaveURL(/#\/i-dag$/);
  await page.reload();
  await expect(
    page.getByRole('region', { name: 'Du er ferdig for i dag.' }).getByText('Side 1–5'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ta økten' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Neste lesestund' })).toBeVisible();
});

test('en allerede åpen bokside får bokmerket fra en annen fane', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'To samtidige faner i samme nettleser.');
  await completeOnboarding(page);
  const book = await context.newPage();
  await book.goto('/#/boker/transitions');
  await expect(book.getByRole('heading', { name: '0 av 224 sider' })).toBeVisible();
  await recordManualSession(page, { endPosition: 18, minutes: 15 });
  await expect(book.getByRole('heading', { name: '18 av 224 sider' })).toBeVisible();
});
