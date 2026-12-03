import { expect, test, type Download, type Locator, type Page } from '@playwright/test';
import { offlineTest } from './offline-fixture';
import { completeOnboarding, norwayToday, recordManualSession } from './support';

interface CapturedDownload {
  download: Download;
  content: string;
}

async function installDownloadCapture(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scope = globalThis as typeof globalThis & {
      __leseflytDownloadBodies?: string[];
      __leseflytDownloadCaptureInstalled?: boolean;
    };
    if (scope.__leseflytDownloadCaptureInstalled) return;
    scope.__leseflytDownloadCaptureInstalled = true;
    scope.__leseflytDownloadBodies = [];
    const createObjectUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (object: Blob | MediaSource): string => {
      if (object instanceof Blob) {
        void object.text().then((content) => scope.__leseflytDownloadBodies?.push(content));
      }
      return createObjectUrl(object);
    };
  });
}

async function downloadFrom(page: Page, buttonName: string | RegExp): Promise<CapturedDownload> {
  await installDownloadCapture(page);
  const initialCount = await downloadCaptureCount(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: buttonName }).click(),
  ]);
  await expect.poll(() => downloadCaptureCount(page)).toBe(initialCount + 1);
  const content = await page.evaluate(
    (index) =>
      (
        globalThis as typeof globalThis & {
          __leseflytDownloadBodies?: string[];
        }
      ).__leseflytDownloadBodies?.[index] ?? '',
    initialCount,
  );
  return { download, content };
}

async function downloadCaptureCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (
        globalThis as typeof globalThis & {
          __leseflytDownloadBodies?: string[];
        }
      ).__leseflytDownloadBodies?.length ?? 0,
  );
}

async function setJsonFile(input: Locator, filename: string, content: string): Promise<void> {
  await input.evaluate(
    (element, file) => {
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([file.content], file.filename, {
          type: 'application/json',
        }),
      );
      (element as HTMLInputElement).files = transfer.files;
      element.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { filename, content },
  );
}

