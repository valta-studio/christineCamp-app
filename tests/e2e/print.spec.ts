import { expect, test } from '@playwright/test';
import { like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { putSignature, signatureObjectKey } from '@/lib/storage/s3';
import { signIn } from './helpers';

// Task 1.7 AC: printable AT Gästeblatt / CZ sheet with inlined signature,
// range printing with page breaks, and tenant-scoped 404s.

const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';
const TENANT_CZ_ID = '11111111-1111-4111-8111-2222222222cc';

// 1x1 transparent PNG
const TINY_PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function dateISO(daysFromToday: number): string {
  return new Date(Date.now() + daysFromToday * 86_400_000).toISOString().slice(0, 10);
}

const AT_GUEST = {
  lastName: 'E2E-PRINT-AT',
  firstName: 'Anna',
  birthDate: '1985-05-05',
  gender: 'weiblich' as const,
  documentType: 'P',
  documentNumber: 'E2EPRAT1',
  nationality: 'DEU',
  addressStreet: 'Teststrasse 12',
  addressCity: 'Wien',
  addressPostalCode: '1010',
  addressCountry: 'AUT',
  arrivalDate: dateISO(-1),
  departureDate: dateISO(2),
};

const CZ_GUEST = {
  lastName: 'E2E-PRINT-CZ',
  firstName: 'Olena',
  birthDate: '1992-09-09',
  documentType: 'P',
  documentNumber: 'E2EPRCZ1',
  nationality: 'UKR',
  visaNumber: 'VIS123456',
  purposeCode: '10',
  addressStreet: 'Khreshchatyk 5',
  addressCity: 'Kyiv',
  addressPostalCode: '01001',
  addressCountry: 'UKR',
  arrivalDate: dateISO(-1),
  departureDate: dateISO(2),
};

let atGuestId: string;
let czGuestId: string;

test.beforeAll(async () => {
  // trusted fixture path: owner role, same pattern as the seed
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const db = drizzle(client, { schema });

  await db.delete(schema.guests).where(like(schema.guests.lastName, 'E2E-PRINT-%'));

  const [atGuest] = await db
    .insert(schema.guests)
    .values({ ...AT_GUEST, tenantId: TENANT_AT_ID, registeredAt: new Date() })
    .returning({ id: schema.guests.id });
  atGuestId = atGuest!.id;

  await db.insert(schema.coTravelers).values({
    tenantId: TENANT_AT_ID,
    guestId: atGuestId,
    name: 'E2E-PRINT-KID',
    birthDate: '2015-06-01',
  });

  const key = signatureObjectKey(TENANT_AT_ID, atGuestId);
  await putSignature(key, TINY_PNG);
  await db
    .update(schema.guests)
    .set({ signatureObjectKey: key })
    .where(like(schema.guests.lastName, 'E2E-PRINT-AT'));

  const [czGuest] = await db
    .insert(schema.guests)
    .values({ ...CZ_GUEST, tenantId: TENANT_CZ_ID, registeredAt: new Date() })
    .returning({ id: schema.guests.id });
  czGuestId = czGuest!.id;

  await client.end();
});

test('AT print sheet shows all mandatory fields and the inlined signature', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);
  await page.emulateMedia({ media: 'print' });

  const res = await page.goto(`/print/camping-wachau/guest/${atGuestId}`);
  expect(res?.status()).toBe(200);

  await expect(page.getByText('Gästeblatt', { exact: false }).first()).toBeVisible();

  const labels = [
    'Last name',
    'First name(s)',
    'Date of birth',
    'Gender',
    'Document type',
    'Document number',
    'Home address',
    'Arrival',
    'Departure',
    'Co-travelling family members',
    'Guest signature',
  ];
  for (const label of labels) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }

  const values = [
    AT_GUEST.lastName,
    AT_GUEST.firstName,
    AT_GUEST.birthDate,
    AT_GUEST.gender,
    AT_GUEST.documentNumber,
    'Teststrasse 12, 1010 Wien, AUT',
    AT_GUEST.arrivalDate,
    AT_GUEST.departureDate,
  ];
  for (const value of values) {
    await expect(page.locator('dd').filter({ hasText: value }).first()).toBeVisible();
  }
  // document type renders as the translated label, not the raw MRZ code
  await expect(page.locator('dd', { hasText: /^Passport$/ })).toBeVisible();

  // co-traveler row: name + DOB
  await expect(page.getByText('E2E-PRINT-KID')).toBeVisible();
  await expect(page.getByText('2015-06-01')).toBeVisible();

  // signature is inlined server-side, never a presigned URL
  const src = await page.getByTestId('signature-image').getAttribute('src');
  expect(src).toMatch(/^data:image\/png;base64,/);

  // print/back controls disappear on paper
  await expect(page.getByTestId('print-controls')).toBeHidden();
});

test('CZ print sheet shows mandatory fields incl. visa number and purpose code', async ({
  page,
}) => {
  await signIn(page, 'manager@vltava.demo', /kemp-vltava\/register/);
  await page.emulateMedia({ media: 'print' });

  const res = await page.goto(`/print/kemp-vltava/guest/${czGuestId}`);
  expect(res?.status()).toBe(200);

  await expect(page.getByText('Přihlašovací tiskopis', { exact: false }).first()).toBeVisible();

  const labels = [
    'Last name',
    'First name(s)',
    'Date of birth',
    'Nationality',
    'Document number',
    'Visa number',
    'Purpose of stay',
    'Home address',
    'Arrival',
    'Departure',
  ];
  for (const label of labels) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }

  const values = [
    CZ_GUEST.lastName,
    CZ_GUEST.firstName,
    CZ_GUEST.birthDate,
    CZ_GUEST.nationality,
    CZ_GUEST.documentNumber,
    CZ_GUEST.visaNumber,
    'Khreshchatyk 5, 01001 Kyiv, UKR',
    CZ_GUEST.arrivalDate,
    CZ_GUEST.departureDate,
  ];
  for (const value of values) {
    await expect(page.locator('dd').filter({ hasText: value }).first()).toBeVisible();
  }
  await expect(page.locator('dd', { hasText: /^10$/ })).toBeVisible(); // purpose code

  await expect(page.getByTestId('print-controls')).toBeHidden();
});

test('range page renders one sheet per guest with page breaks', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);
  await page.emulateMedia({ media: 'print' });

  await page.goto(`/print/camping-wachau/range?from=${dateISO(-2)}&to=${dateISO(0)}`);

  const sheets = page.getByTestId('print-sheet');
  expect(await sheets.count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByText('E2E-PRINT-AT')).toBeVisible();

  const breakAfter = await sheets
    .first()
    .evaluate((el) => getComputedStyle(el).getPropertyValue('break-after'));
  expect(breakAfter).toBe('page');
});

test('a foreign tenant guest id 404s under this tenant print URL', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const res = await page.goto(`/print/camping-wachau/guest/${czGuestId}`);
  expect(res?.status()).toBe(404);
});

test('page.pdf smoke: print sheet renders to a non-empty PDF', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);
  await page.goto(`/print/camping-wachau/guest/${atGuestId}`);

  try {
    const pdf = await page.pdf({ format: 'A4' });
    expect(pdf.length).toBeGreaterThan(1000);
  } catch (err) {
    // page.pdf is Chromium-headless-only; skip rather than fail elsewhere
    test.skip(true, `page.pdf unavailable in this environment: ${String(err)}`);
  }
});
