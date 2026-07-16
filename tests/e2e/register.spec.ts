import { expect, test } from '@playwright/test';
import { drizzle } from 'drizzle-orm/postgres-js';
import { inArray } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { signIn } from './helpers';

// Task 1.6 AC: badges over relative-date fixtures (on-time, due, overdue, reported).

const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';
const TENANT_CZ_ID = '11111111-1111-4111-8111-2222222222cc';

const FIXTURE_NAMES = ['E2E-OVERDUE', 'E2E-REGISTERED', 'E2E-CZ-OVERDUE', 'E2E-CZ-REPORTED'];

function hoursAgo(h: number): Date {
  return new Date(Date.now() - h * 3_600_000);
}
function dateISO(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

test.beforeAll(async () => {
  // trusted fixture path: owner role, same pattern as the seed
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const db = drizzle(client, { schema });

  const stale = await db
    .select({ id: schema.guests.id })
    .from(schema.guests)
    .where(inArray(schema.guests.lastName, FIXTURE_NAMES));
  if (stale.length) {
    const ids = stale.map((g) => g.id);
    await db.delete(schema.policeReports).where(inArray(schema.policeReports.guestId, ids));
    await db.delete(schema.guests).where(inArray(schema.guests.id, ids));
  }

  const base = {
    documentType: 'P',
    firstName: 'FIXTURE',
    birthDate: '1990-01-01',
  };

  // AT: arrived 30h ago, register entry never completed → overdue
  await db.insert(schema.guests).values({
    ...base,
    tenantId: TENANT_AT_ID,
    lastName: 'E2E-OVERDUE',
    documentNumber: 'E2EAT001',
    nationality: 'DEU',
    arrivalDate: dateISO(1),
    arrivalAt: hoursAgo(30),
    registeredAt: null,
  });
  // AT: registered at check-in → done
  await db.insert(schema.guests).values({
    ...base,
    tenantId: TENANT_AT_ID,
    lastName: 'E2E-REGISTERED',
    documentNumber: 'E2EAT002',
    nationality: 'DEU',
    arrivalDate: dateISO(0),
    arrivalAt: hoursAgo(2),
    registeredAt: hoursAgo(2),
  });
  // CZ: non-CZE guest arrived 10 days ago, never reported → overdue
  await db.insert(schema.guests).values({
    ...base,
    tenantId: TENANT_CZ_ID,
    lastName: 'E2E-CZ-OVERDUE',
    documentNumber: 'E2ECZ001',
    nationality: 'DEU',
    arrivalDate: dateISO(10),
    arrivalAt: hoursAgo(240),
    registeredAt: hoursAgo(240),
  });
  // CZ: reported → done
  const [reported] = await db
    .insert(schema.guests)
    .values({
      ...base,
      tenantId: TENANT_CZ_ID,
      lastName: 'E2E-CZ-REPORTED',
      documentNumber: 'E2ECZ002',
      nationality: 'DEU',
      arrivalDate: dateISO(5),
      arrivalAt: hoursAgo(120),
      registeredAt: hoursAgo(120),
    })
    .returning({ id: schema.guests.id });
  await db.insert(schema.policeReports).values({
    tenantId: TENANT_CZ_ID,
    guestId: reported!.id,
    method: 'ws',
    status: 'accepted',
    reportedAt: hoursAgo(100),
  });

  await client.end();
});

test('AT register shows overdue and registered badges', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const overdueRow = page.getByTestId('register-row').filter({ hasText: 'E2E-OVERDUE' });
  await expect(overdueRow.getByTestId('badge-at-register-entry')).toHaveAttribute(
    'data-status',
    'overdue',
  );

  const doneRow = page.getByTestId('register-row').filter({ hasText: 'E2E-REGISTERED' });
  await expect(doneRow.getByTestId('badge-at-register-entry')).toHaveAttribute(
    'data-status',
    'done',
  );
});

test('CZ register shows police-report badges and search filters', async ({ page }) => {
  await signIn(page, 'manager@vltava.demo', /kemp-vltava\/register/);

  const overdueRow = page.getByTestId('register-row').filter({ hasText: 'E2E-CZ-OVERDUE' });
  await expect(overdueRow.getByTestId('badge-cz-police-report')).toHaveAttribute(
    'data-status',
    'overdue',
  );

  const reportedRow = page.getByTestId('register-row').filter({ hasText: 'E2E-CZ-REPORTED' });
  await expect(reportedRow.getByTestId('badge-cz-police-report')).toHaveAttribute(
    'data-status',
    'done',
  );

  // search narrows to a single row
  await page.getByLabel(/hledat|search/i).fill('E2E-CZ-REPORTED');
  await page.getByRole('button', { name: /filtrovat|filter/i }).click();
  await expect(page.getByTestId('register-row')).toHaveCount(1);
});

test('checkout records the actual departure and is audited', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const row = page.getByTestId('register-row').filter({ hasText: 'E2E-REGISTERED' });
  await row.getByTestId('checkout-button').click();
  await expect(row.getByText(/checked out|ausgecheckt|odhlášen/i)).toBeVisible();

  // audited (Hard Rule 7)
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const rows = await client`
    select 1 from audit_log where action = 'guest.checkout' and tenant_id = ${TENANT_AT_ID}`;
  expect(rows.length).toBeGreaterThan(0);
  await client.end();
});
