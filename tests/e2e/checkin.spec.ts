import { expect, test } from '@playwright/test';
import { buildMrz, corrupt } from '../fixtures/mrz/builder';
import { drawSignature, signIn } from './helpers';

// Task 1.4 AC: swipe-simulated TD3 → prefill → save in few interactions;
// failed checksum blocks save until explicit confirm.

const VALID_TD3 = buildMrz({
  format: 'TD3',
  issuingState: 'DEU',
  docNumber: 'C01X00T47',
  nationality: 'DEU',
  birth: '850315',
  sex: 'F',
  expiry: '330101',
  primary: 'MUSTERMANN',
  secondary: ['ERIKA'],
});

// one corrupted digit → doc-number check fails server-side too
const CORRUPTED_TD3 = corrupt(VALID_TD3, 1, 9, '9');

test.describe('reception check-in (AT tenant)', () => {
  test('calendar picker selects and clears an optional date', async ({ page }) => {
    await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);

    const future = new Date();
    future.setDate(future.getDate() + 3);
    const futureISO = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(future.getDate()).padStart(2, '0')}`;

    const departure = page.getByLabel(/departure|abreise/i);
    await departure.click();
    const calendar = page.getByRole('dialog');
    await expect(calendar).toBeVisible();
    await calendar.locator(`[data-date="${futureISO}"]`).click();
    await expect(departure).toHaveValue(
      `${future.getMonth() + 1}/${future.getDate()}/${future.getFullYear()}`,
    );

    await departure.click();
    await calendar.getByRole('button', { name: /clear|löschen/i }).click();
    await expect(departure).toHaveValue('');
  });

  test('TD3 swipe prefills, signature + address complete the check-in', async ({ page }) => {
    await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);

    // interaction 1: the swipe reader "types" into the autofocused MRZ field
    const mrzField = page.getByRole('textbox', { name: /mrz/i });
    await expect(mrzField).toBeFocused();
    await mrzField.fill(VALID_TD3);

    // prefill assertions (no typing needed)
    await expect(page.getByLabel(/last name|familienname/i)).toHaveValue('MUSTERMANN');
    await expect(page.getByLabel(/first name|vorname/i)).toHaveValue('ERIKA');
    await expect(page.getByLabel(/birth|geburt/i)).toHaveValue('3/15/1985');
    await expect(page.getByLabel(/document number|dokumentnummer/i)).toHaveValue('C01X00T47');
    // Base UI Select trigger shows the selected label ("weiblich" / "Female (weiblich)")
    await expect(page.getByLabel(/gender|geschlecht/i)).toContainText(/weiblich/i);

    // interaction 2: home address
    await page.getByLabel(/street|straße/i).fill('Musterweg 1');
    await page.getByLabel(/^city|^ort/i).fill('Berlin');
    await page.getByLabel(/postal|plz/i).fill('10115');
    await page.getByLabel(/^country|^land/i).fill('Deutschland');

    // interaction 3: signature; interaction 4: save
    await drawSignature(page);
    await page.getByRole('button', { name: /save|speichern/i }).click();

    await expect(page.getByTestId('checkin-success')).toBeVisible();
  });

  test('failed checksum blocks save until explicitly confirmed', async ({ page }) => {
    await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);

    await page.getByRole('textbox', { name: /mrz/i }).fill(CORRUPTED_TD3);
    await expect(page.getByTestId('checksum-warning')).toBeVisible();

    await page.getByLabel(/street|straße/i).fill('Musterweg 1');
    await page.getByLabel(/^city|^ort/i).fill('Berlin');
    await page.getByLabel(/postal|plz/i).fill('10115');
    await page.getByLabel(/^country|^land/i).fill('Deutschland');
    await drawSignature(page);

    // first save attempt: server-side re-validation rejects (Hard Rule 3)
    await page.getByRole('button', { name: /save|speichern/i }).click();
    await expect(page.getByTestId('confirm-checksum')).toBeVisible();
    await expect(page.getByTestId('checkin-success')).not.toBeVisible();

    // explicit confirmation unblocks
    await page.getByTestId('confirm-checksum').getByRole('checkbox').check();
    await page.getByRole('button', { name: /save|speichern/i }).click();
    await expect(page.getByTestId('checkin-success')).toBeVisible();
  });
});

test.describe('reception check-in (CZ tenant)', () => {
  test('non-CZE guest requires purpose code; family co-travelers supported', async ({ page }) => {
    await signIn(page, 'reception@vltava.demo', /kemp-vltava\/checkin/);

    await page.getByRole('textbox', { name: /mrz/i }).fill(VALID_TD3);
    await expect(page.getByLabel(/příjmení|last name/i)).toHaveValue('MUSTERMANN');

    await page.getByLabel(/účel|purpose/i).click();
    await page.getByRole('option').first().click();
    await page.getByLabel(/ulice|street/i).fill('Musterweg 1');
    await page.getByLabel(/^město|^city/i).fill('Berlin');
    await page.getByLabel(/^stát|^country/i).fill('Deutschland');
    await page.getByLabel(/odjezd|departure/i).fill('2027-01-05');

    await page.getByRole('button', { name: /přidat|add family/i }).click();
    await page.getByPlaceholder(/jméno|name/i).fill('MUSTERMANN MAX');
    const dateInputs = page.getByPlaceholder('1/1/1991');
    await dateInputs.last().fill('2015-06-01');

    await page.getByRole('button', { name: /uložit|save/i }).click();
    await expect(page.getByTestId('checkin-success')).toBeVisible();
  });
});
