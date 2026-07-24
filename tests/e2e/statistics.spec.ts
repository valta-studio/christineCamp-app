import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// Statistics page: month-scoped KPIs over the register, readable by all roles.

test.describe('statistics page', () => {
  test('owner sees KPI tiles, occupancy chart, and breakdowns', async ({ page }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);
    await page.goto('/camping-wachau/statistics');

    for (const id of [
      'stats-kpi-arrivals',
      'stats-kpi-arriving-persons',
      'stats-kpi-nights',
      'stats-kpi-person-nights',
      'stats-kpi-avg-party',
      'stats-kpi-avg-stay',
      'stats-kpi-tax-total',
    ]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.getByTestId('stats-bookings')).toBeVisible();
    await expect(page.getByTestId('stats-accommodation')).toBeVisible();
  });

  test('month filter renders a past month (empty state allowed)', async ({ page }) => {
    await signIn(page, 'owner@wachau.demo', /camping-wachau\/register/);
    const response = await page.goto('/camping-wachau/statistics?month=2020-01');
    expect(response?.status()).toBe(200);
    // no stays that far back — tiles show zeros and averages show an em dash
    await expect(page.getByTestId('stats-kpi-nights')).toContainText('0');
    await expect(page.getByTestId('stats-kpi-avg-party')).toContainText('—');
  });

  test('reception role can read statistics (intentionally ungated)', async ({ page }) => {
    await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
    const response = await page.goto('/camping-wachau/statistics');
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId('stats-kpi-arrivals')).toBeVisible();
  });

  test('CZ tenant shows tax total in CZK', async ({ page }) => {
    await signIn(page, 'owner@vltava.demo', /kemp-vltava\/register/);
    await page.goto('/kemp-vltava/statistics');
    await expect(page.getByTestId('stats-kpi-tax-total')).toContainText('CZK');
  });
});
