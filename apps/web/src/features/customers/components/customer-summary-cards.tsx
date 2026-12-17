import { UserCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";
import type { CustomerSummaryMetrics } from "../types/customer.types";

interface CustomerSummaryCardsProps {
  summary?: CustomerSummaryMetrics;
  isLoading: boolean;
}

export function CustomerSummaryCards({
  summary,
  isLoading,
}: CustomerSummaryCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-9 w-9 rounded-lg" />
              </div>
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
      label: "Total Customers",
      value: summary.totalCustomers,
      subtitle: "All tenant accounts in directory",
      icon: Users,
      iconBg: "bg-blue-50 text-blue-600 ring-blue-600/10",
    },
    {
      id: "active",
      label: "Active Customers",
      value: summary.activeCustomers,
      subtitle: "Live billing & active contracts",
      icon: UserCheck,
      iconBg: "bg-emerald-50 text-emerald-600 ring-emerald-600/10",
    },
    {
      id: "inactive",
      label: "Inactive Customers",
      value: summary.inactiveCustomers,
      subtitle: "Paused or awaiting renewal",
      icon: UserMinus,
      iconBg: "bg-slate-100 text-slate-600 ring-slate-600/10",
    },
    {
      id: "new",
      label: "New Customers This Month",
      value: summary.newThisMonth,
      subtitle: "Onboarded in current calendar month",
      icon: UserPlus,
      iconBg: "bg-blue-50 text-blue-600 ring-blue-600/10",
    },
  ] as const;

  return (
    <section aria-label="Customer summary metrics">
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
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ${card.iconBg}`}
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
