'use client';

import { Input as BaseInput } from '@base-ui/react/input';
import { cn } from './cn';

export const INPUT_CLASSES =
  'min-h-10 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-neutral-900 shadow-sm shadow-black/[0.02] transition placeholder:text-neutral-400 hover:border-neutral-300 focus:border-camp-500 focus:ring-3 focus:ring-camp-100 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:opacity-60 data-[invalid]:border-red-400 data-[invalid]:ring-red-100';

export function Input({
  className,
  ...props
}: Omit<BaseInput.Props, 'className'> & { className?: string }) {
  return <BaseInput className={cn(INPUT_CLASSES, className)} {...props} />;
}
