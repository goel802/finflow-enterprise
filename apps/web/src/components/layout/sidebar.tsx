"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Layers,
} from "lucide-react";
import { NAVIGATION_GROUPS } from "@/lib/navigation";
import { usePermissions } from "@/features/authorization/hooks/use-permissions";
import { cn } from "@/lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate?: () => void;
  isMobile?: boolean;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  onNavigate,
  isMobile = false,
}: SidebarProps) {
  const pathname = usePathname();
  const isCompact = collapsed && !isMobile;
  const { hasAnyPermission } = usePermissions();

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "flex h-full flex-col border-r border-slate-800/80 bg-[#0B1324] text-slate-300 transition-all duration-200",
        isCompact ? "w-[72px]" : "w-64"
      )}
    >
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800/80 px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          {!isCompact ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-white">
                FinFlow
              </p>
              <p className="truncate text-[11px] font-medium text-slate-400">
                Enterprise Suite
              </p>
            </div>
          ) : null}
        </Link>

        {!isMobile ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCompact ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
          >
            {isCompact ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      {/* Tenant context */}
      {!isCompact ? (
        <div className="border-b border-slate-800/80 px-4 py-3">
          <div className="flex items-center justify-between rounded-lg bg-[#131E36] px-3 py-2 ring-1 ring-slate-800">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                Acme Global Corp
              </p>
              <p className="truncate text-[11px] text-slate-400">
                Production Tenant
              </p>
            </div>
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
          </div>
        </div>
      ) : null}

      {/* Navigation groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAVIGATION_GROUPS.map((group) => (
          <div key={group.id}>
            {!isCompact ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                {group.label}
              </p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-slate-800" />
            )}
            <ul className="space-y-0.5">
              {group.items
                .filter((item) =>
                  item.requiredPermissions
                    ? hasAnyPermission(item.requiredPermissions)
                    : true,
                )
                .map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`));
                const isPlanned = item.status === "planned";

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={
                        isCompact
                          ? isPlanned
                            ? `${item.label} (Planned)`
                            : item.label
                          : undefined
                      }
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                        isCompact && "justify-center px-2",
                        isActive
                          ? "bg-blue-600 text-white shadow-xs"
                          : isPlanned
                            ? "text-slate-400 hover:bg-[#131E36] hover:text-slate-200"
                            : "text-slate-200 hover:bg-[#131E36] hover:text-white"
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive
                            ? "text-white"
                            : isPlanned
                              ? "text-slate-500 group-hover:text-slate-300"
                              : "text-slate-300 group-hover:text-white"
                        )}
                      />
                      {!isCompact ? (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.badge ? (
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] font-medium",
                                isActive
                                  ? "bg-blue-500/40 text-white"
                                  : "bg-slate-800 text-slate-400"
                              )}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      {!isCompact ? (
        <div className="border-t border-slate-800/80 px-4 py-3 text-[11px] text-slate-500">
          FinFlow Platform v1.0 &middot; Phase 1
        </div>
      ) : null}
    </aside>
  );
}
