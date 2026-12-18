import type {
  PermissionKey,
  PermissionModuleDefinition,
} from "../types/authorization.types";

export const PERMISSION_MODULES: PermissionModuleDefinition[] = [
  {
    id: "customers",
    label: "Customers",
    description: "Enterprise customer accounts, onboarding, and archival.",
    permissions: [
      {
        key: "customers.view",
        label: "View",
        description: "View customer profiles and account details.",
      },
      {
        key: "customers.create",
        label: "Create",
        description: "Create new customer records.",
      },
      {
        key: "customers.edit",
        label: "Edit",
        description: "Modify customer details and assignments.",
      },
      {
        key: "customers.delete",
        label: "Archive",
        description: "Archive customer records.",
      },
    ],
  },
  {
    id: "partners",
    label: "Partners",
    description: "Partner onboarding, KYC verification, and operational status.",
    permissions: [
      {
        key: "partners.view",
        label: "View",
        description: "View partner profiles and masked banking metadata.",
      },
      {
        key: "partners.create",
        label: "Create",
        description: "Onboard new channel or referral partners.",
      },
      {
        key: "partners.edit",
        label: "Edit",
        description: "Update partner profile and operational settings.",
      },
      {
        key: "partners.approve",
        label: "Approve",
        description: "Approve or reject partner KYC verification.",
      },
    ],
  },
  {
    id: "commissions",
    label: "Commissions",
    description: "Commission rules, calculations, and reversals.",
    permissions: [
      {
        key: "commissions.view",
        label: "View",
        description: "View commission rules and calculation ledgers.",
      },
      {
        key: "commissions.create",
        label: "Create",
        description: "Create new commission rules.",
      },
      {
        key: "commissions.edit",
        label: "Edit",
        description: "Version or deactivate commission rules.",
      },
      {
        key: "commissions.approve",
        label: "Approve",
        description: "Approve, reject, or reverse commission calculations.",
      },
    ],
  },
  {
    id: "payouts",
    label: "Payouts",
    description: "Payout batch creation, approvals, and reconciliation.",
    permissions: [
      {
        key: "payouts.view",
        label: "View",
        description: "View payout batches and disbursement records.",
      },
      {
        key: "payouts.create",
        label: "Create",
        description: "Assemble and submit new payout batches.",
      },
      {
        key: "payouts.approve",
        label: "Approve",
        description: "Approve or reject submitted payout batches.",
      },
      {
        key: "payouts.reconcile",
        label: "Reconcile",
        description: "Reconcile payout settlements and retries.",
      },
    ],
  },
  {
    id: "invoices",
    label: "Invoices",
    description: "Invoice drafting, approvals, issuance, and voiding.",
    permissions: [
      {
        key: "invoices.view",
        label: "View",
        description: "View invoices, templates, and recurring schedules.",
      },
      {
        key: "invoices.create",
        label: "Create",
        description: "Create draft invoices and recurring templates.",
      },
      {
        key: "invoices.edit",
        label: "Edit",
        description: "Edit draft invoices before approval.",
      },
      {
        key: "invoices.approve",
        label: "Approve",
        description: "Approve, issue, cancel, or void invoices.",
      },
    ],
  },
  {
    id: "payments",
    label: "Payments",
    description: "Incoming collections, allocations, refunds, and matching.",
    permissions: [
      {
        key: "payments.view",
        label: "View",
        description: "View incoming payments and bank reconciliation status.",
      },
      {
        key: "payments.record",
        label: "Record",
        description: "Record manual payments and allocate to invoices.",
      },
      {
        key: "payments.refund",
        label: "Refund",
        description: "Request and approve customer refunds.",
      },
      {
        key: "payments.reconcile",
        label: "Reconcile",
        description: "Match bank statements against recorded payments.",
      },
    ],
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    description: "Executive analytics, custom report builder, and exports.",
    permissions: [
      {
        key: "reports.view",
        label: "View",
        description: "View executive financial and operational reports.",
      },
      {
        key: "reports.create",
        label: "Create",
        description: "Save custom reports and simulated schedules.",
      },
      {
        key: "reports.export",
        label: "Export",
        description: "Export report datasets to CSV, PDF, or XLSX.",
      },
    ],
  },
  {
    id: "users",
    label: "User Management",
    description: "Workspace users, invitations, and account status controls.",
    permissions: [
      {
        key: "users.view",
        label: "View",
        description: "View workspace user directory and invitations.",
      },
      {
        key: "users.manage",
        label: "Manage",
        description: "Invite, edit, activate, deactivate, and suspend users.",
      },
    ],
  },
  {
    id: "roles",
    label: "Roles & Permissions",
    description: "RBAC role definitions and permission matrix governance.",
    permissions: [
      {
        key: "roles.view",
        label: "View",
        description: "View roles and permission matrices.",
      },
      {
        key: "roles.manage",
        label: "Manage",
        description: "Create, duplicate, edit, and delete custom roles.",
      },
    ],
  },
  {
    id: "settings",
    label: "Settings & Audit Logs",
    description: "Tenant profile, security, financial prefs, and audit trail.",
    permissions: [
      {
        key: "settings.view",
        label: "View Settings",
        description: "View organization, general, security, and financial settings.",
      },
      {
        key: "settings.manage",
        label: "Manage Settings",
        description: "Update organization, security, and financial preferences.",
      },
      {
        key: "audit_logs.view",
        label: "View Audit Logs",
        description: "Inspect read-only security and configuration audit logs.",
      },
    ],
  },
];

export const ALL_PERMISSIONS: PermissionKey[] = PERMISSION_MODULES.flatMap(
  (mod) => mod.permissions.map((p) => p.key),
);

export const ADMIN_CRITICAL_PERMISSIONS: PermissionKey[] = [
  "users.manage",
  "roles.manage",
];
