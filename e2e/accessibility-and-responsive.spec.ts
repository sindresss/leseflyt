import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { completeOnboarding, expectNoHorizontalOverflow, norwayToday } from './support';

test.describe('tilgjengelighet og responsive flater', () => {
  test('har tastaturstyrt hopp-lenke, dialogfokus og ingen alvorlige axe-funn', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Tilgjengelighetsrevisjon kjøres én gang.',
    );
    await completeOnboarding(page, { startDate: norwayToday() });
    await page.goto('/#/i-dag');

    const skipLink = page.getByRole('link', { name: 'Hopp til hovedinnhold' });
    for (let index = 0; index < 12; index += 1) {
      if (await skipLink.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    await page.getByText('Flere valg', { exact: true }).click();
    const moveButton = page.getByRole('button', { name: /Flytt økten/ });
    await moveButton.click();
    const dialog = page.getByRole('dialog', { name: 'Flytt økten' });
    await expect(dialog.getByRole('button', { name: 'Lukk' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(moveButton).toBeFocused();

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });

  test('unngår horisontal scrolling på avtalte skjermstørrelser', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Viewport-matrisen kjøres én gang.');
    await completeOnboarding(page, { startDate: norwayToday() });

    const viewports = [
      { width: 390, height: 844, name: '390x844' },
      { width: 430, height: 932, name: '430x932' },
      { width: 768, height: 1024, name: '768x1024' },
      { width: 1440, height: 900, name: '1440x900' },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const [route, heading] of [
        ['/i-dag', /God (morgen|ettermiddag|kveld)/],
        ['/plan', 'Plan'],
        ['/boker', 'Bøker'],
        ['/innsikt', 'Innsikt'],
      ] as const) {
        await page.goto(`/#${route}`);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
      await page.screenshot({
        path: testInfo.outputPath(`responsive-${viewport.name}.png`),
        fullPage: true,
      });
    }
  });

  test('beholder innhold og handlinger ved 200 prosent tekstzoom', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Tekstzoom kontrolleres én gang.');
    await page.setViewportSize({ width: 390, height: 844 });
    await completeOnboarding(page, { startDate: norwayToday() });

    for (const [route, heading] of [
      ['/i-dag', /God (morgen|ettermiddag|kveld)/],
      ['/plan', 'Plan'],
      ['/innstillinger', 'Innstillinger'],
    ] as const) {
      await page.goto(`/#${route}`);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    await page.screenshot({ path: testInfo.outputPath('text-zoom-200.png'), fullPage: true });
  });
});
