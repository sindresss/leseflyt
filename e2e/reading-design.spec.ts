import { expect, test, type Locator, type Page } from '@playwright/test';
import { format } from 'date-fns/format';
import { nb } from 'date-fns/locale/nb';
import { completeOnboarding, expectNoHorizontalOverflow, norwayToday } from './support';

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
}

async function expectSingleLine(label: Locator) {
  const lines = await label.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set(
      [...range.getClientRects()]
        .filter((rect) => rect.width > 0)
        .map((rect) => Math.round(rect.top)),
    ).size;
  });
  expect(lines).toBe(1);
}

async function expectUnstretchedCover(cover: Locator) {
  await expect(cover).toBeVisible();
  await expect
    .poll(() =>
      cover.evaluate((node) => {
        const image = node as HTMLImageElement;
        if (!image.complete || !image.naturalWidth || !image.naturalHeight) return false;
        const rect = image.getBoundingClientRect();
        const naturalRatio = image.naturalWidth / image.naturalHeight;
        return naturalRatio < 1 && Math.abs(rect.width / rect.height - naturalRatio) < 0.035;
      }),
    )
    .toBe(true);
}

async function capture(page: Page, name: string) {
  if (process.env.CAPTURE_READING_DESIGN !== '1') return;
  await page.screenshot({
    path: `output/playwright/design-review/${name}.jpg`,
    type: 'jpeg',
    quality: 83,
    scale: 'css',
    animations: 'disabled',
  });
}

test('holder dagens bok, hyllen og bokdetaljen lesbare og trykkbare på iPhone', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-webkit', 'Kontrolleres i mobil WebKit.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  const today = norwayToday();
  await completeOnboarding(page, { startDate: today, positions: { Transitions: 96 } });
  const nav = page.getByRole('navigation', { name: 'Hovedmeny' });
  const links = nav.getByRole('link');
  const current = nav.locator('a[aria-current="page"]');
  await expect(links).toHaveCount(5);
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAccessibleName('I dag');
  for (const link of await links.all()) {
    await expectTouchTarget(link);
    await expectSingleLine(link.locator('span'));
  }

  const start = page.getByRole('button', { name: /Start leseøkt/ });
  await expectTouchTarget(start);
  await expectSingleLine(start.locator('span'));
  await expect(start).toBeInViewport({ ratio: 1 });
  const buttonBox = await start.boundingBox();
  const navBox = await nav.boundingBox();
  if (!buttonBox || !navBox) throw new Error('Mangler hovedhandling eller bunnmeny.');
  expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(navBox.y);
  await expectUnstretchedCover(page.getByRole('article').first().locator('img').first());
  await expect(page.getByText('Side 97–114', { exact: true })).toBeVisible();
  await capture(page, '01-i-dag-lys');

  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await nav.getByRole('link', { name: 'Bøker' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAccessibleName('Bøker');
  const book = page.getByRole('link', { name: 'Transitions – 42 % fullført' });
  await expect(book).toContainText('96 av 224 sider');
  await expect(book).toContainText(format(new Date(`${today}T12:00:00`), 'd. MMM', { locale: nb }));
  await expectUnstretchedCover(book.locator('img'));
  await expectNoHorizontalOverflow(page);
  await capture(page, '02-boker-mork');

  await book.click();
  await expect(page).toHaveURL(/#\/boker\/transitions$/);
  const edit = page.getByRole('button', { name: 'Rediger bok og bokmerke' });
  await expectTouchTarget(edit);
  await expectUnstretchedCover(page.getByRole('main').locator('header img').first());
  await expect(current).toHaveAccessibleName('Bøker');
  await capture(page, '03-bokdetalj-mork');
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoHorizontalOverflow(page);
  await expectTouchTarget(edit);
});
