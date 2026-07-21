import { cn } from './cn';

export function CampMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-xl bg-camp-800 text-white shadow-sm shadow-camp-950/20',
        className,
      )}
    >
      <svg viewBox="0 0 32 32" fill="none" className="size-7">
        <circle cx="23.5" cy="8.5" r="3" fill="#F5D98D" />
        <path
          d="M5.5 24.5 14.2 9l5.2 9.2 2.1-3.7 5 10H5.5Z"
          fill="currentColor"
          fillOpacity=".2"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="m10.8 24.5 3.4-6.1 3.4 6.1" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    </span>
  );
}
