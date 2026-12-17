import Link from "next/link";
import { ArrowRight, ArrowUpRight, Handshake } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency, formatDelta } from "@/lib/utils";
import type { PartnerTier, TopPartner } from "@/types/dashboard";

const TIER_VARIANT: Record<PartnerTier, "primary" | "navy" | "default"> = {
  Strategic: "primary",
  Enterprise: "navy",
  Growth: "default",
};

interface TopPartnersTableProps {
  partners?: TopPartner[];
  isLoading: boolean;
}

export function TopPartnersTable({
  partners,
  isLoading,
}: TopPartnersTableProps) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Top Performing Partners</CardTitle>
          <CardDescription>
            Ranked by attributed ARR and commission yield
          </CardDescription>
        </div>
        <Link
          href="/partners"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </CardHeader>

      <CardContent className="px-0 pb-2">
        {isLoading ? (
          <div className="space-y-3 px-6 pb-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-md" />
            ))}
          </div>
        ) : !partners || partners.length === 0 ? (
          <div className="px-6 pb-4">
            <EmptyState
              icon={Handshake}
              title="No partner performance data"
              description="Partner revenue attribution and commissions will appear here."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Partner</TableHead>
                <TableHead className="hidden sm:table-cell">Tier</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="hidden text-right md:table-cell">
                  Commission
                </TableHead>
                <TableHead className="text-right">Growth</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {partners.map((partner) => (
                <TableRow key={partner.id}>
                  <TableCell>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {partner.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {partner.region} &middot; {partner.activeCustomers} accounts
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant={TIER_VARIANT[partner.tier]}>
                      {partner.tier}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(partner.revenueGenerated, { compact: true })}
                  </TableCell>
                  <TableCell className="hidden text-right text-slate-600 tabular-nums md:table-cell">
                    {formatCurrency(partner.commissionEarned, { compact: true })}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-600 tabular-nums">
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDelta(partner.growthPercent)}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
