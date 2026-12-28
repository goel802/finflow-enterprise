export interface PermissionCatalogEntry {
  key: PermissionKey;
  name: string;
  description: string;
  module: string;
}

export const PERMISSION_CATALOG = [
  // Customers
  {
    key: "customers.read",
    name: "View Customers",
    description: "View customer profiles and account details.",
    module: "customers",
  },
  {
    key: "customers.create",
    name: "Create Customers",
    description: "Create new customer records.",
    module: "customers",
  },
  {
    key: "customers.update",
    name: "Update Customers",
    description: "Edit customer profiles and assignments.",
    module: "customers",
  },
  {
    key: "customers.delete",
    name: "Delete Customers",
    description: "Archive or deactivate customer records.",
    module: "customers",
  },

  // Partners
  {
    key: "partners.read",
    name: "View Partners",
    description: "View partner profiles and verification status.",
    module: "partners",
  },
  {
    key: "partners.create",
    name: "Create Partners",
    description: "Onboard new partner records.",
    module: "partners",
  },
  {
    key: "partners.update",
    name: "Update Partners",
    description: "Modify partner profile and operational status.",
    module: "partners",
  },
  {
    key: "partners.delete",
    name: "Delete Partners",
    description: "Deactivate or remove partner records.",
    module: "partners",
  },
  {
    key: "partners.verify",
    name: "Verify Partners",
    description: "Approve or reject partner KYC verification documents.",
    module: "partners",
  },

  // Commissions
  {
    key: "commissions.read",
    name: "View Commissions",
    description: "View commission rules and calculation ledgers.",
    module: "commissions",
  },
  {
    key: "commissions.create",
    name: "Create Commissions",
    description: "Create commission rules and calculations.",
    module: "commissions",
  },
  {
    key: "commissions.update",
    name: "Update Commissions",
    description: "Update or version commission rules.",
    module: "commissions",
  },
  {
    key: "commissions.approve",
    name: "Approve Commissions",
    description: "Approve, reject, or reverse commission calculations.",
    module: "commissions",
  },

  // Payouts
  {
    key: "payouts.read",
    name: "View Payouts",
    description: "View payout batches and disbursement records.",
    module: "payouts",
  },
  {
    key: "payouts.create",
    name: "Create Payouts",
    description: "Assemble and submit payout batches.",
    module: "payouts",
  },
  {
    key: "payouts.approve",
    name: "Approve Payouts",
    description: "Approve or reject submitted payout batches.",
    module: "payouts",
  },
  {
    key: "payouts.process",
    name: "Process Payouts",
    description: "Initiate payout disbursement and reconciliation.",
    module: "payouts",
  },

  // Invoices
  {
    key: "invoices.read",
    name: "View Invoices",
    description: "View invoices, templates, and recurring schedules.",
    module: "invoices",
  },
  {
    key: "invoices.create",
    name: "Create Invoices",
    description: "Create draft invoices.",
    module: "invoices",
  },
  {
    key: "invoices.update",
    name: "Update Invoices",
    description: "Modify draft invoices before issuance.",
    module: "invoices",
  },
  {
    key: "invoices.issue",
    name: "Issue Invoices",
    description: "Approve, issue, cancel, or void invoices.",
    module: "invoices",
  },

  // Payments
  {
    key: "payments.read",
    name: "View Payments",
    description: "View incoming payments and reconciliation records.",
    module: "payments",
  },
  {
    key: "payments.create",
    name: "Record Payments",
    description: "Record and allocate incoming payments.",
    module: "payments",
  },
  {
    key: "payments.refund",
    name: "Refund Payments",
    description: "Request and approve customer refunds.",
    module: "payments",
  },

  // Reports
  {
    key: "reports.read",
    name: "View Reports",
    description: "View financial and operational analytics.",
    module: "reports",
  },
  {
    key: "reports.export",
    name: "Export Reports",
    description: "Export report datasets to CSV, PDF, or XLSX.",
    module: "reports",
  },

  // Users
  {
    key: "users.read",
    name: "View Users",
    description: "View organization members and invitations.",
    module: "users",
  },
  {
    key: "users.invite",
    name: "Invite Users",
    description: "Invite new members to the organization.",
    module: "users",
  },
  {
    key: "users.update",
    name: "Update Users",
    description: "Update member profile and department details.",
    module: "users",
  },
  {
    key: "users.deactivate",
    name: "Deactivate Users",
    description: "Suspend or deactivate organization memberships.",
    module: "users",
  },

  // Roles
  {
    key: "roles.read",
    name: "View Roles",
    description: "View organization roles and permission matrices.",
    module: "roles",
  },
  {
    key: "roles.create",
    name: "Create Roles",
    description: "Create custom organization roles.",
    module: "roles",
  },
  {
    key: "roles.update",
    name: "Update Roles",
    description: "Modify custom role permissions.",
    module: "roles",
  },
  {
    key: "roles.delete",
    name: "Delete Roles",
    description: "Delete unused custom organization roles.",
    module: "roles",
  },
  {
    key: "roles.assign",
    name: "Assign Roles",
    description: "Assign or unassign organization roles on memberships.",
    module: "roles",
  },

  // Settings & Audit Logs
  {
    key: "settings.read",
    name: "View Settings",
    description: "View organization configuration and preferences.",
    module: "settings",
  },
  {
    key: "settings.update",
    name: "Update Settings",
    description: "Modify organization settings and preferences.",
    module: "settings",
  },
  {
    key: "audit_logs.read",
    name: "View Audit Logs",
    description: "Inspect organization security and governance audit logs.",
    module: "audit_logs",
  },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]["key"];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] =
  PERMISSION_CATALOG.map((p) => p.key);

