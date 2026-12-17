"use client";

import { Suspense } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "./breadcrumbs";
import { GlobalSearch } from "./global-search";
import { NotificationsDropdown } from "./notifications-dropdown";
import { UserMenu } from "./user-menu";

interface TopNavbarProps {
  onOpenMobileNav: () => void;
}

export function TopNavbar({ onOpenMobileNav }: TopNavbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>
        <Suspense fallback={<div className="hidden h-4 w-32 sm:block" />}>
          <Breadcrumbs />
        </Suspense>
      </div>

      <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
        <GlobalSearch />
        <div className="flex items-center gap-1 border-l border-slate-200 pl-2 sm:gap-1.5 sm:pl-3">
          <NotificationsDropdown />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
