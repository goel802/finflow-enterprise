"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { Sidebar } from "./sidebar";

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNav({ open, onClose }: MobileNavProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="absolute top-3.5 -right-11 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/90 text-white shadow-md hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <Sidebar
          collapsed={false}
          onToggleCollapse={onClose}
          onNavigate={onClose}
          isMobile
        />
      </div>
    </div>
  );
}
