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

// second party member, checked in at the desk right after the prefilled save
const PARTNER_MRZ = buildMrz({
  format: 'TD3',
  issuingState: 'DEU',
  docNumber: 'Y7654321',
  nationality: 'DEU',
  birth: '880101',
  sex: 'M',
  expiry: '330101',
  primary: 'SELFCHECK',
  secondary: ['HANS'],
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

  // 3) reception sees the pre-filled guest and confirms arrival — that flips
  // only the booking status; the pre-checked-in entry stays pending
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/arrivals');
  const section = page.getByTestId('arrival-booking').filter({ hasText: bookingLabel });
  const guest = section.getByTestId('pre-checked-guest');
  await expect(guest).toContainText('SELFCHECK, GRETA');
  await expect(guest).toContainText('X7654321');
  await expect(guest).toContainText('SELFCHECK JUNIOR');
  await expect(section.getByTestId('guest-pending')).toBeVisible();

  await section.getByTestId('mark-arrived').click();
  await expect(section.getByTestId('mark-arrived')).toHaveCount(0);
  await expect(section.getByTestId('guest-pending')).toBeVisible();
  await expect(section.getByTestId('guest-registered')).toHaveCount(0);

  // 4) the reservation's check-in button opens the reception form prefilled
  // from the self-check-in data; saving completes the entry in place
  await section.getByTestId('booking-details-trigger').click();
  await page.getByTestId('booking-guest-checkin').click();
  await expect(page.getByTestId('checkin-booking-banner')).toBeVisible();
  await expect(page.getByLabel(/last name|familienname/i)).toHaveValue('SELFCHECK');
  await expect(page.getByLabel(/first name|vorname/i)).toHaveValue('GRETA');
  await expect(page.getByLabel(/document number|dokumentnummer/i)).toHaveValue('X7654321');
  await expect(page.getByLabel(/street|straße/i)).toHaveValue('Musterweg 1');
  await expect(page.getByPlaceholder('Name', { exact: true })).toHaveValue('SELFCHECK JUNIOR');

  // no new signature: the one captured during self-check-in satisfies AT
  await page.getByRole('button', { name: /save|speichern/i }).click();
  await expect(page.getByTestId('checkin-success')).toBeVisible();
  // the post-save reset must not light up required-field errors
  await expect(page.getByText(/fill (out|in) this field/i)).toHaveCount(0);

  // the rest of the party checks in right after: the completed entry's
  // guestId must not leak into this save (it would be rejected as already
  // registered) — this one is a fresh walk-in on the same booking
  await page.getByRole('textbox', { name: /mrz/i }).fill(PARTNER_MRZ);
  await page.getByLabel(/street|straße/i).fill('Musterweg 1');
  await page.getByLabel(/^city|^ort/i).fill('Berlin');
  await page.getByLabel(/postal|plz/i).fill('10115');
  await page.getByLabel(/^country|^land/i).fill('Deutschland');
  await drawSignature(page);
  await page.getByRole('button', { name: /save|speichern/i }).click();
  await expect(page.getByTestId('checkin-success')).toBeVisible();
  await expect(page.getByTestId('checkin-errors')).toHaveCount(0);

  // back on arrivals both entries are registered — GRETA was completed in
  // place (not duplicated), HANS was added as a fresh walk-in
  await page.goto('/camping-wachau/arrivals');
  await expect(section.getByTestId('guest-pending')).toHaveCount(0);
  await expect(section.getByTestId('guest-registered')).toHaveCount(2);
  await expect(
    section.getByTestId('pre-checked-guest').filter({ hasText: 'SELFCHECK, GRETA' }),
  ).toHaveCount(1);

  // 5) the register entry is complete (registered_at set → AT badge 'done')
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

// a party member who self-checked-in but ends up not travelling
const NOSHOW_MRZ = buildMrz({
  format: 'TD3',
  issuingState: 'DEU',
  docNumber: 'Z7654321',
  nationality: 'DEU',
  birth: '920202',
  sex: 'F',
  expiry: '330101',
  primary: 'NOSHOW',
  secondary: ['NORA'],
});

test('a self-checked-in guest who will not come can be removed', async ({ page }) => {
  const bookingLabel = `E2E no-show ${Date.now()}`;

  // reception creates the booking and generates the pre-arrival link
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  await page.getByTestId('new-booking').click();
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill(ARRIVAL);
  await page.getByTestId('booking-departure').fill(DEPARTURE);
  await page.getByTestId('create-booking').click();
  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await row.getByTestId('booking-actions').click();
  await page.getByTestId('generate-link').click();
  const link = await row.getByTestId('checkin-link').innerText();

  // the guest completes the wizard…
  await page.context().clearCookies();
  await page.goto(link);
  await page.getByTestId('guest-mrz').fill(NOSHOW_MRZ);
  await page.getByTestId('scan-document').click();
  await page.getByTestId('f-gender').click();
  await page.getByRole('option', { name: 'Female' }).click();
  await page.getByTestId('f-street').fill('Musterweg 2');
  await page.getByTestId('f-city').fill('Berlin');
  await page.getByTestId('f-postal').fill('10115');
  await page.getByTestId('f-addressCountry').fill('Deutschland');
  await page.getByTestId('f-departureDate').fill(DEPARTURE);
  await page.getByTestId('to-family').click();
  await page.getByTestId('family-next').click();
  await drawSignature(page);
  await page.getByTestId('guest-submit').click();
  await expect(page.getByTestId('checkin-done')).toBeVisible();

  // …but calls to say she won't come. Reception removes the pending entry
  // from the booking details ("won't arrive", armed-then-confirmed).
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/arrivals');
  const section = page.getByTestId('arrival-booking').filter({ hasText: bookingLabel });
  await expect(section.getByTestId('guest-pending')).toBeVisible();

  await section.getByTestId('booking-details-trigger').click();
  const remove = page.getByTestId('booking-guest-remove');
  await remove.click(); // arm
  await remove.click(); // confirm
  await expect(page.getByTestId('booking-guest-remove')).toHaveCount(0);

  // the entry is gone from the arrivals board and the booking is back to a
  // plain expected reservation with no pending confirmation
  await page.goto('/camping-wachau/arrivals');
  await expect(section.getByTestId('pre-checked-guest')).toHaveCount(0);
  await expect(section.getByTestId('guest-pending')).toHaveCount(0);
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
  // the guest's nationality drives the mail language and date format
  await page.getByTestId('booking-nationality').click();
  await page.getByRole('option', { name: /^DEU/ }).click();
  await page.getByTestId('create-booking').click();

  const row = page.getByTestId('booking-row').filter({ hasText: bookingLabel });
  await expect(row).toContainText(guestEmail);
  await row.getByTestId('booking-actions').click();
  await page.getByTestId('send-checkin-link').click();
  await expect(row).toContainText(/Sent|Gesendet|Odesláno/);

  // the mail landed in mailpit, in the guest's language (DEU → de), with the link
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
  // the arrival date is rendered in the mail locale's format, not raw ISO
  const [y, m, d] = ARRIVAL.split('-');
  expect(mail.Text).toContain(`${d}.${m}.${y}`);
  expect(mail.Text).not.toContain(ARRIVAL);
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
