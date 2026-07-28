import { expect, test } from '@playwright/test';
import { drizzle } from 'drizzle-orm/postgres-js';
import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { signIn } from './helpers';

// Tasks 1.9 + 1.8 (CSV half): settings gate exports; CSV download works.

const TENANT_CZ_ID = '11111111-1111-4111-8111-2222222222cc';

async function clearCzIdub() {
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const db = drizzle(client, { schema });
  const [row] = await db
    .select({ settings: schema.tenants.settings })
    .from(schema.tenants)
    .where(eq(schema.tenants.id, TENANT_CZ_ID));
  const settings = { ...row?.settings };
  delete settings.idub;
  await db
    .update(schema.tenants)
    .set({ settings })
    .where(eq(schema.tenants.id, TENANT_CZ_ID));
  await client.end();
}

test.describe('tenant settings (1.9)', () => {
  test('reception role gets 404 on settings', async ({ page }) => {
    await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
    const response = await page.goto('/camping-wachau/settings');
    expect(response?.status()).toBe(404);
  });

  test('owner saves AT identity fields and they persist', async ({ page }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);
    await page.goto('/camping-wachau/settings');

    await page.getByLabel(/gemeinde/i).fill('Dürnstein');
    await page.getByLabel(/meldebehörde|meldebehoerde/i).fill('Stadtamt Dürnstein');
    await page.getByRole('button', { name: /save settings|einstellungen speichern/i }).click();
    await expect(page.getByTestId('settings-saved')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel(/gemeinde/i)).toHaveValue('Dürnstein');
  });

  test('owner edits accommodation types and they persist', async ({ page }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);
    await page.goto('/camping-wachau/settings');

    // seeded list renders as chips; built-in types display in the UI language
    // ('Zelt' is stored, 'Tent' is shown in the default en locale)
    await expect(
      page.getByTestId('accommodation-type-chip').filter({ hasText: /Tent|Zelt/ }),
    ).toBeVisible();

    await page.getByTestId('accommodation-type-input').fill('Baumhaus');
    await page.getByTestId('accommodation-type-add').click();
    await page.getByRole('button', { name: /save settings|einstellungen speichern/i }).click();
    await expect(page.getByTestId('settings-saved')).toBeVisible();

    await page.reload();
    const chip = page.getByTestId('accommodation-type-chip').filter({ hasText: 'Baumhaus' });
    await expect(chip).toBeVisible();

    // restore the seeded list so other specs keep their expected checkboxes
    await chip.getByRole('button', { name: /remove|entfernen/i }).click();
    await page.getByRole('button', { name: /save settings|einstellungen speichern/i }).click();
    await expect(page.getByTestId('settings-saved')).toBeVisible();
  });

  test('UNL export gating reflects IDUB presence', async ({ page }) => {
    await clearCzIdub();
    await signIn(page, 'owner@vltava.demo', /kemp-vltava\/register/);

    // without IDUB: helpful "set IDUB" message, button disabled
    await page.goto('/kemp-vltava/export');
    await expect(page.getByTestId('unl-message')).toContainText(/IDUB/);
    await expect(page.getByTestId('unl-download')).toBeDisabled();

    // set IDUB in settings
    await page.goto('/kemp-vltava/settings');
    await page.getByLabel(/idub/i).fill('CZ-0001-TEST');
    await page.getByRole('button', { name: /save settings|uložit nastavení/i }).click();
    await expect(page.getByTestId('settings-saved')).toBeVisible();

    // with IDUB: message switches to blocked-on-official-spec, still disabled
    await page.goto('/kemp-vltava/export');
    await expect(page.getByTestId('unl-message')).toContainText(/0\.8|specification|Spezifikation|specifikace/i);
    await expect(page.getByTestId('unl-download')).toBeDisabled();
  });
});

test.describe('CSV export (1.8)', () => {
  test('downloads BOM-prefixed CSV and writes an audit row', async ({ page }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);

    const response = await page.request.get('/camping-wachau/export/csv');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/csv');
    const body = await response.body();
    // UTF-8 BOM
    expect(body[0]).toBe(0xef);
    expect(body[1]).toBe(0xbb);
    expect(body[2]).toBe(0xbf);
    expect(body.toString('utf8')).toContain('last_name,first_name');

    const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
    const rows = await client`select 1 from audit_log where action = 'export.csv'`;
    expect(rows.length).toBeGreaterThan(0);
    await client.end();
  });
});
