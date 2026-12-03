import { expect, type Page } from '@playwright/test';

export interface OnboardingOptions {
  startDate?: string;
  eveningTime?: string;
  morningTime?: string;
  duration?: number;
  positions?: Partial<Record<string, number>>;
}

export function norwayToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Oslo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addCalendarDays(value: string, amount: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Ugyldig testdato: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0'))
    .join('-');
}

export async function completeOnboarding(
  page: Page,
  options: OnboardingOptions = {},
  origin = '',
): Promise<void> {
  await page.goto(`${origin}/#/onboarding`);
  await expect(page.getByRole('heading', { name: 'LESERFLYT' })).toBeVisible();

  await page.getByRole('button', { name: /Fortsett/ }).click();
  await expect(page.getByRole('heading', { name: 'Velg startdato' })).toBeVisible();
  await page.getByLabel('Startdato').fill(options.startDate ?? norwayToday());

  await page.getByRole('button', { name: /Fortsett/ }).click();
  await expect(page.getByRole('heading', { name: 'Hvor langt har du kommet?' })).toBeVisible();
  for (const [title, position] of Object.entries(options.positions ?? {})) {
    const unit = title === 'Meditations for Mortals' ? 'dagstekst' : 'side';
    await page.getByLabel(`Sist leste ${unit} for ${title}`).fill(String(position));
  }

  await page.getByRole('button', { name: /Fortsett/ }).click();
  await expect(page.getByRole('heading', { name: 'Velg lesetider' })).toBeVisible();
  if (options.eveningTime) {
    await page.getByLabel('Vanlig kveldsøkt').fill(options.eveningTime);
  }
  if (options.morningTime) {
    await page.getByLabel('Morgenøkt for Meditations').fill(options.morningTime);
  }
  if (options.duration !== undefined) {
    await page.getByLabel('Vanlig varighet').fill(String(options.duration));
  }

  await page.getByRole('button', { name: /Start leseplanen/ }).click();
  await expect(page).toHaveURL(/#\/i-dag$/);
  await expect(page.locator('#main-content')).toBeVisible();
}

export async function recordManualSession(
  page: Page,
  options: { endPosition: number; minutes: number; note?: string },
): Promise<void> {
  await page.getByText('Flere valg', { exact: true }).click();
  await page.getByRole('button', { name: /Registrer uten timer/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Registrer leseøkt' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Faktisk sluttside').fill(String(options.endPosition));
  await dialog.getByLabel('Faktisk tid i minutter').fill(String(options.minutes));
  if (options.note) {
    await dialog.getByLabel('Valgfri énlinjesnotis').fill(options.note);
  }
  await dialog.getByRole('button', { name: 'Lagre økten' }).click();
  await expect(dialog).toBeHidden();
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => {
    const root = document.documentElement;
    const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          element: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${
            element.className && typeof element.className === 'string'
              ? `.${element.className.trim().replaceAll(/\s+/g, '.')}`
              : ''
          }`,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        };
      })
      .filter(({ left, right }) => left < -1 || right > root.clientWidth + 1)
      .slice(0, 8);
    return { clientWidth: root.clientWidth, scrollWidth: root.scrollWidth, offenders };
  });
  expect(metrics.scrollWidth, JSON.stringify(metrics, null, 2)).toBeLessThanOrEqual(
    metrics.clientWidth + 1,
  );
}
