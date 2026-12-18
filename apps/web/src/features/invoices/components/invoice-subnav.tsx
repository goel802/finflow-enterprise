"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  FileSpreadsheet,
  History,
  LayoutGrid,
  ListChecks,
  Repeat,
} from "lucide-react";
import { cn } from "@/lib/utils";

const INVOICE_SUBNAV = [
  { href: "/invoices", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/invoices/records", label: "Invoices", icon: ListChecks, exact: false },
  { href: "/invoices/templates", label: "Templates", icon: FileSpreadsheet, exact: true },
  { href: "/invoices/recurring", label: "Recurring", icon: Repeat, exact: true },
  { href: "/invoices/approvals", label: "Approvals", icon: CheckSquare, exact: true },
  { href: "/invoices/history", label: "History", icon: History, exact: true },
] as const;

export function InvoiceSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Invoice module sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
    >
      {INVOICE_SUBNAV.map((item) => {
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
