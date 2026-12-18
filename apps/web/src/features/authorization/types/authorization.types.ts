export type PermissionKey =
  | "customers.view"
  | "customers.create"
  | "customers.edit"
  | "customers.delete"
  | "partners.view"
  | "partners.create"
  | "partners.edit"
  | "partners.approve"
  | "commissions.view"
  | "commissions.create"
  | "commissions.edit"
  | "commissions.approve"
  | "payouts.view"
  | "payouts.create"
  | "payouts.approve"
  | "payouts.reconcile"
  | "invoices.view"
  | "invoices.create"
  | "invoices.edit"
  | "invoices.approve"
  | "payments.view"
  | "payments.record"
  | "payments.refund"
  | "payments.reconcile"
  | "reports.view"
  | "reports.create"
  | "reports.export"
  | "users.view"
  | "users.manage"
  | "roles.view"
  | "roles.manage"
  | "settings.view"
  | "settings.manage"
  | "audit_logs.view";

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
}

export interface PermissionModuleDefinition {
  id: string;
  label: string;
  description: string;
  permissions: PermissionDefinition[];
}

export type PermissionCollection =
  | readonly PermissionKey[]
  | ReadonlySet<PermissionKey>;
