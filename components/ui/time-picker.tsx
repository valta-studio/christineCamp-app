'use client';

import { Popover } from '@base-ui/react/popover';
import { Clock } from 'lucide-react';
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
import { parseTimeOfDay } from '@/lib/time';
import { cn } from './cn';
import { Input } from './input';

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Minutes between the suggested times in the dropdown list. */
const STEP_MINUTES = 30;

type TimePickerProps = Omit<
  ComponentProps<typeof Input>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  wrapperClassName?: string;
};

/**
 * An `HH:MM` form control, sibling of DatePicker: a text input keeps the time
 * keyboard-editable (accepting loose input like `9`, `930`, `9:30pm`) while a
 * popover offers a locale-formatted list of half-hour suggestions. The
 * canonical 24h `HH:MM` value is what lands in the submitted FormData.
 */
export function TimePicker({
  value,
  defaultValue = '',
  onValueChange,
  name,
  form,
  disabled,
  required,
  placeholder,
  className,
  wrapperClassName,
  ...inputProps
}: TimePickerProps) {
  const locale = useLocale();
  const t = useTranslations('common.timePicker');
  const popoverId = useId();
  const triggerId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selectedValue = value ?? internalValue;
  const isCanonical = TIME_OF_DAY.test(selectedValue);
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState<string | null>(null);

  const timeFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }),
    [locale],
  );

  function formatTime(canonical: string): string {
    const [hours, minutes] = canonical.split(':').map(Number);
    return timeFormatter.format(new Date(2024, 0, 1, hours ?? 0, minutes ?? 0));
  }

  const formatted = isCanonical ? formatTime(selectedValue) : selectedValue;
  const displayValue = draftValue ?? formatted;

  const options = useMemo(
    () =>
      Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, index) => {
        const totalMinutes = index * STEP_MINUTES;
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      }),
    [],
  );

  // The submitted value is always the canonical 24h HH:MM, not the localized
  // display text (same formdata pattern as DatePicker).
  useEffect(() => {
    const input = rootRef.current?.querySelector<HTMLInputElement>('input[type="text"]');
    const ownerForm = input?.form;
    const fieldName = input?.name;
    if (!ownerForm || !fieldName) return;
    const submissionName = fieldName;

    function submitCanonicalTime(event: FormDataEvent) {
      event.formData.set(submissionName, selectedValue);
    }

    ownerForm.addEventListener('formdata', submitCanonicalTime);
    return () => ownerForm.removeEventListener('formdata', submitCanonicalTime);
  }, [form, name, selectedValue]);

  // Scroll the list to the selection (or a mid-day default) when it opens.
  useEffect(() => {
    if (!open) return;
    const anchor = isCanonical ? selectedValue : '12:00';
    const target = [...options].reverse().find((option) => option <= anchor) ?? options[0];
    requestAnimationFrame(() => {
      popupRef.current
        ?.querySelector<HTMLButtonElement>(`[data-time="${target}"]`)
        ?.scrollIntoView({ block: 'center' });
    });
  }, [open, isCanonical, selectedValue, options]);

  function setValue(nextValue: string) {
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  }

  function selectTime(option: string) {
    setValue(option);
    setDraftValue(null);
    setOpen(false);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextDraft = event.target.value;
    const parsed = parseTimeOfDay(nextDraft);
    setDraftValue(nextDraft);
    setValue(parsed ?? nextDraft.trim());
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      setOpen(true);
    }
  }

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
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
        />
        <Popover.Trigger
          id={triggerId}
          disabled={disabled}
          aria-label={t('open')}
          className="absolute right-0 top-0 flex h-full w-10 items-center justify-center rounded-r-xl text-neutral-400 transition-colors hover:bg-camp-50 hover:text-camp-700 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-camp-600 disabled:opacity-50"
        >
          <Clock aria-hidden className="size-4" />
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
            aria-label={t('list')}
            initialFocus={false}
            finalFocus={false}
            className="max-h-64 w-36 origin-[var(--transform-origin)] overflow-y-auto rounded-2xl border border-black/[0.08] bg-white p-1.5 text-sm text-neutral-900 shadow-[0_2px_5px_rgba(20,50,38,0.08),0_18px_48px_rgba(20,50,38,0.18)] outline-none transition-[transform,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0"
          >
            {!required && selectedValue && (
              <button
                type="button"
                onClick={() => selectTime('')}
                className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
              >
                {t('clear')}
              </button>
            )}
            {options.map((option) => {
              const selected = option === selectedValue;
              return (
                <button
                  key={option}
                  type="button"
                  data-time={option}
                  aria-pressed={selected}
                  onClick={() => selectTime(option)}
                  className={cn(
                    'flex w-full items-center rounded-lg px-2.5 py-1.5 tabular-nums transition-colors',
                    selected
                      ? 'bg-camp-800 font-semibold text-white hover:bg-camp-700'
                      : 'hover:bg-camp-50 hover:text-camp-900',
                  )}
                >
                  {formatTime(option)}
                </button>
              );
            })}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
