'use client';

import { Input as BaseInput } from '@base-ui/react/input';
import { cn } from './cn';

export const INPUT_CLASSES =
  'rounded border border-neutral-300 px-2 py-1.5 disabled:opacity-50 data-[invalid]:border-red-400';

export function Input({
  className,
  ...props
}: Omit<BaseInput.Props, 'className'> & { className?: string }) {
  return <BaseInput className={cn(INPUT_CLASSES, className)} {...props} />;
}
