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
        ['/i-dag', /^God (morgen|formiddag|ettermiddag|kveld)/],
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
      ['/i-dag', /^God (morgen|formiddag|ettermiddag|kveld)/],
      ['/plan', 'Plan'],
      ['/boker', 'Bøker'],
      ['/boker/transitions', 'Transitions'],
      ['/innstillinger', 'Innstillinger'],
    ] as const) {
      await page.goto(`/#${route}`);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      if (route === '/boker') {
        await expect(page.getByText('0 % fullført')).toHaveCount(5);
        const rowsFit = await page
          .locator('.book-list-item')
          .evaluateAll((rows) => rows.every((row) => row.scrollWidth <= row.clientWidth));
        expect(rowsFit).toBe(true);
      }

      if (route.startsWith('/boker')) {
        await page.screenshot({
          path: testInfo.outputPath(`text-zoom-200-${route.replaceAll('/', '-')}.png`),
          fullPage: true,
        });
      }
    }

    await page.screenshot({ path: testInfo.outputPath('text-zoom-200.png'), fullPage: true });
  });

  test('holder hele onboarding innenfor iPhone-flaten', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-webkit', 'iPhone-reflow kontrolleres i WebKit.');
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto('/#/onboarding');

    const expectSafeOnboardingFrame = async () => {
      await expect(page.locator('.onboarding-shell')).toBeVisible();
      const rootMetrics = await page.evaluate(() => {
        const root = document.documentElement;
        return {
          clientWidth: root.clientWidth,
          scrollWidth: root.scrollWidth,
        };
      });
      const frames = [];
      for (const selector of [
        '.onboarding-progress',
        '.onboarding-stage > *',
        '.onboarding-actions',
      ]) {
        const element = page.locator(selector);
        await expect(element, selector).toBeVisible();
        const box = await element.boundingBox();
        if (!box) throw new Error(`Mangler ramme for onboarding-element: ${selector}`);
        frames.push({ selector, left: box.x, right: box.x + box.width, top: box.y });
      }

      expect(rootMetrics.scrollWidth).toBeLessThanOrEqual(rootMetrics.clientWidth + 1);
      expect(frames[0]?.top).toBeGreaterThanOrEqual(11);
      for (const frame of frames) {
        expect(frame.left, frame.selector).toBeGreaterThanOrEqual(15);
        expect(frame.right, frame.selector).toBeLessThanOrEqual(rootMetrics.clientWidth - 15);
      }
    };

    await expect(page.getByRole('heading', { name: 'LESERFLYT' })).toBeVisible();
    await expectSafeOnboardingFrame();

    await page.getByRole('button', { name: 'Fortsett' }).click();
    await page.getByLabel('Startdato').fill(norwayToday());
    await expectSafeOnboardingFrame();

    await page.getByRole('button', { name: 'Fortsett' }).click();
    await expect(page.getByRole('heading', { name: 'Hvor langt har du kommet?' })).toBeVisible();
    await expectSafeOnboardingFrame();

    await page.getByRole('button', { name: 'Fortsett' }).click();
    await expect(page.getByRole('heading', { name: 'Velg lesetider' })).toBeVisible();
    await expectSafeOnboardingFrame();

    await page.getByRole('button', { name: 'Start leseplanen' }).click();
    await page.goto('/#/plan');
    for (const select of await page
      .locator('.compact-select select, .week-navigator select')
      .all()) {
      const box = await select.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
});
