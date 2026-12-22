"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/notifications", label: "Inbox" },
  { href: "/notifications/preferences", label: "Preferences" },
  { href: "/notifications/templates", label: "Templates" },
  { href: "/notifications/activity", label: "Delivery Activity" },
];

export function NotificationsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Notifications sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
    >
      {LINKS.map((item) => {
        const isActive =
          item.href === "/notifications"
            ? pathname === "/notifications"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
