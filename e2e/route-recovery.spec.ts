import { expect, test } from '@playwright/test';
import { completeOnboarding, norwayToday } from './support';

// Reproduce a first visit that straddles a deploy before the offline copy is ready.
test.use({ serviceWorkers: 'block' });

test('kan bytte leseflate når gamle programfiler forsvinner under publisering', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium', 'Testes i begge mobilnettleserne.');
  await completeOnboarding(page, { startDate: norwayToday(), positions: { Transitions: 96 } });
  await expect(page.getByRole('button', { name: 'Start leseøkt' })).toBeVisible();
  const requestedScripts: string[] = [];
  await page.route(/\/assets\/[^/]+\.js$/, (route) => {
    requestedScripts.push(route.request().url());
    return route.fulfill({ status: 404, body: 'Ikke funnet' });
  });
  await page.getByRole('link', { name: 'Bøker', exact: true }).click();
  await page.getByRole('link', { name: 'Transitions – 42 % fullført' }).click();
  await expect(page.getByRole('heading', { name: '96 av 224 sider' })).toBeVisible();
  await page.getByRole('link', { name: 'I dag', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start leseøkt' })).toBeVisible();
  expect(requestedScripts).toEqual([]);
});