test.describe('data, ruter og PWA', () => {
  test('eksporterer data og importerer en validert backup atomisk', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Filflyt kjøres én gang.');
    await completeOnboarding(page, { startDate: norwayToday() });
    await recordManualSession(page, {
      endPosition: 5,
      minutes: 8,
      note: 'Linje med «norske» tegn',
    });
    await page.goto('/#/innstillinger');

    const backupResult = await downloadFrom(page, /Last ned sikkerhetskopi/);
    expect(backupResult.download.suggestedFilename()).toMatch(
      /^leseflyt-backup-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const backupText = backupResult.content;
    const backup = JSON.parse(backupText) as {
      schemaVersion: number;
      books: unknown[];
      tasks: unknown[];
      sessions: unknown[];
      settings: { name: string };
    };
    expect(backup).toMatchObject({ schemaVersion: 1 });
    expect(backup.books).toHaveLength(5);
    expect(backup.tasks).toHaveLength(90);
    expect(backup.sessions).toHaveLength(1);

    const csv = (await downloadFrom(page, /Eksporter lesehistorikk/)).content;
    expect(csv).toContain('"Dato";"Bok";"Startposisjon"');
    expect(csv).toContain('Linje med «norske» tegn');
    const markdown = (await downloadFrom(page, /Eksporter refleksjoner/)).content;
    expect(markdown).toContain('# Refleksjoner');
    const calendar = (await downloadFrom(page, /Eksporter kalender/)).content;
    expect(calendar).toContain('BEGIN:VCALENDAR');
    expect(calendar).toContain('X-WR-TIMEZONE:Europe/Oslo');
    expect(calendar).toContain('DTSTART;TZID=Europe/Oslo:');
    expect(calendar).toContain('UID:');

    await page.getByLabel('Navn').fill('Midlertidig navn');
    await page.getByRole('button', { name: 'Lagre profil' }).click();
    await expect(page.getByText('Endringene er lagret')).toBeVisible();

    await page.getByRole('button', { name: /Importer sikkerhetskopi/ }).click();
    let dialog = page.getByRole('dialog', { name: 'Importer sikkerhetskopi' });
    await setJsonFile(
      dialog.locator('input[type="file"]'),
      backupResult.download.suggestedFilename(),
      backupText,
    );
    await expect(dialog.getByText('schemaVersion 1')).toBeVisible();
    await dialog.getByLabel('Jeg forstår at nåværende data erstattes').check();
    await dialog.getByRole('button', { name: 'Importer og erstatt' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByLabel('Navn')).toHaveValue(backup.settings.name);

    await page.getByRole('button', { name: /Importer sikkerhetskopi/ }).click();
    dialog = page.getByRole('dialog', { name: 'Importer sikkerhetskopi' });
    await setJsonFile(
      dialog.locator('input[type="file"]'),
      'future-schema.json',
      JSON.stringify({ ...backup, schemaVersion: 99 }),
    );
    await expect(dialog.getByRole('alert')).toContainText(/skjemaversjon/);
    await expect(dialog.getByRole('button', { name: 'Importer og erstatt' })).toBeDisabled();
    await expect(page.getByLabel('Navn')).toHaveValue(backup.settings.name);
  });

  test('åpner alle offentlige hash-ruter direkte', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Rutesjekken trenger bare én nettleser.',
    );
    await completeOnboarding(page, { startDate: norwayToday() });

    const routes: Array<[string, string]> = [
      ['/plan', 'Plan'],
      ['/boker', 'Bøker'],
      ['/boker/transitions', 'Transitions: Making Sense of Life’s Changes'],
      ['/innsikt', 'Innsikt'],
      ['/refleksjoner', 'Refleksjoner'],
      ['/innstillinger', 'Innstillinger'],
    ];
    for (const [route, heading] of routes) {
      await page.goto(`/#${route}`);
      await expect(page).toHaveURL(new RegExp(`#${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }

    await page.goto('/#/finnes-ikke');
    await expect(page).toHaveURL(/#\/i-dag$/);
  });

  offlineTest(
    'har installasjonsmanifest og kan lastes på nytt offline',
    async ({ page, offlineOrigin }, testInfo) => {
      test.skip(
        testInfo.project.name === 'mobile-chromium',
        'Offline testes i Chromium på desktop og WebKit på mobil.',
      );
      await completeOnboarding(page, { startDate: norwayToday() }, offlineOrigin.url);
      await page.goto(`${offlineOrigin.url}/#/boker`);
      expect(new URL(page.url()).origin).toBe(offlineOrigin.url);
      const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
      expect(manifestHref).toBeTruthy();
      const manifestResponse = await page.request.get(
        new URL(manifestHref!, page.url()).toString(),
      );
      expect(manifestResponse.ok()).toBe(true);
      const manifest = (await manifestResponse.json()) as {
        display: string;
        icons: Array<{ sizes: string; purpose?: string }>;
      };
      expect(manifest.display).toBe('standalone');
      expect(manifest.icons.some((icon) => icon.sizes === '192x192')).toBe(true);
      expect(
        manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'),
      ).toBe(true);

      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await page.reload();
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);
      const coverImages = page.locator('.book-cover img');
      await expect(coverImages).toHaveCount(5);
      for (let index = 0; index < 5; index += 1) {
        await coverImages.nth(index).scrollIntoViewIfNeeded();
      }
      await expect
        .poll(() =>
          coverImages.evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
            ),
          ),
        )
        .toBe(true);
      await expect(
        page.evaluate(async () => {
          const images = Array.from(document.querySelectorAll<HTMLImageElement>('.book-cover img'));
          const cachedImages = await Promise.all(
            images.map((image) =>
              caches.match(image.currentSrc || image.src, { ignoreSearch: true }),
            ),
          );
          return cachedImages.every(Boolean);
        }),
      ).resolves.toBe(true);

      await offlineOrigin.disconnect();
      await expect(page.request.get(offlineOrigin.url, { timeout: 3000 })).rejects.toThrow();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: 'Bøker' })).toBeVisible();
      const offlineCoverImages = page.locator('.book-cover img');
      await expect(offlineCoverImages).toHaveCount(5);
      await expect(page.locator('.book-cover--fallback')).toHaveCount(0);
      for (let index = 0; index < 5; index += 1) {
        await offlineCoverImages.nth(index).scrollIntoViewIfNeeded();
      }
      await expect
        .poll(() =>
          offlineCoverImages.evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
            ),
          ),
        )
        .toBe(true);
    },
  );
});
