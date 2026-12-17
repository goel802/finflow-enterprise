export type DashboardPeriod = "7d" | "30d" | "90d" | "12m";

export type DateRangePreset =
  | "current_month"
  | "last_quarter"
  | "ytd"
  | "last_12_months";

export type TrendDirection = "up" | "down" | "neutral";

export type TransactionStatus = "completed" | "pending" | "failed" | "processing";

export type PartnerTier = "Strategic" | "Enterprise" | "Growth";

export interface KpiMetric {
  id: "revenue" | "customers" | "partners" | "payouts";
  label: string;
  value: number;
  format: "currency" | "number";
  deltaPercent: number;
  trend: TrendDirection;
  comparisonLabel: string;
  subtitle: string;
}

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  commissions: number;
  target: number;
}

export interface PayoutOverviewPoint {
  period: string;
  paid: number;
  pending: number;
  scheduled: number;
}

export interface RecentTransaction {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  partnerName: string;
  amount: number;
  type: "Subscription" | "Enterprise License" | "Renewal" | "Usage Overage";
  status: TransactionStatus;
  date: string;
}

export interface TopPartner {
  id: string;
  name: string;
  tier: PartnerTier;
  region: string;
  activeCustomers: number;
  revenueGenerated: number;
  commissionEarned: number;
  growthPercent: number;
}

export interface DashboardSummary {
  period: DashboardPeriod;
  dateRange: DateRangePreset;
  lastUpdated: string;
  kpis: KpiMetric[];
  revenueTrend: MonthlyRevenuePoint[];
  payoutOverview: PayoutOverviewPoint[];
  recentTransactions: RecentTransaction[];
  topPartners: TopPartner[];
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  category: "payout" | "customer" | "system" | "security";
  unread: boolean;
}

export interface GlobalSearchResult {
  id: string;
  title: string;
  subtitle: string;
  category: "Module" | "Customer" | "Partner" | "Invoice" | "Payout";
  href: string;
  status: "active" | "planned";
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  organization: string;
  initials: string;
}
