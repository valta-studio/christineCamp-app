import { expect, test } from '@playwright/test';
import { buildMrz } from '../fixtures/mrz/builder';
import { drawSignature, signIn } from './helpers';

// Task 2.5 AC: e2e with the scan SDK mocked (mock DocumentScanner = MRZ text);
// fields land pre-filled on the reception screen; images never uploaded.

const GUEST_MRZ = buildMrz({
  format: 'TD3',
  issuingState: 'DEU',
  docNumber: 'X7654321',
  nationality: 'DEU',
  birth: '900505',
  sex: 'F',
  expiry: '330101',
  primary: 'SELFCHECK',
  secondary: ['GRETA'],
});

test('pre-arrival link → guest wizard → reception arrivals confirm → register entry', async ({
  page,
}) => {
  const bookingLabel = `E2E self-checkin ${Date.now()}`;

  // 1) reception creates the booking and generates the pre-arrival link
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill('2026-07-17');
  await page.getByTestId('booking-departure').fill('2026-07-20');
  await page.getByTestId('create-booking').click();

  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await row.getByTestId('generate-link').click();
  const link = await row.getByTestId('checkin-link').innerText();
  expect(link).toMatch(/\/c\/[0-9a-f]{32}\./);

  // 2) the guest opens the link (no session required) and completes the wizard
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByTestId('self-checkin-wizard')).toBeVisible();

  // the scanner is the mocked DocumentScanner: MRZ text in, fields out —
  // there is no image capture anywhere in the wizard
  await expect(page.locator('input[type="file"]')).toHaveCount(0);

  await page.getByTestId('guest-mrz').fill(GUEST_MRZ);
  await page.getByTestId('scan-document').click();

  // scan prefilled the details step
  await expect(page.getByTestId('f-lastName')).toHaveValue('SELFCHECK');
  await expect(page.getByTestId('f-firstName')).toHaveValue('GRETA');
  await expect(page.getByTestId('f-birthDate')).toHaveValue('1990-05-05');
  await expect(page.getByTestId('f-documentNumber')).toHaveValue('X7654321');
  await expect(page.getByTestId('f-nationality')).toHaveValue('DEU');

  // AT-required remainder: gender, address, departure
  await page.getByTestId('f-gender').selectOption('weiblich');
  await page.getByTestId('f-street').fill('Musterweg 1');
  await page.getByTestId('f-city').fill('Berlin');
  await page.getByTestId('f-postal').fill('10115');
  await page.getByTestId('f-addressCountry').fill('Deutschland');
  await page.getByTestId('f-departureDate').fill('2026-07-20');
  await page.getByTestId('to-family').click();

  // family member row
  await page.getByTestId('add-family').click();
  await page.getByTestId('family-name-0').fill('SELFCHECK JUNIOR');
  await page.getByTestId('family-birth-0').fill('2018-01-01');
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await page.getByTestId('family-next').click();

  // AT signature, then submit
  await drawSignature(page);
  await page.getByTestId('guest-submit').click();
  await expect(page.getByTestId('checkin-done')).toBeVisible();

  // 3) reception sees the pre-filled guest and confirms arrival
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/arrivals');
  const section = page.getByTestId('arrival-booking').filter({ hasText: bookingLabel });
  const guest = section.getByTestId('pre-checked-guest');
  await expect(guest).toContainText('SELFCHECK, GRETA');
  await expect(guest).toContainText('X7654321');
  await expect(guest).toContainText('SELFCHECK JUNIOR');
  await expect(section.getByTestId('guest-pending')).toBeVisible();

  await section.getByTestId('mark-arrived').click();
  await expect(section.getByTestId('guest-registered')).toBeVisible();

  // 4) the register entry is complete (registered_at set → AT badge 'done')
  await page.goto('/camping-wachau/register?q=SELFCHECK');
  const registerRow = page.getByTestId('register-row').filter({ hasText: 'SELFCHECK, GRETA' });
  await expect(registerRow.getByTestId('badge-at-register-entry')).toHaveAttribute(
    'data-status',
    'done',
  );
});

test('an invalid or revoked token shows the neutral page', async ({ page }) => {
  await page.goto(`/c/${'a'.repeat(32)}.this-secret-does-not-exist`);
  await expect(page.getByTestId('invalid-link')).toBeVisible();
  await expect(page.getByTestId('self-checkin-wizard')).toHaveCount(0);
});
