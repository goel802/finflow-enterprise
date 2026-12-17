"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, FileSpreadsheet, History, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

const SUBNAV_ITEMS = [
  { href: "/commissions", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/commissions/rules", label: "Rules", icon: FileSpreadsheet, exact: false },
  { href: "/commissions/calculations", label: "Calculations", icon: Calculator, exact: false },
  { href: "/commissions/history", label: "Audit History", icon: History, exact: true },
] as const;

export function CommissionSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Commission module sections"
      className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
    >
      {SUBNAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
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
