import { expect, test } from '@playwright/test';
import { drizzle } from 'drizzle-orm/postgres-js';
import { inArray } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { signIn } from './helpers';

// Task 1.6 AC: badges over relative-date fixtures (on-time, due, overdue, reported).

const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';
const TENANT_CZ_ID = '11111111-1111-4111-8111-2222222222cc';

const FIXTURE_NAMES = [
  'E2E-OVERDUE',
  'E2E-REGISTERED',
  'E2E-CZ-OVERDUE',
  'E2E-CZ-REPORTED',
  // left behind by the edit test below
  'E2E-CZ-EDITED',
];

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

  // AT: pre-arrival self-check-in (registered_at null) → no statutory clock
  // yet; the register shows "awaiting arrival" instead of a false overdue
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

test('AT register shows pending-arrival and registered badges', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  // unregistered = pre-arrival: no 24h clock (it starts at the real arrival),
  // so no deadline badge — the entry is marked as awaiting arrival instead
  const pendingRow = page.getByTestId('register-row').filter({ hasText: 'E2E-OVERDUE' });
  await expect(pendingRow.getByTestId('badge-pending-arrival')).toBeVisible();
  await expect(pendingRow.getByTestId('badge-at-register-entry')).toHaveCount(0);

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

test('guest details modal fetches the whitelisted record on open', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const row = page.getByTestId('register-row').filter({ hasText: 'E2E-OVERDUE' });
  await row.getByTestId('guest-details-trigger').click();

  const modal = page.getByTestId('guest-details-modal');
  await expect(modal).toBeVisible();
  // fetched via the getGuestDetails server action (fields beyond the table DTO)
  await expect(modal).toContainText('E2EAT001');
  await expect(modal).toContainText('DEU');
  // document type renders the translated title, not the raw stored code ('P')
  await expect(modal).toContainText(/Passport|Reisepass|Cestovní pas/);

  await modal.getByRole('button', { name: /close|schließen|zavřít/i }).last().click();
  await expect(modal).not.toBeVisible();
});

test('editing a register entry re-validates compliance and is audited', async ({ page }) => {
  await signIn(page, 'manager@vltava.demo', /kemp-vltava\/register/);

  const row = page.getByTestId('register-row').filter({ hasText: 'E2E-CZ-OVERDUE' });
  await row.getByTestId('register-actions').click();
  await page.getByTestId('edit-guest').click();

  const modal = page.getByTestId('guest-edit-modal');
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('edit-lastName')).toHaveValue('E2E-CZ-OVERDUE');

  // the fixture is statutorily incomplete — the edit must supply every
  // CZ-required field (engine.validate) before the correction saves
  await modal.getByTestId('edit-documentType').click();
  await page.getByRole('option', { name: /pas|passport/i }).first().click();
  await modal.getByTestId('edit-purposeCode').click();
  await page.getByRole('option').first().click();
  await modal.getByTestId('edit-street').fill('Musterweg 1');
  await modal.getByTestId('edit-city').fill('Berlin');
  await modal.getByTestId('edit-addressCountry').fill('Deutschland');
  await modal.getByTestId('edit-departureDate').fill(dateISO(0));
  await modal.getByTestId('edit-lastName').fill('E2E-CZ-EDITED');
  await modal.getByTestId('save-guest').click();

  await expect(modal).not.toBeVisible();
  await expect(
    page.getByTestId('register-row').filter({ hasText: 'E2E-CZ-EDITED' }),
  ).toBeVisible();

  // audited (Hard Rule 7)
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const rows = await client`
    select 1 from audit_log where action = 'guest.update' and tenant_id = ${TENANT_CZ_ID}`;
  expect(rows.length).toBeGreaterThan(0);
  await client.end();
});

test('editing an AT register entry without a stored signature still saves', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const row = page.getByTestId('register-row').filter({ hasText: 'E2E-REGISTERED' });
  await row.getByTestId('register-actions').click();
  await page.getByTestId('edit-guest').click();

  const modal = page.getByTestId('guest-edit-modal');
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('edit-lastName')).toHaveValue('E2E-REGISTERED');

  // This AT fixture has no signatureObjectKey. A register-entry correction can
  // never capture one (that's a check-in step), so a missing signature must not
  // block editing the other fields. Supply the remaining AT-required fields.
  await modal.getByTestId('edit-documentType').click();
  await page.getByRole('option', { name: /pas|passport|reisepass/i }).first().click();
  await modal.getByTestId('edit-gender').click();
  await page.getByRole('option').first().click();
  await modal.getByTestId('edit-street').fill('Musterweg 1');
  await modal.getByTestId('edit-city').fill('Wien');
  await modal.getByTestId('edit-postalCode').fill('1010');
  await modal.getByTestId('edit-addressCountry').fill('Österreich');
  await modal.getByTestId('save-guest').click();

  // Saved: the modal closes and no compliance error surfaces. Before the fix the
  // save failed with a signatureObjectKey error and the modal stayed open.
  await expect(modal).not.toBeVisible();
  await expect(page.getByTestId('edit-guest-errors')).toHaveCount(0);
});

test('checkout records the actual departure and is audited', async ({ page }) => {
  await signIn(page, 'manager@wachau.demo', /camping-wachau\/register/);

  const row = page.getByTestId('register-row').filter({ hasText: 'E2E-REGISTERED' });
  await row.getByTestId('register-actions').click();
  await page.getByTestId('checkout-button').click();
  await expect(row.getByText(/checked out|ausgecheckt|odhlášen/i)).toBeVisible();

  // audited (Hard Rule 7)
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const rows = await client`
    select 1 from audit_log where action = 'guest.checkout' and tenant_id = ${TENANT_AT_ID}`;
  expect(rows.length).toBeGreaterThan(0);
  await client.end();
});
