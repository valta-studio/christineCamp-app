'use client';

import { Popover } from '@base-ui/react/popover';
import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { cn } from '@/components/ui/cn';
import type { SelectOption } from '@/components/ui/select';
import type { CalendarStay, StaySegment } from '@/lib/calendar/month-grid';
import { buildMonthGrid, layoutStays, occupancyByDay } from '@/lib/calendar/month-grid';
import { addDaysToDateISO, eachDateISO, formatDateISO } from '@/lib/time';
import { NewBookingDialog } from '../bookings/booking-controls';
import { BookingDetailsDialog } from '../bookings/booking-details-dialog';

export type CalendarBooking = CalendarStay & {
  id: string;
  label: string;
  reservationNumber: string | null;
  status: 'expected' | 'arrived';
  guestName: string | null;
};

/** Bars stacked per week before overflowing into a "+N" popover. */
const MAX_LANES = 4;

// A mutation inside either dialog calls revalidatePath, which remounts this
// component and would drop the open dialog. Module-level persistence lets the
// fresh instance restore it (same pattern as openBookingModals in
// booking-details-dialog.tsx).
let persistedDetails: { bookingId: string; label: string } | null = null;
let persistedNewBookingDate: string | null = null;

const statusStyle: Record<CalendarBooking['status'], string> = {
  expected: 'border-amber-200 bg-amber-100 text-amber-900 hover:bg-amber-200',
  arrived: 'border-emerald-200 bg-emerald-100 text-emerald-800 hover:bg-emerald-200',
};

