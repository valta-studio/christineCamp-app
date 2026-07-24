'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';

export type DashboardNavItem = {
  href: string;
  label: string;
};

export function DashboardNav({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex min-w-max items-center gap-1" aria-label="Dashboard">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-camp-50 text-camp-900'
                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950',
            )}
          >
            {item.label}
            {active && (
              <span className="absolute inset-x-3 -bottom-[0.55rem] h-0.5 rounded-full bg-camp-600" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
