import { expect, test } from '@playwright/test';
import { completeOnboarding, norwayToday } from './support';

// Reproduce a first visit that straddles a deploy before the offline copy is ready.
test.use({ serviceWorkers: 'block' });

test('lar leseren hente en manglende side på nytt uten å miste bokmerket', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium', 'Testes i begge mobilnettleserne.');
  await completeOnboarding(page, { startDate: norwayToday(), positions: { Transitions: 96 } });
  await expect(page.getByRole('button', { name: 'Start leseøkt' })).toBeVisible();
  const booksModule = /\/assets\/BooksPage-[^/]+\.js$/;
  await page.route(booksModule, (request) => request.abort());
  await page.getByRole('link', { name: 'Bøker', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Siden kunne ikke åpnes' })).toBeFocused();
  await page.unroute(booksModule);
  await page.getByRole('button', { name: 'Last inn siden på nytt' }).click();
  await expect(page.getByRole('link', { name: 'Transitions – 42 % fullført' })).toBeVisible();
});
