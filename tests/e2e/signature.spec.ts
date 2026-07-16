import { expect, test } from '@playwright/test';
import { signatureExists, signatureObjectKey } from '@/lib/storage/s3';
import { buildMrz } from '../fixtures/mrz/builder';
import { drawSignature, signIn } from './helpers';

// Task 1.5 AC: AT check-in fails without signature, succeeds with; the object
// lands in MinIO (checked via the same S3 client the app uses) and renders
// through the authorized presign route.

const TD3 = buildMrz({
  format: 'TD3',
  issuingState: 'AUT',
  docNumber: 'P4711X001',
  nationality: 'AUT',
  birth: '900720',
  sex: 'M',
  expiry: '320505',
  primary: 'SIGNATURE',
  secondary: ['TEST'],
});

async function fillAtForm(page: import('@playwright/test').Page) {
  await page.getByRole('textbox', { name: /mrz/i }).fill(TD3);
  await expect(page.getByLabel(/last name|familienname/i)).toHaveValue('SIGNATURE');
  await page.getByLabel(/street|straße/i).fill('Hauptplatz 5');
  await page.getByLabel(/^city|^ort/i).fill('Wien');
  await page.getByLabel(/postal|plz/i).fill('1010');
  await page.getByLabel(/^country|^land/i).fill('Österreich');
}

test('AT check-in without signature is rejected by validate()', async ({ page }) => {
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await fillAtForm(page);
  await page.getByRole('button', { name: /save|speichern/i }).click();

  await expect(page.getByTestId('checkin-errors')).toContainText(/signatureObjectKey/);
  await expect(page.getByTestId('checkin-success')).not.toBeVisible();
});

test('AT check-in with signature stores the object and renders via presign', async ({ page }) => {
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await fillAtForm(page);
  await drawSignature(page);
  await page.getByRole('button', { name: /save|speichern/i }).click();

  const success = page.getByTestId('checkin-success');
  await expect(success).toBeVisible();
  const guestId = await success.getAttribute('data-guest-id');
  expect(guestId).toBeTruthy();

  // object exists in MinIO — same lib/storage/s3 client the app uses. The
  // tenant id is fixed by the seed (db/seed/index.ts).
  const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';
  expect(await signatureExists(signatureObjectKey(TENANT_AT_ID, guestId!))).toBe(true);

  // authorized render route 302s to a presigned URL that serves the PNG
  const response = await page.request.get(`/api/signatures/${guestId}?tenant=camping-wachau`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
});
