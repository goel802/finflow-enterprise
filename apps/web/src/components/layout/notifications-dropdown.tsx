"use client";

import { useRef, useState } from "react";
import { Bell, CheckCheck, ShieldAlert, Users, Wallet, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClickOutside } from "@/hooks/use-click-outside";
import { useNotifications } from "@/features/dashboard/hooks/use-dashboard";
import type { NotificationItem } from "@/types/dashboard";
import { cn } from "@/lib/utils";

const CATEGORY_ICON = {
  payout: Wallet,
  customer: Users,
  security: ShieldAlert,
  system: Zap,
} as const;

export function NotificationsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: notifications = [] } = useNotifications();
  useClickOutside(containerRef, isOpen, () => setIsOpen(false));

  const items: NotificationItem[] = notifications.map((item) => ({
    ...item,
    unread: item.unread && !readIds.includes(item.id),
  }));

  const unreadCount = items.filter((item) => item.unread).length;

  function markAllRead() {
    setReadIds(notifications.map((item) => item.id));
  }

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative text-slate-600 hover:text-slate-900"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
        ) : null}
      </Button>

      {isOpen ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Notifications
              </h3>
              <p className="text-xs text-slate-500">
                {unreadCount > 0
                  ? `${unreadCount} unread operational alerts`
                  : "All caught up"}
              </p>
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            ) : null}
          </div>

          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.map((item) => {
              const Icon = CATEGORY_ICON[item.category];
              return (
                <li
                  key={item.id}
                  onClick={() =>
                    setReadIds((prev) =>
                      prev.includes(item.id) ? prev : [...prev, item.id]
                    )
                  }
                  className={cn(
                    "flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-slate-50",
                    item.unread && "bg-blue-50/40"
                  )}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.title}
                      </p>
                      {item.unread ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.description}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-400">
                      {item.timestamp}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
