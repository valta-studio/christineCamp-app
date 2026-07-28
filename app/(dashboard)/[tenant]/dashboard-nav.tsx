'use client';

import {
  BookUser,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  Download,
  ListChecks,
  LogIn,
  Receipt,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/cn';

// Server layouts can't hand component references to this client component, so
// items carry an icon key and the mapping lives here.
const NAV_ICONS = {
  register: BookUser,
  checkin: UserCheck,
  bookings: CalendarCheck,
  calendar: CalendarDays,
  arrivals: LogIn,
  tasks: ListChecks,
  tax: Receipt,
  statistics: ChartColumn,
  export: Download,
  team: Users,
  settings: Settings,
} as const;

export type DashboardNavIcon = keyof typeof NAV_ICONS;

export type DashboardNavItem = {
  href: string;
  label: string;
  icon: DashboardNavIcon;
};

export function DashboardNav({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex min-w-max items-center gap-1" aria-label="Dashboard">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = NAV_ICONS[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-camp-50 text-camp-900'
                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950',
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" strokeWidth={active ? 2.25 : 2} />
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
