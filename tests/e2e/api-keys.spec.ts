import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// API secret keys: settings UI create/revoke + the public booking-creation
// endpoint (POST /api/v1/bookings) authenticated by Bearer key.

test.describe('API keys + public booking API', () => {
  test('create key, create booking via API, revoke kills the key', async ({ page, request }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);
    await page.goto('/camping-wachau/settings');

    // create a key and capture the plaintext token (shown once)
    await page.getByTestId('api-key-name').fill('E2E website key');
    await page.getByTestId('api-key-create').click();
    const token = (await page.getByTestId('api-key-token').textContent())?.trim();
    expect(token).toMatch(/^crk_[0-9a-f]{32}\.[A-Za-z0-9_-]{20,64}$/);

    // the key authenticates a booking creation
    const created = await request.post('/api/v1/bookings', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        arrivalDate: '2027-08-01',
        departureDate: '2027-08-05',
        guestName: 'API Guest',
        guestEmail: 'api-guest@example.com',
      },
    });
    expect(created.status()).toBe(201);
    const body = await created.json();
    expect(body.id).toBeTruthy();
    expect(body.reservationNumber).toMatch(/^R-\d{5}$/);

    // the booking is visible in the dashboard
    await page.goto('/camping-wachau/bookings');
    await expect(page.getByText(body.reservationNumber).first()).toBeVisible();

    // validation errors surface as 422
    const invalid = await request.post('/api/v1/bookings', {
      headers: { Authorization: `Bearer ${token}` },
      data: { guestName: 'No arrival' },
    });
    expect(invalid.status()).toBe(422);

    // revoke in the UI (two-step confirm), then the key stops working
    await page.goto('/camping-wachau/settings');
    const keyRow = page.locator('li', { hasText: 'E2E website key' }).first();
    await keyRow.getByRole('button', { name: /revoke|widerrufen|zneplatnit/i }).click();
    await keyRow.getByRole('button', { name: /really|wirklich|opravdu/i }).click();
    await expect(keyRow.getByText(/revoked|widerrufen|zneplatněn/i)).toBeVisible();

    const afterRevoke = await request.post('/api/v1/bookings', {
      headers: { Authorization: `Bearer ${token}` },
      data: { arrivalDate: '2027-08-01' },
    });
    expect(afterRevoke.status()).toBe(401);
  });

  test('requests without a valid key are rejected, not redirected', async ({ request }) => {
    const noAuth = await request.post('/api/v1/bookings', {
      data: { arrivalDate: '2027-08-01' },
    });
    expect(noAuth.status()).toBe(401);

    const badKey = await request.post('/api/v1/bookings', {
      headers: { Authorization: `Bearer crk_${'a'.repeat(32)}.completely-invalid-secret-value` },
      data: { arrivalDate: '2027-08-01' },
    });
    expect(badKey.status()).toBe(401);
  });
});
