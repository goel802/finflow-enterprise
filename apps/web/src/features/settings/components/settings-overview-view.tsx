"use client";

import Link from "next/link";
import {
  Activity,
  Bell,
  Building2,
  DollarSign,
  Info,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { useSettingsBundle } from "../hooks/use-settings";
import { SettingsNav } from "./settings-nav";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function SettingsOverviewView() {
  const { data, isLoading } = useSettingsBundle();

  const sections = data
    ? [
        {
          href: "/settings/organization",
          title: "Organization Profile",
          icon: Building2,
          summary: `${data.organization.organizationName} • ${data.organization.planName} (${data.organization.seatsUsed}/${data.organization.seatLimit} seats)`,
          description:
            "Legal entity metadata, primary operations email, and tenant identity.",
        },
        {
          href: "/settings/general",
          title: "General Preferences",
          icon: Sliders,
          summary: `${data.general.timezone} • ${data.general.dateFormat}`,
          description:
            "Default language, timezone, date formatting, and table pagination size.",
        },
        {
          href: "/settings/security",
          title: "Security & SSO",
          icon: ShieldCheck,
          summary: `MFA ${data.security.enforceMfa ? "Enforced" : "Optional"} • ${data.security.sessionTimeoutMinutes}m timeout`,
          description:
            "Simulated workspace MFA policy, idle timeout, SAML SSO, and IP allowlist.",
        },
        {
          href: "/settings/notifications",
          title: "Notification Preferences",
          icon: Bell,
          summary: `Digest to ${data.notifications.digestRecipientEmail}`,
          description:
            "Simulated alert routing for payouts, failed payments, and role changes.",
        },
        {
          href: "/settings/financial",
          title: "Financial Preferences",
          icon: DollarSign,
          summary: `${data.financial.defaultCurrency} • Net ${data.financial.defaultInvoiceTermsDays} • Dual Approval ${data.financial.dualPayoutApprovalRequired ? "On" : "Off"}`,
          description:
            "Base currency, fiscal calendar, payout approval thresholds, and webhooks.",
        },
        {
          href: "/settings/audit-logs",
          title: "Audit Logs",
          icon: Activity,
          summary: "Read-only governance trail",
          description:
            "Inspect simulated user, role, permission, and settings audit events.",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage tenant configuration, simulated security policies, financial
          defaults, and audit logs.
        </p>
      </div>

      <SettingsNav />

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Settings Workspace:</strong> All configuration
          updates are stored in session memory only and do not modify real
          authentication, 2FA, or billing backends.
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <Link key={section.href} href={section.href} className="group">
                <Card className="h-full transition-colors group-hover:border-blue-300">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant="default">Configure</Badge>
                    </div>
                    <CardTitle className="pt-2 text-base group-hover:text-blue-700">
                      {section.title}
                    </CardTitle>
                    <CardDescription>{section.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="rounded-md bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                      {section.summary}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