export function CalendarView({
  tenantSlug,
  month,
  todayISO,
  bookings,
  timezone,
  accommodationTypes,
  nationalities,
}: {
  tenantSlug: string;
  month: string;
  todayISO: string;
  bookings: CalendarBooking[];
  timezone: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
}) {
  const t = useTranslations('calendar');
  const locale = useLocale();

  const [details, setDetails] = useState(persistedDetails);
  const [newBookingDate, setNewBookingDate] = useState(persistedNewBookingDate);

  function openDetails(booking: CalendarBooking) {
    persistedDetails = { bookingId: booking.id, label: booking.label };
    setDetails(persistedDetails);
  }

  function closeDetails() {
    persistedDetails = null;
    setDetails(null);
  }

  function openNewBooking(dateISO: string) {
    persistedNewBookingDate = dateISO;
    setNewBookingDate(dateISO);
  }

  function closeNewBooking() {
    persistedNewBookingDate = null;
    setNewBookingDate(null);
  }

  const grid = useMemo(() => buildMonthGrid(month), [month]);
  const { segments, hiddenByDay } = useMemo(
    () => layoutStays(grid, bookings, MAX_LANES),
    [grid, bookings],
  );
  const occupancy = useMemo(() => occupancyByDay(grid, bookings), [grid, bookings]);

  const segmentsByWeek = useMemo(() => {
    const byWeek = new Map<number, StaySegment<CalendarBooking>[]>();
    for (const segment of segments) {
      const list = byWeek.get(segment.weekIndex);
      if (list) list.push(segment);
      else byWeek.set(segment.weekIndex, [segment]);
    }
    return byWeek;
  }, [segments]);

  // Mobile agenda: bookings whose display span covers each day of the month.
  const agendaDays = useMemo(() => {
    const byDay = new Map<string, CalendarBooking[]>();
    for (const booking of bookings) {
      const endExclusive =
        booking.departureDate === null
          ? grid.monthEndExclusiveISO
          : addDaysToDateISO(booking.departureDate, 1);
      const from =
        booking.arrivalDate > grid.monthStartISO ? booking.arrivalDate : grid.monthStartISO;
      const toExclusive =
        endExclusive < grid.monthEndExclusiveISO ? endExclusive : grid.monthEndExclusiveISO;
      if (from >= toExclusive) continue;
      for (const day of eachDateISO(from, toExclusive)) {
        const list = byDay.get(day);
        if (list) list.push(booking);
        else byDay.set(day, [booking]);
      }
    }
    return eachDateISO(grid.monthStartISO, grid.monthEndExclusiveISO)
      .map((day) => ({ day, bookings: byDay.get(day) ?? [] }))
      .filter(({ bookings: dayBookings }) => dayBookings.length > 0);
  }, [grid, bookings]);

  const fullDate = (dateISO: string) =>
    formatDateISO(dateISO, locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const shortRange = (booking: CalendarBooking) =>
    `${formatDateISO(booking.arrivalDate, locale)} → ${
      booking.departureDate === null ? '…' : formatDateISO(booking.departureDate, locale)
    }`;

  function chip(segment: StaySegment<CalendarBooking>) {
    const { stay } = segment;
    return (
      <button
        key={`${stay.id}-${segment.weekIndex}-${segment.startCol}`}
        type="button"
        data-testid="calendar-chip"
        title={`${stay.label} · ${shortRange(stay)}`}
        onClick={(event) => {
          event.stopPropagation();
          openDetails(stay);
        }}
        style={{
          gridColumn: `${segment.startCol + 1} / span ${segment.span}`,
          gridRow: segment.lane + 2,
        }}
        className={cn(
          'z-10 my-px flex min-w-0 items-center border px-1.5 text-left text-xs font-semibold shadow-sm transition',
          statusStyle[stay.status],
          segment.startsHere ? 'ml-1 rounded-l-md' : 'border-l-0',
          segment.endsHere ? 'mr-1 rounded-r-md' : 'border-r-0',
        )}
      >
        <span className="truncate">{stay.label}</span>
        {!segment.endsHere && <span aria-hidden className="ml-auto pl-1 opacity-60">›</span>}
      </button>
    );
  }

  return (
    <>
      {/* Desktop month grid */}
      <div
        className="hidden overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm lg:block"
        data-testid="calendar-grid"
      >
        <div className="grid grid-cols-7 border-b border-neutral-200 bg-neutral-50">
          {grid.weeks[0]!.map((day) => (
            <div
              key={day}
              className="px-2 py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-neutral-500"
            >
              {formatDateISO(day, locale, { weekday: 'short' })}
            </div>
          ))}
        </div>

        {grid.weeks.map((week, weekIndex) => (
          <div
            key={week[0]}
            className="grid grid-cols-7 border-b border-neutral-100 last:border-b-0"
            style={{ gridTemplateRows: `2rem repeat(${MAX_LANES}, 1.65rem) auto` }}
          >
            {week.map((day, col) => {
              const outsideMonth = day < grid.monthStartISO || day >= grid.monthEndExclusiveISO;
              const isToday = day === todayISO;
              const nights = occupancy.get(day) ?? 0;
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={t('newBookingOn', { date: fullDate(day) })}
                  data-testid={`calendar-day-${day}`}
                  onClick={() => openNewBooking(day)}
                  style={{ gridColumn: col + 1, gridRow: '1 / -1' }}
                  className={cn(
                    'group flex items-start justify-between border-r border-neutral-100 p-1.5 text-left transition last:border-r-0 hover:bg-camp-50/60',
                    outsideMonth && 'bg-neutral-50/60',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full text-sm tabular-nums',
                      outsideMonth ? 'text-neutral-400' : 'text-neutral-800',
                      isToday && 'font-semibold text-camp-800 ring-1 ring-inset ring-camp-300',
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  <span className="flex items-center gap-1">
                    {nights > 0 && (
                      <span
                        data-testid="calendar-occupancy"
                        className="status-pill bg-camp-100 tabular-nums text-camp-800"
                        title={t('occupancy', { count: nights })}
                      >
                        {nights}
                      </span>
                    )}
                    <Plus
                      aria-hidden
                      className="size-3.5 text-transparent transition group-hover:text-camp-600"
                    />
                  </span>
                </button>
              );
            })}

            {(segmentsByWeek.get(weekIndex) ?? []).map(chip)}

            {week.map((day, col) => {
              const hidden = hiddenByDay.get(day) ?? [];
              if (hidden.length === 0) return null;
              return (
                <div
                  key={`overflow-${day}`}
                  style={{ gridColumn: col + 1, gridRow: MAX_LANES + 2 }}
                  className="z-10 flex items-start px-1 pb-1"
                >
                  <Popover.Root>
                    <Popover.Trigger className="rounded-md px-1 py-0.5 text-xs font-semibold text-camp-700 transition hover:bg-camp-100">
                      {t('more', { count: hidden.length })}
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Positioner align="start" sideOffset={4} className="z-50">
                        <Popover.Popup className="menu-popup max-w-64 p-2">
                          <p className="px-1 pb-1 text-xs font-semibold text-neutral-400">
                            {t('bookingsOn', { date: fullDate(day) })}
                          </p>
                          <div className="flex flex-col gap-1">
                            {hidden.map((booking) => (
                              <button
                                key={booking.id}
                                type="button"
                                onClick={() => openDetails(booking)}
                                className={cn(
                                  'rounded-md border px-2 py-1 text-left text-xs font-semibold transition',
                                  statusStyle[booking.status],
                                )}
                              >
                                <span className="block truncate">{booking.label}</span>
                                <span className="block font-normal opacity-75">
                                  {shortRange(booking)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </Popover.Popup>
                      </Popover.Positioner>
                    </Popover.Portal>
                  </Popover.Root>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Mobile agenda list */}
      <div className="space-y-3 lg:hidden" data-testid="calendar-agenda">
        {agendaDays.length === 0 && (
          <p className="rounded-2xl border border-neutral-200 bg-white py-10 text-center text-sm text-neutral-500">
            {t('monthEmpty')}
          </p>
        )}
        {agendaDays.map(({ day, bookings: dayBookings }) => (
          <section key={day} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-2">
              <h3
                className={cn(
                  'text-sm font-semibold capitalize',
                  day === todayISO ? 'text-camp-800' : 'text-neutral-800',
                )}
              >
                {fullDate(day)}
              </h3>
              <span className="flex items-center gap-1.5">
                {(occupancy.get(day) ?? 0) > 0 && (
                  <span
                    className="status-pill bg-camp-100 tabular-nums text-camp-800"
                    title={t('occupancy', { count: occupancy.get(day) ?? 0 })}
                  >
                    {occupancy.get(day)}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={t('newBookingOn', { date: fullDate(day) })}
                  onClick={() => openNewBooking(day)}
                  className="icon-button size-7"
                >
                  <Plus aria-hidden className="size-3.5" />
                </button>
              </span>
            </header>
            <div className="flex flex-col gap-1.5 p-2">
              {dayBookings.map((booking) => (
                <button
                  key={booking.id}
                  type="button"
                  data-testid="calendar-agenda-chip"
                  onClick={() => openDetails(booking)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm font-semibold transition',
                    statusStyle[booking.status],
                  )}
                >
                  <span className="truncate">{booking.label}</span>
                  <span className="shrink-0 text-xs font-normal opacity-75">
                    {shortRange(booking)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <NewBookingDialog
        key={newBookingDate ?? 'none'}
        tenantSlug={tenantSlug}
        accommodationTypes={accommodationTypes}
        nationalities={nationalities}
        showTrigger={false}
        open={newBookingDate !== null}
        onOpenChange={(open) => {
          if (!open) closeNewBooking();
        }}
        defaultArrivalDate={newBookingDate ?? undefined}
      />
      {details && (
        <BookingDetailsDialog
          key={details.bookingId}
          tenantSlug={tenantSlug}
          bookingId={details.bookingId}
          label={details.label}
          timezone={timezone}
          accommodationTypes={accommodationTypes}
          nationalities={nationalities}
          showTrigger={false}
          open
          onOpenChange={(open) => {
            if (!open) closeDetails();
          }}
        />
      )}
    </>
  );
}
