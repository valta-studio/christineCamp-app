import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { signIn } from './helpers';

test('editing a booking updates label and dates and is audited', async ({ page }) => {
  const bookingLabel = `E2E edit-booking ${Date.now()}`;

  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  await page.getByTestId('new-booking').click();
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill('2026-08-01');
  await page.getByTestId('booking-note').fill('prefers a shaded pitch');
  // seeded accommodation types for camping-wachau (settings.accommodationTypes)
  await page.getByTestId('booking-accommodation-Zelt').click();
  await page.getByTestId('booking-accommodation-Auto').click();
  await page.getByTestId('create-booking').click();

  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await expect(row).toBeVisible();

  await row.getByTestId('booking-actions').click();
  await page.getByTestId('edit-booking').click();

  // prefilled from getBookingDetails on open
  const modal = page.getByTestId('edit-booking-modal');
  await expect(modal.getByTestId('edit-booking-label')).toHaveValue(bookingLabel);
  await expect(modal.getByTestId('edit-booking-note')).toHaveValue('prefers a shaded pitch');
  // accommodation selection persisted through create → details prefill
  await expect(modal.getByTestId('edit-booking-accommodation-Zelt')).toBeChecked();
  await expect(modal.getByTestId('edit-booking-accommodation-Auto')).toBeChecked();
  await expect(modal.getByTestId('edit-booking-accommodation-Wohnwagen')).not.toBeChecked();

  await modal.getByTestId('edit-booking-label').fill(`${bookingLabel} v2`);
  await modal.getByTestId('edit-booking-departure').fill('2026-08-05');
  await modal.getByTestId('edit-booking-note').fill('arrives late, gate code needed');
  await modal.getByTestId('edit-booking-accommodation-Auto').click();
  await modal.getByTestId('save-booking').click();
  await expect(modal).not.toBeVisible();

  const edited = page.getByTestId('booking-row').filter({ hasText: `${bookingLabel} v2` });
  await expect(edited).toBeVisible();

  // audited (Hard Rule 7)
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const rows = await client`select 1 from audit_log where action = 'booking.update'`;
  expect(rows.length).toBeGreaterThan(0);
  await client.end();
});
