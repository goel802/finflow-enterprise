"use client";

import { useState } from "react";
import { CreditCard, Lock, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  usePaymentMethods,
  useTogglePaymentMethod,
} from "../hooks/use-payments";
import { PaymentSubnav } from "./payment-subnav";

export function PaymentMethodsView() {
  const { data: methods = [], isLoading } = usePaymentMethods();
  const toggleMutation = useTogglePaymentMethod();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "enabled" | "disabled">("all");

  const filtered = methods.filter((m) => {
    if (filter === "enabled" && !m.enabled) return false;
    if (filter === "disabled" && m.enabled) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      m.displayName.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Payment Methods
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure supported collection channels in mock mode. No card numbers, CVVs, or UPI PINs are stored.
        </p>
      </div>

      <PaymentSubnav />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p>
          Security compliance: Payment method metadata is strictly reference-based. Sensitive credentials (PAN, CVV, UPI PINs, bank secrets) are never persisted or exposed.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
          />
          <Input
            type="search"
            aria-label="Search payment methods"
            placeholder="Search payment methods..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(["all", "enabled", "disabled"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setFilter(opt)}
              className={`rounded-md px-3 py-1 text-xs font-semibold capitalize cursor-pointer ${
                filter === opt
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((m) => (
            <Card key={m.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    <div>
                      <CardTitle>{m.displayName}</CardTitle>
                      <CardDescription>{m.description}</CardDescription>
                    </div>
                  </div>
                  <Badge variant={m.enabled ? "success" : "default"}>
                    {m.enabled ? "Enabled" : "Disabled"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <div className="space-y-1">
                  <p>Settlement: {m.settlementWindow}</p>
                  <p>Fee Model: {m.feeModelLabel}</p>
                  <p>Currencies: {m.supportedCurrencies.join(", ")}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={toggleMutation.isPending}
                  onClick={() => toggleMutation.mutate(m.id)}
                >
                  {m.enabled ? "Disable" : "Enable"}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
