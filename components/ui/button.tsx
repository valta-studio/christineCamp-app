'use client';

import { Button as BaseButton } from '@base-ui/react/button';
import { cn } from './cn';

const VARIANTS = {
  primary: 'bg-neutral-900 font-medium text-white hover:bg-neutral-700 disabled:opacity-50',
  outline: 'border border-neutral-300 hover:bg-neutral-100 disabled:opacity-50',
} as const;

const SIZES = {
  sm: 'px-2 py-1 text-sm',
  md: 'px-3 py-2 text-sm',
} as const;

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  ...props
}: Omit<BaseButton.Props, 'className'> & {
  className?: string;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}) {
  return (
    <BaseButton className={cn('rounded', VARIANTS[variant], SIZES[size], className)} {...props} />
  );
}
