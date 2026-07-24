'use client';

import { Popover } from '@base-ui/react/popover';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type ComponentProps,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { formatDateISO } from '@/lib/time';
import { cn } from './cn';
import { Input } from './input';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const match = ISO_DATE.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);

  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date
    : null;
}

function toISODate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function parseUserDate(value: string, locale: string): Date | null {
  const isoDate = parseDate(value);
  if (isoDate) return isoDate;

  const numbers = value.trim().match(/\d+/g);
  if (!numbers || numbers.length !== 3) return null;

  const partOrder = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  })
    .formatToParts(new Date(Date.UTC(2006, 10, 22)))
    .filter(
      (part): part is Intl.DateTimeFormatPart & { type: 'day' | 'month' | 'year' } =>
        part.type === 'day' || part.type === 'month' || part.type === 'year',
    );

  if (partOrder.length !== 3) return null;

  const parts = Object.fromEntries(
    partOrder.map((part, index) => [part.type, Number(numbers[index])]),
  ) as Record<'day' | 'month' | 'year', number>;
  const date = new Date(parts.year, parts.month - 1, parts.day);

  return date.getFullYear() === parts.year &&
    date.getMonth() === parts.month - 1 &&
    date.getDate() === parts.day
    ? date
    : null;
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function startOfCalendar(year: number, month: number): Date {
  const first = new Date(year, month, 1);
  const daysSinceMonday = (first.getDay() + 6) % 7;
  return addDays(first, -daysSinceMonday);
}

type DatePickerProps = Omit<
  ComponentProps<typeof Input>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  wrapperClassName?: string;
};

/**
 * An ISO-date form control with a consistent, locale-aware calendar.
 * A text input keeps ISO dates keyboard-editable and available for form submission.
 * Using text rather than date intentionally prevents a second, browser-native calendar.
 */
