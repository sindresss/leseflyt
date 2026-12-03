import { expect, test } from '@playwright/test';
import {
  addCalendarDays,
  completeOnboarding,
  norwayToday,
  recordManualSession,
  expectNoHorizontalOverflow,
} from './support';
import { format } from 'date-fns/format';
import { nb } from 'date-fns/locale/nb';
import { parseISO } from 'date-fns/parseISO';

for (const hasReading of [false, true]) {
  test(`ny dag 1 følger hele appen ${hasReading ? 'etter prøveøkt' : 'uten aktivitet'}`, async ({
    page,
  }) => {
    const today = norwayToday();
    const start = addCalendarDays(today, 14);
    const displayDate = (date: string, pattern: string) =>
      format(parseISO(date), pattern, { locale: nb });
    await completeOnboarding(page, { startDate: today });
    if (hasReading) await recordManualSession(page, { endPosition: 5, minutes: 8 });
    await page.goto('/#/innstillinger');
    await page.getByLabel('Planens startdato').fill(start);
    await page.getByRole('button', { name: 'Forhåndsvis endring' }).click();
    const dialog = page.getByRole('dialog', { name: 'Endre planens startdato' });
    await expect(dialog.getByText(`${hasReading ? 89 : 90} oppgaver berøres`)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await dialog.getByRole('button', { name: 'Lagre ny startdato' }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByLabel('Planens startdato')).toHaveValue(start);
    await page.goto('/#/i-dag');
    await expect(
      page.getByText(
        new RegExp(
          `Neste planlagte økt er ${displayDate(addCalendarDays(start, hasReading ? 1 : 0), 'EEEE d. MMMM')}`,
        ),
      ),
    ).toBeVisible();
    await page.goto('/#/plan');
    const period = (date: string) =>
      `${displayDate(date, 'd. MMMM')}–${displayDate(addCalendarDays(date, 76), 'd. MMMM yyyy')}`;
    await expect(page.getByText(period(start), { exact: true })).toBeVisible();
    await page.getByLabel('Velg planversjon').selectOption('original');
    await expect(page.getByText(period(today), { exact: true })).toBeVisible();
    await page.goto('/#/boker');
    const transitions = page.getByRole('link', { name: /^Transitions –/ });
    await expect(
      transitions.getByText(displayDate(addCalendarDays(start, hasReading ? 1 : 0), 'd. MMM'), {
        exact: true,
      }),
    ).toBeVisible();
    await page.goto('/#/innsikt');
    await expect(
      page.getByRole('heading', { name: `${hasReading ? 5 : 0} av 1040 sider` }),
    ).toBeVisible();
    await expect(
      page.getByText(displayDate(addCalendarDays(start, 76), 'd. MMMM yyyy'), { exact: true }),
    ).toBeVisible();
    await page.goto('/#/plan');
    await page.getByRole('button', { name: 'Angre siste planendring' }).click();
    await page.goto('/#/innstillinger');
    await expect(page.getByLabel('Planens startdato')).toHaveValue(today);
  });
}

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
    await dialog.getByText('Se alle datoendringer').click();
    await expect(
      dialog.getByRole('list', { name: 'Datoendringer for leseoppgaver' }).getByRole('listitem'),
    ).toHaveCount(90);
    await expect(
      dialog.getByRole('list', { name: 'Datoendringer for skrivefelt' }).getByRole('listitem'),
    ).toHaveCount(22);
    await expect(dialog.getByRole('button', { name: 'Lagre justeringen' })).toBeInViewport();
    await dialog.getByRole('button', { name: 'Lagre justeringen' }).click();

    await expect(page.getByText('Resten av planen justert')).toBeVisible();
    await page.getByLabel('Velg planversjon').selectOption('original');
    await expect(page.getByText(/Du ser den opprinnelige planen/)).toBeVisible();
    await page.getByLabel('Velg planversjon').selectOption('current');
    await page.getByRole('button', { name: 'Angre siste planendring' }).click();
    await expect(page.getByText('Planendring angret')).toBeVisible();
  });

  test('beholder et ferskt boknotat når leseren går rett videre til en annen bok', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'mobile-webkit',
      'Mobil WebKit kontrollerer umiddelbart bokbytte.',
    );
    await completeOnboarding(page, { startDate: norwayToday() });
    await page.goto('/#/boker/transitions');
    await page
      .getByRole('textbox', { name: 'Notater om Transitions' })
      .fill('Notert før jeg legger fra meg boken.');
    await page.getByRole('link', { name: 'Alle bøker' }).click();
    await page.getByRole('link', { name: /^Vinboken –/ }).click();
    await expect(page.getByRole('textbox', { name: 'Notater om Vinboken' })).toHaveValue('');
    await page.getByRole('link', { name: 'Alle bøker' }).click();
    await page.getByRole('link', { name: /^Transitions –/ }).click();
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Notater om Transitions' })).toHaveValue(
      'Notert før jeg legger fra meg boken.',
    );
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
    await page.getByRole('heading', { name: /^God (morgen|formiddag|ettermiddag|kveld)/ }).click();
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
