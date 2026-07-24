'use client';

import { Field as BaseField } from '@base-ui/react/field';
import { Fieldset as BaseFieldset } from '@base-ui/react/fieldset';
import { cn } from './cn';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

export function Field({ className, ...props }: WithClassName<BaseField.Root.Props>) {
  return <BaseField.Root className={cn('flex flex-col gap-1.5 text-sm', className)} {...props} />;
}

export function FieldLabel({ className, ...props }: WithClassName<BaseField.Label.Props>) {
  return (
    <BaseField.Label
      className={cn('text-xs font-semibold uppercase tracking-wide text-neutral-600', className)}
      {...props}
    />
  );
}

export function FieldDescription({
  className,
  ...props
}: WithClassName<BaseField.Description.Props>) {
  return <BaseField.Description className={cn('text-xs text-neutral-500', className)} {...props} />;
}

export function FieldError({ className, ...props }: WithClassName<BaseField.Error.Props>) {
  return <BaseField.Error className={cn('text-xs text-red-600', className)} {...props} />;
}

export function Fieldset({ className, ...props }: WithClassName<BaseFieldset.Root.Props>) {
  return <BaseFieldset.Root className={className} {...props} />;
}

export function FieldsetLegend({ className, ...props }: WithClassName<BaseFieldset.Legend.Props>) {
  return (
    <BaseFieldset.Legend
      className={cn(
        'mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-600',
        className,
      )}
      {...props}
    />
  );
}
