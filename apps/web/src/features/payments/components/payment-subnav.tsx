"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  GitCompareArrows,
  History,
  LayoutGrid,
  ListChecks,
  PlusCircle,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAYMENT_SUBNAV = [
  { href: "/payments", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/payments/transactions", label: "Transactions", icon: ListChecks, exact: false },
  { href: "/payments/record", label: "Record Payment", icon: PlusCircle, exact: true },
  { href: "/payments/refunds", label: "Refunds", icon: RotateCcw, exact: false },
  { href: "/payments/reconciliation", label: "Reconciliation", icon: GitCompareArrows, exact: false },
  { href: "/payments/methods", label: "Methods", icon: CreditCard, exact: true },
  { href: "/payments/history", label: "History", icon: History, exact: true },
] as const;

export function PaymentSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Payment module sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
    >
      {PAYMENT_SUBNAV.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
