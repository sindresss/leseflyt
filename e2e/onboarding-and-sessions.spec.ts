import { expect, test } from '@playwright/test';
import { completeOnboarding, norwayToday } from './support';

test.describe('onboarding og leseøkter', () => {
  test('bevarer onboarding-utkast gjennom refresh og fullfører fire steg', async ({ page }) => {
    const today = norwayToday();

    await page.goto('/#/onboarding');
    await page.getByRole('button', { name: /Fortsett/ }).click();
    await page.getByLabel('Startdato').fill(today);
    await page.reload();

    await expect(page.getByRole('heading', { name: 'Velg startdato' })).toBeVisible();
    await expect(page.getByLabel('Startdato')).toHaveValue(today);
    await page.getByRole('button', { name: /Fortsett/ }).click();
    const position = page.getByLabel('Sist leste side for Transitions');
    await position.fill('225');
    await expect(position).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Transitions: Velg et heltall fra 0 til 224.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Fortsett/ })).toBeDisabled();
    await position.fill('12');
    await page.reload();

    await expect(page.getByRole('heading', { name: 'Hvor langt har du kommet?' })).toBeVisible();
    await expect(page.getByLabel('Sist leste side for Transitions')).toHaveValue('12');
    await page.getByRole('button', { name: /Fortsett/ }).click();
    await page.getByLabel('Vanlig varighet').fill('24');
    await page.getByRole('button', { name: /Start leseplanen/ }).click();

    await expect(page).toHaveURL(/#\/i-dag$/);
    await expect(page.getByText('Bokmerke 12 av 224')).toBeVisible();
  });

  test('gjenoppretter en aktiv økt og lagrer første fullførte økt', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Kjøres én gang som full øktflyt.');
    await completeOnboarding(page, { startDate: norwayToday() });

    await page.getByRole('button', { name: /Start leseøkt/ }).click();
    await expect(page.getByRole('heading', { name: 'Side 1–18' })).toBeVisible();
    await page.getByRole('button', { name: /Normal økt/ }).click();
    await expect(page.getByRole('heading', { name: 'Fra side 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Fra side 1' })).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Fortsett' })).toBeVisible();
    await page.getByRole('button', { name: 'Fortsett' }).click();

    await page.getByRole('button', { name: /Avslutt økt/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Avslutt leseøkten' });
    await expect(dialog).toBeVisible();
    const endPosition = dialog.getByLabel('Faktisk sluttside');
    await expect(endPosition).toHaveValue('');
    await expect(dialog.getByRole('button', { name: 'Lagre økten' })).toBeDisabled();
    await endPosition.fill('18');
    await dialog.getByLabel('Valgfri énlinjesnotis').fill('Første rolige økt');
    await dialog.getByRole('button', { name: 'Lagre økten' }).click();

    await expect(page).toHaveURL(/#\/i-dag$/);
    await expect(page.getByRole('heading', { name: 'Du er ferdig for i dag.' })).toBeVisible();
    const receipt = page.getByRole('region', { name: 'Du er ferdig for i dag.' });
    await expect(receipt.getByText('Side 1–18')).toBeVisible();
    await expect(receipt.getByText('Side 19–36')).toBeHidden();
    await expect(
      page.getByRole('region', { name: 'Neste lesestund' }).getByText('Side 19–36'),
    ).toBeVisible();
    await page.goto('/#/boker/transitions');
    await expect(page.getByRole('heading', { name: '18 av 224 sider' })).toBeVisible();
    await expect(page.getByText('Første rolige økt')).toBeVisible();
  });

  test('klassifiserer fem sider som en kort økt', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-webkit', 'WebKit-smoke for kort økt.');
    await completeOnboarding(page, { startDate: norwayToday() });

    await page.getByText('Flere valg', { exact: true }).click();
    await page.getByRole('button', { name: /Kort økt · 8 minutter/ }).click();
    await expect(page.getByRole('heading', { name: 'Fra side 1' })).toBeVisible();
    await page.getByRole('button', { name: /Avslutt økt/ }).click();

    const dialog = page.getByRole('dialog', { name: 'Avslutt leseøkten' });
    const endPosition = dialog.getByLabel('Faktisk sluttside');
    await endPosition.fill('5');
    await expect(endPosition).toHaveValue('5');
    await dialog.getByRole('button', { name: 'Lagre økten' }).click();

    await expect(page).toHaveURL(/#\/i-dag$/);
    await expect(page.getByText('Kort økt gjennomført', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Du er ferdig for i dag.' }).getByText('Side 1–5'),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Neste lesestund' }).getByText('Side 6–23'),
    ).toBeVisible();
  });
});
