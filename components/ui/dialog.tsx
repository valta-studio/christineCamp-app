'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

export { Dialog };

const sizeClasses = {
  md: 'max-w-lg',
  lg: 'max-w-3xl',
} as const;

export function DialogContent({
  size = 'lg',
  className,
  children,
  ...popupProps
}: { size?: keyof typeof sizeClasses; className?: string } & Omit<
  ComponentProps<typeof Dialog.Popup>,
  'className'
>) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 min-h-dvh bg-camp-950/45 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute" />
      <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
        <Dialog.Popup
          className={cn(
            'flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-black/[0.07] bg-[#fafbf8] text-neutral-900 shadow-2xl shadow-camp-950/25 transition-[transform,opacity] duration-200 ease-out data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 sm:max-h-[min(48rem,calc(100dvh-3rem))] sm:rounded-3xl sm:data-ending-style:scale-[0.98] sm:data-ending-style:translate-y-0 sm:data-starting-style:scale-[0.98] sm:data-starting-style:translate-y-0',
            sizeClasses[size],
            className,
          )}
          {...popupProps}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Portal>
  );
}

export function DialogHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Optional action row rendered below the title, inside the sticky header. */
  actions?: ReactNode;
}) {
  const tCommon = useTranslations('common');
  return (
    <header className="shrink-0 border-b border-neutral-100 bg-white px-5 py-3.5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && (
            <span className="mb-0.5 block text-[0.68rem] font-bold uppercase tracking-[0.14em] text-camp-600">
              {eyebrow}
            </span>
          )}
          <Dialog.Title className="truncate font-display text-xl font-semibold text-neutral-950">
            {title}
          </Dialog.Title>
          {description && (
            <Dialog.Description className="mt-0.5 text-sm font-medium text-neutral-500">
              {description}
            </Dialog.Description>
          )}
        </div>
        <Dialog.Close
          aria-label={tCommon('close')}
          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-500 shadow-sm transition hover:bg-neutral-100 hover:text-neutral-900"
        >
          <X aria-hidden className="size-4" />
        </Dialog.Close>
      </div>
      {actions && <div className="mt-3">{actions}</div>}
    </header>
  );
}

export function DialogBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('overflow-y-auto px-5 py-4 sm:px-6 sm:py-5', className)}>{children}</div>;
}

export function DialogFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <footer
      className={cn(
        'flex shrink-0 justify-end gap-3 border-t border-neutral-100 bg-white px-5 py-3 sm:px-6',
        className,
      )}
    >
      {children}
    </footer>
  );
}

/** Footer close button used by details dialogs. */
export function DialogCloseButton({ children }: { children: ReactNode }) {
  return (
    <Dialog.Close className="min-h-10 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 shadow-sm transition hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800">
      {children}
    </Dialog.Close>
  );
}

/**
 * Standard row-details modal: text-link trigger in a table cell, header with
 * eyebrow/title, scrollable body, footer close. Fetch-on-open dialogs pass
 * `onOpenChange` to load data lazily.
 */
export function DetailsDialog({
  triggerLabel,
  triggerTestId,
  modalTestId,
  eyebrow,
  title,
  description,
  size = 'lg',
  open,
  onOpenChange,
  headerActions,
  children,
}: {
  /** Omit to render without a trigger (fully controlled via `open`). */
  triggerLabel?: ReactNode;
  triggerTestId?: string;
  modalTestId: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  size?: keyof typeof sizeClasses;
  /** Controlled open state — pass with onOpenChange to keep the dialog open
      across page revalidation (e.g. after an in-modal mutation). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Action row rendered inside the sticky header, below the title. */
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const tCommon = useTranslations('common');
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {triggerLabel !== undefined && (
        <Dialog.Trigger
          data-testid={triggerTestId}
          className="mt-1 inline-flex items-center rounded-md text-xs font-semibold text-camp-700 underline-offset-4 transition hover:text-camp-900 hover:underline"
        >
          {triggerLabel}
        </Dialog.Trigger>
      )}
      <DialogContent size={size} data-testid={modalTestId}>
        <DialogHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          actions={headerActions}
        />
        <DialogBody>{children}</DialogBody>
        <DialogFooter>
          <DialogCloseButton>{tCommon('close')}</DialogCloseButton>
        </DialogFooter>
      </DialogContent>
    </Dialog.Root>
  );
}
