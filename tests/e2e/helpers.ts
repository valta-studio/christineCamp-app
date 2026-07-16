import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const DEMO_PASSWORD = 'campreg-demo-1234';

export async function signIn(page: Page, email: string, landingPath: RegExp) {
  await page.goto('/login');
  await page.getByLabel(/e-?mail/i).fill(email);
  await page.getByLabel(/password|passwort|heslo/i).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /sign in|anmelden|přihlásit/i }).click();
  await expect(page).toHaveURL(landingPath);
}

/** Draws a short stroke on the signature canvas. */
export async function drawSignature(page: Page) {
  const canvas = page.getByTestId('signature-pad');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('signature pad not visible');
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 5 });
  await page.mouse.move(box.x + 200, box.y + 40, { steps: 5 });
  await page.mouse.up();
}
