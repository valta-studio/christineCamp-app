'use client';

import { Field as BaseField } from '@base-ui/react/field';
import { cn } from './cn';
import { INPUT_CLASSES } from './input';

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <BaseField.Control render={<textarea {...props} />} className={cn(INPUT_CLASSES, className)} />
  );
}
