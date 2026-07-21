'use client';

import { Button as BaseButton } from '@base-ui/react/button';
import { cn } from './cn';

const VARIANTS = {
  primary:
    'border border-camp-800 bg-camp-800 font-semibold text-white shadow-sm shadow-camp-950/10 hover:border-camp-700 hover:bg-camp-700 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
  outline:
    'border border-neutral-200 bg-white font-semibold text-neutral-700 shadow-sm hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
} as const;

const SIZES = {
  sm: 'min-h-8 px-2.5 py-1 text-xs',
  md: 'min-h-10 px-4 py-2 text-sm',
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
    <BaseButton
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl transition-all duration-150',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
