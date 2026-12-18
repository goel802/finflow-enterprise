import type { LucideIcon } from "lucide-react";
import type { PermissionKey } from "@/features/authorization/types/authorization.types";

export type NavItemStatus = "active" | "planned";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  status: NavItemStatus;
  badge?: string;
  description?: string;
  requiredPermissions?: PermissionKey[];
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}
