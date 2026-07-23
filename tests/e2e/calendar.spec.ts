import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { buildMonthGrid } from '@/lib/calendar/month-grid';
import { signIn } from './helpers';

// A fixed future month keeps chips deterministic regardless of the run date.
const MONTH = '2027-05';

// Any stay overlapping the visible grid competes for the same lanes (MAX_LANES)
// and can bury this run's chip in the "+N more" overflow. Two sources stack up:
// this spec's own calendar-chip leftovers, and — less obviously — open-ended
// bookings (departure_date null) other specs leave behind (e.g. filters.spec's
// E2E-FILTER-*), which render as stays spanning EVERY future month, so the
// fixed month is never clean on its own. Clear our leftovers outright, and
// bound any test booking that starts before the grid but reaches into it so the
// month opens with empty lanes. (departure_date only — arrival/status are
// untouched, and those specs recreate their fixtures anyway.)
test.beforeAll(async () => {
  const client = postgres(process.env.MIGRATE_DATABASE_URL!, { max: 1 });
  const grid = buildMonthGrid(MONTH);
  await client`delete from bookings where label like 'E2E calendar-chip %'`;
  await client`
    update bookings
    set departure_date = arrival_date
    where label like 'E2E%'
      and arrival_date < ${grid.gridStartISO}
      and (departure_date is null or departure_date >= ${grid.gridStartISO})`;
  await client.end();
});

test('calendar shows bookings as chips and opens details', async ({ page }) => {
  const bookingLabel = `E2E calendar-chip ${Date.now()}`;

  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto('/camping-wachau/bookings');
  await page.getByTestId('new-booking').click();
  await page.getByTestId('booking-label').fill(bookingLabel);
  await page.getByTestId('booking-arrival').fill(`${MONTH}-10`);
  await page.getByTestId('booking-departure').fill(`${MONTH}-14`);
  await page.getByTestId('create-booking').click();
  await expect(page.getByTestId('new-booking-modal')).not.toBeVisible();

  await page.goto(`/camping-wachau/calendar?month=${MONTH}`);
  const chip = page.getByTestId('calendar-chip').filter({ hasText: bookingLabel }).first();
  await expect(chip).toBeVisible();

  // the arrival night counts into that day's occupancy pill
  await expect(
    page.getByTestId(`calendar-day-${MONTH}-10`).getByTestId('calendar-occupancy'),
  ).toBeVisible();

  await chip.click();
  const details = page.getByTestId('booking-details-modal');
  await expect(details).toBeVisible();
  await expect(details).toContainText(bookingLabel);
});

test('clicking a day opens the new-booking dialog with the arrival prefilled', async ({
  page,
}) => {
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto(`/camping-wachau/calendar?month=${MONTH}`);

  // click the top strip of the cell — the lanes below may carry chips of
  // long-running stays, which sit on top of the day button
  await page
    .getByTestId(`calendar-day-${MONTH}-20`)
    .click({ position: { x: 12, y: 12 } });
  const modal = page.getByTestId('new-booking-modal');
  await expect(modal).toBeVisible();
  // DatePicker displays the locale-formatted date; any non-empty value proves
  // the day click prefilled the arrival
  await expect(modal.getByTestId('booking-arrival')).not.toHaveValue('');
});

test('month navigation updates the month query param', async ({ page }) => {
  await signIn(page, 'reception@wachau.demo', /camping-wachau\/checkin/);
  await page.goto(`/camping-wachau/calendar?month=${MONTH}`);

  await page.getByTestId('calendar-next-month').click();
  await expect(page).toHaveURL(/month=2027-06/);
  await page.getByTestId('calendar-prev-month').click();
  await expect(page).toHaveURL(/month=2027-05/);
  await page.getByTestId('calendar-prev-month').click();
  await expect(page).toHaveURL(/month=2027-04/);
});
