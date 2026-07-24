import { expect, test } from '@playwright/test';
import { buildMrz } from '../fixtures/mrz/builder';
import { drawSignature, signIn } from './helpers';

// Task 2.5 AC: e2e with the scan SDK mocked (mock DocumentScanner = MRZ text);
// fields land pre-filled on the reception screen; images never uploaded.

function dateISO(daysFromToday: number): string {
  return new Date(Date.now() + daysFromToday * 86_400_000).toISOString().slice(0, 10);
}

// relative stay dates: the check-in link expires at the end of the last stay
// day, so hardcoded dates would rot the moment they pass
const ARRIVAL = dateISO(0);
const DEPARTURE = dateISO(3);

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
  await page.getByTestId('new-booking').click();
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill(ARRIVAL);
  await page.getByTestId('booking-departure').fill(DEPARTURE);
  await page.getByTestId('create-booking').click();

  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  // the booking was assigned an auto-generated reservation number
  await expect(row).toContainText(/R-\d{5}/);
  await row.getByTestId('booking-actions').click();
  await page.getByTestId('generate-link').click();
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
  await expect(page.getByTestId('f-birthDate')).toHaveValue('5/5/1990');
  await expect(page.getByTestId('f-documentNumber')).toHaveValue('X7654321');
  await expect(page.getByTestId('f-nationality')).toContainText('DEU');

  // The localized value is the input's real value, so focusing it never draws a
  // second string over the top (the old transparent-input overlay regression).
  const birthDate = page.getByTestId('f-birthDate');
  await expect(birthDate).toHaveValue('5/5/1990');
  await birthDate.focus();
  await expect(birthDate).toHaveValue('5/5/1990');

  // AT-required remainder: gender, address, departure. The guest page follows
  // the browser locale (en in Playwright), so option labels are English here.
  await page.getByTestId('f-gender').click();
  await page.getByRole('option', { name: 'Female' }).click();
  await page.getByTestId('f-street').fill('Musterweg 1');
  await page.getByTestId('f-city').fill('Berlin');
  await page.getByTestId('f-postal').fill('10115');
  await page.getByTestId('f-addressCountry').fill('Deutschland');
  await page.getByTestId('f-departureDate').fill(DEPARTURE);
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
  // newest entry first — earlier runs of this spec leave rows in the dev DB
  const registerRow = page
    .getByTestId('register-row')
    .filter({ hasText: 'SELFCHECK, GRETA' })
    .first();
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

const MAILPIT = process.env.MAILPIT_API ?? 'http://mailpit:8025';

test('send link by email → guest opens it; cancelling kills the link', async ({ page }) => {
  const bookingLabel = `E2E send-link ${Date.now()}`;
  const guestEmail = `guest-${Date.now()}@example.com`;

  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' });

  // reception creates a booking with a guest email and sends the link
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  await page.getByTestId('new-booking').click();
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill(ARRIVAL);
  await page.getByTestId('booking-departure').fill(DEPARTURE);
  await page.locator('input[name="guestEmail"]').fill(guestEmail);
  await page.getByTestId('create-booking').click();

  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await expect(row).toContainText(guestEmail);
  await row.getByTestId('booking-actions').click();
  await page.getByTestId('send-checkin-link').click();
  await expect(row).toContainText(/Sent|Gesendet|Odesláno/);

  // the mail landed in mailpit, in the tenant language (AT → de), with the link
  let mail: { To: { Address: string }[]; Subject: string; Text: string } | null = null;
  for (let i = 0; i < 50 && !mail; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json()) as {
      messages: { ID: string; To: { Address: string }[] }[];
    };
    const id = list.messages.find((m) => m.To[0]?.Address === guestEmail)?.ID;
    if (id) {
      mail = await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json();
    } else {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  if (!mail) throw new Error('pre-check-in mail never arrived in mailpit');
  expect(mail.Subject).toContain('Anreise');
  const link = mail.Text.match(/http:\/\/[^\s]+\/c\/[0-9a-f]{32}\.[A-Za-z0-9_-]+/)?.[0];
  expect(link).toBeTruthy();

  // the guest can open the emailed link without a session
  await page.context().clearCookies();
  await page.goto(link!);
  await expect(page.getByTestId('self-checkin-wizard')).toBeVisible();

  // cancelling the booking revokes the link
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  const rowAgain = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await rowAgain.getByTestId('booking-actions').click();
  await page.getByTestId('cancel-booking').click();
  await expect(rowAgain).toContainText(/Cancelled|Storniert|Zrušeno/);

  await page.context().clearCookies();
  await page.goto(link!);
  await expect(page.getByTestId('invalid-link')).toBeVisible();
  await expect(page.getByTestId('self-checkin-wizard')).toHaveCount(0);
});
