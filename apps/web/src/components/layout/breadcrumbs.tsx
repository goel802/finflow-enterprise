"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { FLAT_NAV_ITEMS } from "@/lib/navigation";
import type { BreadcrumbSegment } from "@/types/navigation";

function buildBreadcrumbs(pathname: string): BreadcrumbSegment[] {
  const matched = FLAT_NAV_ITEMS.find((item) => item.href === pathname);

  if (pathname === "/dashboard" || !pathname) {
    return [
      { label: "Workspace", href: "/dashboard" },
      { label: "Dashboard" },
    ];
  }

  if (matched) {
    return [
      { label: "Workspace", href: "/dashboard" },
      { label: matched.label },
    ];
  }

  const segments = pathname.split("/").filter(Boolean);
  return [
    { label: "Workspace", href: "/dashboard" },
    ...segments.map((segment, index) => ({
      label: segment
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      href:
        index < segments.length - 1
          ? `/${segments.slice(0, index + 1).join("/")}`
          : undefined,
    })),
  ];
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = buildBreadcrumbs(pathname);

  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm sm:flex">
      <Link
        href="/dashboard"
        className="flex items-center text-slate-400 transition-colors hover:text-slate-700"
        aria-label="FinFlow Home"
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
      {segments.map((segment, index) => {
        const isLast = index === segments.length - 1;
        return (
          <span key={`${segment.label}-${index}`} className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            {segment.href && !isLast ? (
              <Link
                href={segment.href}
                className="font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                {segment.label}
              </Link>
            ) : (
              <span className="font-semibold text-slate-900" aria-current="page">
                {segment.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
