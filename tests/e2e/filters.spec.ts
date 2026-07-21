import { expect, test } from '@playwright/test';
import { inArray, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { signIn } from './helpers';

// Arrivals + tasks filtering: search, status/kind select, and date range,
// including the plain-GET form round-trip (Base UI Select hidden input).

const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';

const BOOKING_LABELS = ['E2E-FILTER-ALPHA', 'E2E-FILTER-BRAVO', 'E2E-FILTER-CHARLIE'];

function dateISO(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10);
}

test.beforeAll(async () => {
  // trusted fixture path: owner role, same pattern as the seed
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const db = drizzle(client, { schema });

  const stale = await db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(inArray(schema.bookings.label, BOOKING_LABELS));
  if (stale.length) {
    const ids = stale.map((b) => b.id);
    await db.delete(schema.guests).where(inArray(schema.guests.bookingId, ids));
    await db.delete(schema.bookings).where(inArray(schema.bookings.id, ids));
  }
  await db.delete(schema.opsTasks).where(like(schema.opsTasks.kind, 'e2e-filter-%'));

  // expected booking with an unregistered pre-checked-in guest → "pending confirmation"
  const [alpha] = await db
    .insert(schema.bookings)
    .values({
      tenantId: TENANT_AT_ID,
      label: 'E2E-FILTER-ALPHA',
      arrivalDate: dateISO(0),
      status: 'expected',
    })
    .returning({ id: schema.bookings.id });
  await db.insert(schema.guests).values({
    tenantId: TENANT_AT_ID,
    bookingId: alpha!.id,
    lastName: 'E2E-FILTERGUEST',
    firstName: 'GRETA',
    birthDate: '1990-01-01',
    documentType: 'P',
    documentNumber: 'E2EFLT001',
    nationality: 'DEU',
    arrivalDate: dateISO(0),
    arrivalAt: new Date(),
    registeredAt: null,
  });
  await db.insert(schema.bookings).values([
    {
      tenantId: TENANT_AT_ID,
      label: 'E2E-FILTER-BRAVO',
      arrivalDate: dateISO(1),
      status: 'arrived',
      arrivedAt: new Date(),
    },
    {
      tenantId: TENANT_AT_ID,
      label: 'E2E-FILTER-CHARLIE',
      arrivalDate: dateISO(3),
      status: 'expected',
    },
  ]);

  await db.insert(schema.opsTasks).values([
    { tenantId: TENANT_AT_ID, kind: 'e2e-filter-kind-a', title: 'E2E-FILTER task alpha' },
    { tenantId: TENANT_AT_ID, kind: 'e2e-filter-kind-b', title: 'E2E-FILTER task bravo' },
    {
      tenantId: TENANT_AT_ID,
      kind: 'e2e-filter-kind-a',
      title: 'E2E-FILTER task charlie',
      status: 'resolved',
      resolvedAt: new Date(),
      resolvedBy: 'e2e-fixture',
    },
  ]);

  await client.end();
});

test('arrivals filter by search, status, and arrival date range', async ({ page }) => {
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);

  await page.goto('/camping-wachau/arrivals?q=E2E-FILTER');
  await expect(page.getByTestId('arrival-booking')).toHaveCount(3);

  // guest-name search through the form
  await page.getByLabel(/search|suche|hledat/i).fill('E2E-FILTERGUEST');
  await page.getByRole('button', { name: /filtern|filtrovat|filter/i }).click();
  await expect(page.getByTestId('arrival-booking')).toHaveCount(1);
  await expect(page.getByTestId('arrival-booking')).toContainText('E2E-FILTER-ALPHA');

  // status select serializes into the GET submit
  await page.goto('/camping-wachau/arrivals?q=E2E-FILTER');
  await page.getByRole('combobox', { name: /status|stav/i }).click();
  await page.getByRole('option', { name: /arrived|angereist|přijeli/i }).click();
  await page.getByRole('button', { name: /filtern|filtrovat|filter/i }).click();
  await expect(page).toHaveURL(/status=arrived/);
  await expect(page.getByTestId('arrival-booking')).toHaveCount(1);
  await expect(page.getByTestId('arrival-booking')).toContainText('E2E-FILTER-BRAVO');

  // pending = not arrived with an unconfirmed guest; expected = not arrived, none pending
  await page.goto('/camping-wachau/arrivals?q=E2E-FILTER&status=pending');
  await expect(page.getByTestId('arrival-booking')).toHaveCount(1);
  await expect(page.getByTestId('arrival-booking')).toContainText('E2E-FILTER-ALPHA');
  await page.goto('/camping-wachau/arrivals?q=E2E-FILTER&status=expected');
  await expect(page.getByTestId('arrival-booking')).toHaveCount(1);
  await expect(page.getByTestId('arrival-booking')).toContainText('E2E-FILTER-CHARLIE');

  // arrival date range
  await page.goto(`/camping-wachau/arrivals?q=E2E-FILTER&from=${dateISO(2)}`);
  await expect(page.getByTestId('arrival-booking')).toHaveCount(1);
  await expect(page.getByTestId('arrival-booking')).toContainText('E2E-FILTER-CHARLIE');
  await page.goto(`/camping-wachau/arrivals?q=E2E-FILTER&from=${dateISO(0)}&to=${dateISO(1)}`);
  await expect(page.getByTestId('arrival-booking')).toHaveCount(2);
});

