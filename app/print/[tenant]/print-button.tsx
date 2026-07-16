'use client';

export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white"
    >
      {label}
    </button>
  );
}
