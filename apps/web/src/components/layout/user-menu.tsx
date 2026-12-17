"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Building2, ChevronDown, LogOut, ShieldCheck, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useClickOutside } from "@/hooks/use-click-outside";
import type { UserProfile } from "@/types/dashboard";

const CURRENT_USER: UserProfile = {
  name: "Elena Vance",
  email: "elena.vance@finflow.io",
  role: "VP of Financial Ops",
  organization: "Acme Global Corp",
  initials: "EV",
};

export function UserMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useClickOutside(containerRef, isOpen, () => setIsOpen(false));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Open user profile menu"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
      >
        <Avatar initials={CURRENT_USER.initials} size="sm" />
        <div className="hidden text-left md:block">
          <p className="text-xs font-semibold leading-tight text-slate-900">
            {CURRENT_USER.name}
          </p>
          <p className="text-[11px] leading-tight text-slate-500">
            {CURRENT_USER.role}
          </p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className="hidden h-3.5 w-3.5 text-slate-400 md:block"
        />
      </button>

      {isOpen ? (
        <div
          role="menu"
          aria-label="User menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">
              {CURRENT_USER.name}
            </p>
            <p className="truncate text-xs text-slate-500">
              {CURRENT_USER.email}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              <Building2 className="h-3 w-3 text-slate-500" aria-hidden="true" />
              {CURRENT_USER.organization}
            </div>
          </div>

          <div className="p-1.5">
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Organization Settings
            </Link>
            <Link
              href="/roles"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Roles & Permissions
            </Link>
          </div>

          <div className="border-t border-slate-100 p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-red-600 transition-colors hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
