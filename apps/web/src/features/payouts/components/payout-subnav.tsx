"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  GitCompareArrows,
  History,
  Layers,
  LayoutGrid,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAYOUT_SUBNAV = [
  { href: "/payouts", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/payouts/records", label: "Records", icon: ListChecks, exact: false },
  { href: "/payouts/batches", label: "Batches", icon: Layers, exact: false },
  { href: "/payouts/approvals", label: "Approvals", icon: CheckSquare, exact: true },
  { href: "/payouts/reconciliation", label: "Reconciliation", icon: GitCompareArrows, exact: true },
  { href: "/payouts/history", label: "History", icon: History, exact: true },
] as const;

export function PayoutSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Payout module sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
    >
      {PAYOUT_SUBNAV.map((item) => {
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
