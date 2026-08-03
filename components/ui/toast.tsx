'use client';

import { Toast } from '@base-ui/react/toast';
import { CheckCircle2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

/** Fire from any child of ToastProvider: useToast().add({ description, type: 'success' }). */
export const useToast = Toast.useToastManager;

/** Custom payload: extra DOM attributes for the toast root (e.g. test ids). */
export type ToastData = { attributes?: Record<string, string> };

/**
 * App toast surface (Base UI): wrap the page content, toasts stack top-center
 * above dialogs (z-60 vs z-50) and auto-dismiss after 5 s.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed left-1/2 top-4 z-60 flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 flex-col items-stretch gap-2">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ToastList() {
  const { toasts } = Toast.useToastManager<ToastData>();
  const tCommon = useTranslations('common');
  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      data-testid="toast"
      {...toast.data?.attributes}
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 shadow-lg transition-[transform,opacity] duration-200 ease-out data-ending-style:-translate-y-2 data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:opacity-0 ${
        toast.type === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 shadow-emerald-950/10'
          : 'border-neutral-200 bg-white text-neutral-800 shadow-camp-950/10'
      }`}
    >
      {toast.type === 'success' && (
        <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
      )}
      <Toast.Description className="flex-1 text-sm font-medium leading-relaxed" />
      <Toast.Close
        aria-label={tCommon('close')}
        className="rounded-md p-0.5 opacity-60 transition hover:opacity-100"
      >
        <X aria-hidden className="size-3.5" />
      </Toast.Close>
    </Toast.Root>
  ));
}