export function DatePicker({
  value,
  defaultValue = '',
  onValueChange,
  name,
  form,
  min,
  max,
  disabled,
  required,
  placeholder,
  className,
  wrapperClassName,
  ...inputProps
}: DatePickerProps) {
  const locale = useLocale();
  const t = useTranslations('common.datePicker');
  const popoverId = useId();
  const triggerId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selectedValue = value ?? internalValue;
  const selectedDate = parseDate(selectedValue);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const initialMonth = selectedDate ?? today;
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1),
  );
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState<string | null>(null);
  const formatted = selectedDate
    ? formatDateISO(selectedValue, locale, { day: 'numeric', month: 'numeric', year: 'numeric' })
    : selectedValue;
  const displayValue = draftValue ?? formatted;

  const minDate = parseDate(typeof min === 'string' ? min : undefined);
  const maxDate = parseDate(typeof max === 'string' ? max : undefined);
  const minValue = minDate ? toISODate(minDate) : undefined;
  const maxValue = maxDate ? toISODate(maxDate) : undefined;

  useEffect(() => {
    const nextSelectedDate = parseDate(selectedValue);
    if (!nextSelectedDate) return;
    setVisibleMonth(new Date(nextSelectedDate.getFullYear(), nextSelectedDate.getMonth(), 1));
  }, [selectedValue]);

  useEffect(() => {
    const input = rootRef.current?.querySelector<HTMLInputElement>('input[type="text"]');
    const ownerForm = input?.form;
    const fieldName = input?.name;
    if (!ownerForm || !fieldName) return;
    const submissionName = fieldName;

    function submitISODate(event: FormDataEvent) {
      event.formData.set(submissionName, selectedValue);
    }

    ownerForm.addEventListener('formdata', submitISODate);
    return () => ownerForm.removeEventListener('formdata', submitISODate);
  }, [form, name, selectedValue]);

  const monthFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: 'long' }),
    [locale],
  );
  const dayFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
    [locale],
  );
  const weekdayFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'short' }),
    [locale],
  );

  const months = useMemo(
    () => Array.from({ length: 12 }, (_, month) => monthFormatter.format(new Date(2024, month, 1))),
    [monthFormatter],
  );
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, day) => weekdayFormatter.format(new Date(2024, 0, day + 1))),
    [weekdayFormatter],
  );

  const minimumYear = minDate?.getFullYear() ?? today.getFullYear() - 120;
  const maximumYear = maxDate?.getFullYear() ?? today.getFullYear() + 20;
  const years = useMemo(
    () =>
      Array.from(
        { length: Math.max(1, maximumYear - minimumYear + 1) },
        (_, index) => maximumYear - index,
      ),
    [maximumYear, minimumYear],
  );

  const calendarDays = useMemo(() => {
    const start = startOfCalendar(visibleMonth.getFullYear(), visibleMonth.getMonth());
    const leadingDays =
      (new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay() + 6) % 7;
    const daysInMonth = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + 1,
      0,
    ).getDate();
    const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

    return Array.from({ length: cellCount }, (_, index) => addDays(start, index));
  }, [visibleMonth]);

  function setValue(nextValue: string) {
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  }

  function selectDate(date: Date) {
    setValue(toISODate(date));
    setDraftValue(null);
    setOpen(false);
  }

  function isDisabled(date: Date) {
    const iso = toISODate(date);
    return (minValue !== undefined && iso < minValue) || (maxValue !== undefined && iso > maxValue);
  }

  function changeMonth(amount: number) {
    setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextDraft = event.target.value;
    const parsed = parseUserDate(nextDraft, locale);
    setDraftValue(nextDraft);
    setValue(parsed ? toISODate(parsed) : nextDraft.trim());
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;

    event.preventDefault();
    const next = addDays(date, offset);
    if (isDisabled(next)) return;
    setVisibleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    requestAnimationFrame(() => {
      popupRef.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${toISODate(next)}"]`)
        ?.focus();
    });
  }

  const todayDisabled = isDisabled(today);
  const previousMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  const previousMonthDisabled = Boolean(
    minDate && previousMonth < new Date(minDate.getFullYear(), minDate.getMonth(), 1),
  );
  const nextMonthDisabled = Boolean(
    maxDate && nextMonth > new Date(maxDate.getFullYear(), maxDate.getMonth(), 1),
  );

  return (
    <Popover.Root open={open} onOpenChange={setOpen} triggerId={triggerId}>
      <div ref={rootRef} className={cn('relative min-w-0', wrapperClassName)}>
        <Input
          {...inputProps}
          type="text"
          name={name}
          form={form}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder ?? t('placeholder')}
          value={displayValue}
          data-min={min}
          data-max={max}
          disabled={disabled}
          required={required}
          onChange={handleInputChange}
          onFocus={(event) => {
            setDraftValue(formatted);
            const input = event.currentTarget;
            requestAnimationFrame(() => {
              if (document.activeElement === input) input.select();
            });
          }}
          onBlur={() => setDraftValue(null)}
          onKeyDown={handleInputKeyDown}
          onClick={() => setOpen(true)}
          className={cn('w-full pr-10 tabular-nums', className)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
        />
        <Popover.Trigger
          id={triggerId}
          disabled={disabled}
          aria-label={t('open')}
          className="absolute right-0 top-0 flex h-full w-10 items-center justify-center rounded-r-xl text-neutral-400 transition-colors hover:bg-camp-50 hover:text-camp-700 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-camp-600 disabled:opacity-50"
        >
          <CalendarDays aria-hidden className="size-4" />
        </Popover.Trigger>
      </div>

      <Popover.Portal>
        <Popover.Positioner
          anchor={rootRef}
          align="start"
          sideOffset={6}
          collisionPadding={8}
          collisionAvoidance={{ side: 'flip', align: 'shift', fallbackAxisSide: 'none' }}
          className="z-50"
        >
          <Popover.Popup
            ref={popupRef}
            id={popoverId}
            aria-label={t('calendar')}
            initialFocus={false}
            finalFocus={false}
            className="w-[min(17.5rem,calc(100vw-1rem))] origin-[var(--transform-origin)] rounded-2xl border border-black/[0.08] bg-white p-3 text-neutral-900 shadow-[0_2px_5px_rgba(20,50,38,0.08),0_18px_48px_rgba(20,50,38,0.18)] outline-none transition-[transform,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0"
          >
            <div className="mb-3 flex items-center gap-1">
              <button
                type="button"
                aria-label={t('previousMonth')}
                disabled={previousMonthDisabled}
                onClick={() => changeMonth(-1)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-camp-50 hover:text-camp-800 focus-visible:outline-2 focus-visible:outline-camp-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronLeft aria-hidden className="size-4" />
              </button>
              <div className="flex min-w-0 flex-1 justify-center gap-1">
                <select
                  aria-label={t('month')}
                  value={visibleMonth.getMonth()}
                  onChange={(event) =>
                    setVisibleMonth(
                      new Date(visibleMonth.getFullYear(), Number(event.target.value), 1),
                    )
                  }
                  className="min-w-0 max-w-32 rounded-lg border-0 bg-transparent px-1.5 py-1 text-sm font-semibold capitalize hover:bg-camp-50 focus-visible:outline-2 focus-visible:outline-camp-700"
                >
                  {months.map((month, index) => (
                    <option key={month} value={index}>
                      {month}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t('year')}
                  value={visibleMonth.getFullYear()}
                  onChange={(event) =>
                    setVisibleMonth(
                      new Date(Number(event.target.value), visibleMonth.getMonth(), 1),
                    )
                  }
                  className="w-[4.75rem] rounded-lg border-0 bg-transparent px-1.5 py-1 text-sm font-semibold hover:bg-camp-50 focus-visible:outline-2 focus-visible:outline-camp-700"
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label={t('nextMonth')}
                disabled={nextMonthDisabled}
                onClick={() => changeMonth(1)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-camp-50 hover:text-camp-800 focus-visible:outline-2 focus-visible:outline-camp-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronRight aria-hidden className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center tabular-nums">
              {weekdays.map((weekday, index) => (
                <div
                  key={`${weekday}-${index}`}
                  className="pb-1 text-xs font-medium text-neutral-400"
                >
                  {weekday}
                </div>
              ))}
              {calendarDays.map((date) => {
                const iso = toISODate(date);
                const selected = iso === selectedValue;
                const isToday = iso === toISODate(today);
                const outsideMonth = date.getMonth() !== visibleMonth.getMonth();
                const dateDisabled = isDisabled(date);

                return (
                  <button
                    key={iso}
                    type="button"
                    data-date={iso}
                    aria-label={dayFormatter.format(date)}
                    aria-current={isToday ? 'date' : undefined}
                    aria-pressed={selected}
                    disabled={dateDisabled}
                    onClick={() => selectDate(date)}
                    onKeyDown={(event) => handleDayKeyDown(event, date)}
                    className={cn(
                      'flex aspect-square w-full items-center justify-center rounded-lg text-sm transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-camp-700 disabled:cursor-not-allowed disabled:opacity-25',
                      selected
                        ? 'bg-camp-800 font-semibold text-white shadow-sm hover:bg-camp-700'
                        : 'hover:bg-camp-50 hover:text-camp-900',
                      outsideMonth && !selected && 'text-neutral-400',
                      isToday &&
                        !selected &&
                        'font-semibold text-camp-800 ring-1 ring-inset ring-camp-300',
                    )}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-neutral-100 pt-2">
              <button
                type="button"
                disabled={todayDisabled}
                onClick={() => selectDate(today)}
                className="rounded-lg px-2 py-1 text-sm font-semibold text-camp-700 hover:bg-camp-50 disabled:opacity-40"
              >
                {t('today')}
              </button>
              {!required && selectedValue && (
                <button
                  type="button"
                  onClick={() => {
                    setValue('');
                    setDraftValue(null);
                    setOpen(false);
                  }}
                  className="rounded-lg px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  {t('clear')}
                </button>
              )}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