test('bookings filter by search, status, and arrival date range', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  await page.goto('/camping-wachau/bookings?q=E2E-FILTER');
  await expect(page.getByTestId('booking-row')).toHaveCount(3);

  // status select serializes into the GET submit
  await page.getByRole('combobox', { name: /status|stav/i }).click();
  await page.getByRole('option', { name: /arrived|angereist|přijeli/i }).click();
  await page.getByRole('button', { name: /filtern|filtrovat|filter/i }).click();
  await expect(page).toHaveURL(/status=arrived/);
  await expect(page.getByTestId('booking-row')).toHaveCount(1);
  await expect(page.getByTestId('booking-row')).toContainText('E2E-FILTER-BRAVO');

  // arrival date range (arrival_date >= from)
  await page.goto(`/camping-wachau/bookings?q=E2E-FILTER&from=${dateISO(2)}`);
  await expect(page.getByTestId('booking-row')).toHaveCount(1);
  await expect(page.getByTestId('booking-row')).toContainText('E2E-FILTER-CHARLIE');
});

test('tasks filter by search and kind', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  // matches both open tasks and the resolved one
  await page.goto('/camping-wachau/tasks?q=E2E-FILTER');
  await expect(page.getByTestId('ops-task-row')).toHaveCount(3);

  // kind select serializes into the GET submit
  await page.getByRole('combobox', { name: /type|typ/i }).click();
  await page.getByRole('option', { name: 'e2e-filter-kind-b' }).click();
  await page.getByRole('button', { name: /filtern|filtrovat|filter/i }).click();
  await expect(page).toHaveURL(/kind=e2e-filter-kind-b/);
  await expect(page.getByTestId('ops-task-row')).toHaveCount(1);
  await expect(page.getByTestId('ops-task-row')).toContainText('E2E-FILTER task bravo');

  // title search narrows to the resolved task
  await page.goto('/camping-wachau/tasks?q=E2E-FILTER+task+charlie');
  await expect(page.getByTestId('ops-task-row')).toHaveCount(1);
  await expect(page.getByTestId('ops-task-row')).toContainText('E2E-FILTER task charlie');
});

test('booking details modal fetches contact and guest list on open', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  await page.goto('/camping-wachau/bookings?q=E2E-FILTER-ALPHA');
  const row = page.getByTestId('booking-row').filter({ hasText: 'E2E-FILTER-ALPHA' });
  await row.getByTestId('booking-details-trigger').click();

  const modal = page.getByTestId('booking-details-modal');
  await expect(modal).toBeVisible();
  // nested pre-checked-in guest fetched via getBookingDetails
  await expect(modal).toContainText('E2E-FILTERGUEST');
  await expect(modal).toContainText('E2EFLT001');

  await modal.getByRole('button', { name: /close|schließen|zavřít/i }).last().click();
  await expect(modal).not.toBeVisible();
});

test('task details modal shows status and detail payload', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  await page.goto('/camping-wachau/tasks?q=E2E-FILTER+task+alpha');
  const row = page.getByTestId('ops-task-row').filter({ hasText: 'E2E-FILTER task alpha' });
  await row.getByTestId('task-details-trigger').click();

  const modal = page.getByTestId('task-details-modal');
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('e2e-filter-kind-a');

  await modal.getByRole('button', { name: /close|schließen|zavřít/i }).last().click();
  await expect(modal).not.toBeVisible();
});
