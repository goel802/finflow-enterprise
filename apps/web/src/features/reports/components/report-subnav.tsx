"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const REPORT_LINKS = [
  { href: "/reports", label: "Executive", exact: true },
  { href: "/reports/financial", label: "Financial", exact: true },
  { href: "/reports/revenue", label: "Revenue", exact: true },
  { href: "/reports/invoices", label: "Invoices", exact: true },
  { href: "/reports/payments", label: "Payments", exact: true },
  { href: "/reports/payouts", label: "Payouts", exact: true },
  { href: "/reports/commissions", label: "Commissions", exact: true },
  { href: "/reports/partners", label: "Partners", exact: true },
  { href: "/reports/customers", label: "Customers", exact: true },
  { href: "/reports/builder", label: "Report Builder", exact: true },
  { href: "/reports/saved", label: "Saved", exact: true },
  { href: "/reports/scheduled", label: "Scheduled", exact: true },
] as const;

export function ReportSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Reports and analytics sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3 print:hidden"
    >
      {REPORT_LINKS.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              active
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
