import { expect, test } from '@playwright/test';

const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
const routes = [
  { path: '/', locale: 'en', heading: 'Every guest stay, under control.' },
  { path: '/de/', locale: 'de', heading: 'Jeder Aufenthalt sicher im Griff.' },
  { path: '/cs/', locale: 'cs', heading: 'Každý pobyt hosta pod kontrolou.' },
] as const;

for (const route of routes) {
  test(`${route.locale} page is localized, responsive, and linked`, async ({ page }, testInfo) => {
    await page.goto(route.path);

    await expect(page.locator('html')).toHaveAttribute('lang', route.locale);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(route.heading);
    await expect(page.locator('main a[href$="/signup"]').first()).toHaveAttribute(
      'href',
      new URL('/signup', appUrl).href,
    );
    await expect(page.locator('img[src="/images/bookings-preview.svg"]')).toHaveAttribute('alt', /.+/);
    await expect(page.locator('script[src]')).toHaveCount(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    if (testInfo.project.name === 'mobile') {
      const menu = page.locator('.mobile-menu');
      await menu.locator('summary').click();
      await expect(menu.getByRole('link', { name: route.locale === 'de' ? 'Produkt' : route.locale === 'cs' ? 'Produkt' : 'Product' })).toBeVisible();
    } else {
      await expect(page.locator('.desktop-nav')).toBeVisible();
    }

    await page.screenshot({ path: testInfo.outputPath(`${route.locale}-page.png`), fullPage: true });
  });
}

test('locale links expose every generated language', async ({ page }) => {
  await page.goto('/');
  const language = page.locator('.language-menu');
  await language.locator('summary').click();
  await expect(language.getByRole('link', { name: 'Deutsch' })).toHaveAttribute('href', '/de/');
  await expect(language.getByRole('link', { name: 'Čeština' })).toHaveAttribute('href', '/cs/');
});
