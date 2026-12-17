import { Ban, Clock, Handshake, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";
import type { PartnerSummaryMetrics } from "../types/partner.types";

interface PartnerSummaryCardsProps {
  summary?: PartnerSummaryMetrics;
  isLoading: boolean;
}

export function PartnerSummaryCards({
  summary,
  isLoading,
}: PartnerSummaryCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardContent className="p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-8 w-20" />
              <Skeleton className="mt-2 h-3.5 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const cards = [
    {
      id: "total",
      label: "Total Partners",
      value: summary.totalPartners,
      subtitle: "Registered channel & referral partners",
      icon: Handshake,
      iconStyle: "bg-blue-50 text-blue-600 ring-blue-600/10",
    },
    {
      id: "active",
      label: "Active Partners",
      value: summary.activePartners,
      subtitle: "Verified & generating referrals",
      icon: ShieldCheck,
      iconStyle: "bg-emerald-50 text-emerald-600 ring-emerald-600/10",
    },
    {
      id: "pending",
      label: "Pending Verification",
      value: summary.pendingVerification,
      subtitle: "Awaiting KYB compliance review",
      icon: Clock,
      iconStyle: "bg-amber-50 text-amber-600 ring-amber-600/20",
    },
    {
      id: "suspended",
      label: "Suspended Partners",
      value: summary.suspendedPartners,
      subtitle: "Temporarily paused or restricted",
      icon: Ban,
      iconStyle: "bg-red-50 text-red-600 ring-red-600/15",
    },
  ] as const;

  return (
    <section aria-label="Partner summary KPIs">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {card.label}
                    </p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formatNumber(card.value)}
                    </p>
                  </div>
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ${card.iconStyle}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-400">{card.subtitle}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