export type DefaultRoleName =
  | "OWNER"
  | "ADMIN"
  | "FINANCE_MANAGER"
  | "FINANCE_EXECUTIVE"
  | "SALES_MANAGER"
  | "VIEWER";

export interface DefaultRoleDefinition {
  name: DefaultRoleName;
  description: string;
  permissions: readonly PermissionKey[];
}

export const DEFAULT_ROLE_DEFINITIONS: readonly DefaultRoleDefinition[] = [
  {
    name: "OWNER",
    description:
      "Organization owner with all organization-level operational, financial, and RBAC permissions.",
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    name: "ADMIN",
    description:
      "Organization administrator managing users, roles, settings, and operational oversight without platform-wide privileges.",
    permissions: [
      "customers.read",
      "customers.create",
      "customers.update",
      "partners.read",
      "partners.create",
      "partners.update",
      "partners.verify",
      "commissions.read",
      "payouts.read",
      "invoices.read",
      "payments.read",
      "reports.read",
      "reports.export",
      "users.read",
      "users.invite",
      "users.update",
      "users.deactivate",
      "roles.read",
      "roles.create",
      "roles.update",
      "roles.delete",
      "roles.assign",
      "settings.read",
      "settings.update",
      "audit_logs.read",
    ],
  },
  {
    name: "FINANCE_MANAGER",
    description:
      "Approves commissions, payout batches, invoices, and customer refunds, and exports financial reports.",
    permissions: [
      "customers.read",
      "partners.read",
      "partners.verify",
      "commissions.read",
      "commissions.create",
      "commissions.update",
      "commissions.approve",
      "payouts.read",
      "payouts.create",
      "payouts.approve",
      "payouts.process",
      "invoices.read",
      "invoices.create",
      "invoices.update",
      "invoices.issue",
      "payments.read",
      "payments.create",
      "payments.refund",
      "reports.read",
      "reports.export",
      "audit_logs.read",
    ],
  },
  {
    name: "FINANCE_EXECUTIVE",
    description:
      "Prepares draft invoices, payout batches, and payment records without final approval or refund authority.",
    permissions: [
      "customers.read",
      "partners.read",
      "commissions.read",
      "payouts.read",
      "payouts.create",
      "invoices.read",
      "invoices.create",
      "invoices.update",
      "payments.read",
      "payments.create",
      "reports.read",
    ],
  },
  {
    name: "SALES_MANAGER",
    description:
      "Manages customer accounts, partner onboarding, and draft billing workflows.",
    permissions: [
      "customers.read",
      "customers.create",
      "customers.update",
      "partners.read",
      "partners.create",
      "partners.update",
      "partners.verify",
      "commissions.read",
      "invoices.read",
      "invoices.create",
      "reports.read",
    ],
  },
  {
    name: "VIEWER",
    description:
      "Read-only organization member with view access across business modules.",
    permissions: [
      "customers.read",
      "partners.read",
      "commissions.read",
      "payouts.read",
      "invoices.read",
      "payments.read",
      "reports.read",
    ],
  },
];
