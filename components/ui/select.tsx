'use client';

import { Select as BaseSelect } from '@base-ui/react/select';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from './cn';

export type SelectOption = { value: string; label: string };

type SelectProps = {
  items: ReadonlyArray<SelectOption>;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: React.ReactNode;
  /** Applied to the trigger button. */
  className?: string;
  id?: string;
  'aria-label'?: string;
  'data-testid'?: string;
};

export function Select({
  items,
  value,
  defaultValue,
  onValueChange,
  name,
  required,
  disabled,
  placeholder,
  className,
  id,
  'aria-label': ariaLabel,
  'data-testid': testId,
}: SelectProps) {
  return (
    <BaseSelect.Root
      items={items}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      name={name}
      required={required}
      disabled={disabled}
    >
      <BaseSelect.Trigger
        id={id}
        aria-label={ariaLabel}
        data-testid={testId}
        className={cn(
          'flex min-h-10 items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left shadow-sm shadow-black/[0.02] transition hover:border-neutral-300 focus:border-camp-500 focus:ring-3 focus:ring-camp-100 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:opacity-60 data-[invalid]:border-red-400',
          className,
        )}
      >
        <BaseSelect.Value
          placeholder={placeholder && <span className="text-neutral-400">{placeholder}</span>}
        />
        <BaseSelect.Icon className="flex shrink-0">
          <ChevronsUpDown aria-hidden className="size-3.5 text-neutral-500" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="z-50 outline-none"
          sideOffset={4}
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup className="max-h-[var(--available-height)] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1.5 text-sm shadow-xl shadow-camp-950/10 outline-none">
            {items.map((item) => (
              <BaseSelect.Item
                key={item.value}
                value={item.value}
                className="grid cursor-default grid-cols-[1rem_1fr] items-center gap-1.5 rounded-lg px-2.5 py-2 outline-none select-none data-[highlighted]:bg-camp-50 data-[highlighted]:text-camp-900"
              >
                <BaseSelect.ItemIndicator className="col-start-1 flex">
                  <Check aria-hidden className="size-3.5" />
                </BaseSelect.ItemIndicator>
                <BaseSelect.ItemText className="col-start-2">{item.label}</BaseSelect.ItemText>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
