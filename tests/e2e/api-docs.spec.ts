import { expect, test } from '@playwright/test';

// Public API docs: machine-readable spec + self-hosted Swagger UI, both
// reachable without a session (middleware must not redirect them to /login).

test.describe('public API docs', () => {
  test('openapi.json is served without auth and lists the bookings endpoint', async ({
    request,
  }) => {
    const res = await request.get('/api/v1/openapi.json');
    expect(res.status()).toBe(200);
    const doc = await res.json();
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths).toHaveProperty('/api/v1/bookings');
  });

  test('swagger UI renders the endpoint without a session', async ({ page }) => {
    await page.goto('/api/v1/docs');
    await expect(page).toHaveURL(/\/api\/v1\/docs/); // not redirected to /login
    await expect(page.getByText('CampReg public API').first()).toBeVisible();
    await expect(page.getByText('/api/v1/bookings').first()).toBeVisible();
  });
});
