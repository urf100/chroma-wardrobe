import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function onboard(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('radio', { name: 'Damen' }).click();
}

async function doQuiz(page: Page) {
  await page.getByRole('button', { name: 'Farbtyp bestimmen' }).click();
  await page.getByRole('button', { name: /Nur Quiz/ }).click();
  const answers = [/^Sehr hell/, /^Aschblond/, /^Hellblau/, /^Weich und/, /^Eher blau/, /^Ich verbrenne/, /^Silber/, /^Reinweiß/, /^Rosé/, /^Sanftes Rauchblau/, /^Helles Steingrau/, /^Wirkt hart/, /^Zarte Pastell/];
  for (const a of answers) {
    await page.getByRole('radio', { name: a }).first().click();
  }
  await expect(page).toHaveURL(/ergebnis/);
}

test('Quiz → Ergebnis → Mein Typ → Looks', async ({ page }) => {
  await onboard(page);
  await doQuiz(page);
  await expect(page.getByRole('heading', { name: 'Dein Ergebnis' })).toBeVisible();
  await expect(page.getByText('Heller Sommer').first()).toBeVisible();
  await expect(page.getByText(/Dein Unterton wirkt eher kühl, weil/)).toBeVisible();
  await page.getByRole('button', { name: /Passt! Zeig mir Looks/ }).click();
  await expect(page.getByRole('heading', { name: 'Looks für dich' })).toBeVisible();
  await page.locator('a[href*="/outfits/look/"]').first().click();
  await expect(page.getByRole('heading', { name: 'Die Teile' })).toBeVisible();
});

test('Typ manuell wählen und im Shop eine Jacke finden', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Ich kenne meinen Typ schon' }).click();
  await page.getByRole('link', { name: /Warmer Herbst/ }).click();
  await page.getByRole('button', { name: 'Als meinen Typ wählen' }).click();
  await page.getByRole('link', { name: 'Shop', exact: true }).click();
  await page.getByRole('searchbox').fill('Ich suche eine Jacke');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Farben, nach denen du suchen kannst' })).toBeVisible();
  await expect(page.getByText(/^\d+ passende Teile$/)).toBeVisible();
  await expect(page.locator('a[target="_blank"][href*="uniqlo"]').first()).toBeVisible();
});

test('Kleiderschrank: Teil anlegen und bewerten', async ({ page }) => {
  await page.goto('./#/typ/info/cool-winter');
  await page.getByRole('button', { name: 'Als meinen Typ wählen' }).click();
  await expect(page).toHaveURL(/#\/typ$/);
  await page.goto('./#/schrank/neu');
  await page.getByRole('radio', { name: 'Farbwähler' }).click();
  await page.getByLabel('Hex-Wert').fill('#E07A1F');
  await expect(page.getByText('Eher nicht').first()).toBeVisible();
  await expect(page.getByText('So trägst du es trotzdem')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/schrank$/);
  await expect(page.getByText('Grundgarderobe')).toBeVisible();
});

test('Geteilter Link enthält nur den Typ', async ({ page }) => {
  await page.goto('./?typ=deep-winter');
  await expect(page.getByRole('heading', { name: 'Geteilter Farbtyp' })).toBeVisible();
  await expect(page.getByText('Dunkler Winter').first()).toBeVisible();
});

for (const path of ['#/start', '#/typ/info/soft-summer', '#/shop', '#/outfits', '#/schrank', '#/lernen', '#/einstellungen', '#/test/selfie']) {
  test(`Barrierefreiheit (axe): ${path}`, async ({ page }) => {
    await page.goto('./#/typ/info/soft-summer');
    await page.getByRole('button', { name: 'Als meinen Typ wählen' }).click();
    await expect(page).toHaveURL(/#\/typ$/);
    await page.goto('./' + path);
    await page.waitForTimeout(600);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
  });
}

test('Gesichtserkennung lädt lokal und meldet „kein Gesicht“ bei einem Bild ohne Gesicht', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) external.push(r.url()); });
  await page.goto('./#/test/selfie');
  await page.locator('input[type="file"]:not([capture])').setInputFiles('public/icon-512.png');
  await expect(page.getByText(/kein Gesicht erkennen/)).toBeVisible({ timeout: 40_000 });
  // Foto und Modell bleiben lokal: keine Anfragen an fremde Server
  expect(external).toEqual([]);
});
