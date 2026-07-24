import { expect, test } from '@playwright/test';

// Requires seeded demo data (pnpm db:seed).
const OWNER_AT = { email: 'owner@wachau.demo', password: 'campreg-demo-1234' };

test.describe('auth + tenant isolation', () => {
  test('anonymous visitors are redirected to /login', async ({ page }) => {
    await page.goto('/camping-wachau/register');
    await expect(page).toHaveURL(/\/login/);
  });

  test('member lands on their tenant after sign-in', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-?mail/i).fill(OWNER_AT.email);
    await page.getByLabel(/password|passwort|heslo/i).fill(OWNER_AT.password);
    await page.getByRole('button', { name: /sign in|anmelden|přihlásit/i }).click();
    await expect(page).toHaveURL(/\/camping-wachau\/register/);
  });

  test('member of tenant A gets 404 on tenant B routes', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-?mail/i).fill(OWNER_AT.email);
    await page.getByLabel(/password|passwort|heslo/i).fill(OWNER_AT.password);
    await page.getByRole('button', { name: /sign in|anmelden|přihlásit/i }).click();
    await expect(page).toHaveURL(/\/camping-wachau\/register/);

    const response = await page.goto('/kemp-vltava/register');
    expect(response?.status()).toBe(404);

    const checkinResponse = await page.goto('/kemp-vltava/checkin');
    expect(checkinResponse?.status()).toBe(404);
  });

  test('nonexistent tenant is indistinguishable from foreign tenant', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-?mail/i).fill(OWNER_AT.email);
    await page.getByLabel(/password|passwort|heslo/i).fill(OWNER_AT.password);
    await page.getByRole('button', { name: /sign in|anmelden|přihlásit/i }).click();
    await expect(page).toHaveURL(/\/camping-wachau\/register/);

    const response = await page.goto('/does-not-exist/register');
    expect(response?.status()).toBe(404);
  });
});
