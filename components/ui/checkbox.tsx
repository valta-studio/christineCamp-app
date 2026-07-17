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
        'flex size-4 shrink-0 items-center justify-center rounded border border-neutral-400 bg-white data-[checked]:border-neutral-900 data-[checked]:bg-neutral-900',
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
