'use client';

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { Check } from 'lucide-react';
import { cn } from './cn';

export function Checkbox({
  className,
  ...props
}: Omit<BaseCheckbox.Root.Props, 'className'> & { className?: string }) {
  return (
    <BaseCheckbox.Root
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-md border border-neutral-300 bg-white shadow-sm transition data-[checked]:border-camp-700 data-[checked]:bg-camp-700',
        className,
      )}
      {...props}
    >
      <BaseCheckbox.Indicator className="flex text-white data-[unchecked]:hidden">
        <Check aria-hidden className="size-3" strokeWidth={3} />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
}
