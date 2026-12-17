import { FLAT_NAV_ITEMS } from "@/lib/navigation";
import type {
  DashboardPeriod,
  DashboardSummary,
  DateRangePreset,
  GlobalSearchResult,
  MonthlyRevenuePoint,
  NotificationItem,
  PayoutOverviewPoint,
  RecentTransaction,
  TopPartner,
} from "@/types/dashboard";

const BASE_REVENUE_TREND: MonthlyRevenuePoint[] = [
  { month: "Jan", revenue: 312000, commissions: 37440, target: 300000 },
  { month: "Feb", revenue: 348500, commissions: 41820, target: 320000 },
  { month: "Mar", revenue: 389000, commissions: 46680, target: 350000 },
  { month: "Apr", revenue: 415200, commissions: 49824, target: 380000 },
  { month: "May", revenue: 446800, commissions: 53616, target: 410000 },
  { month: "Jun", revenue: 492000, commissions: 59040, target: 440000 },
  { month: "Jul", revenue: 518400, commissions: 62208, target: 470000 },
  { month: "Aug", revenue: 549000, commissions: 65880, target: 500000 },
  { month: "Sep", revenue: 584300, commissions: 70116, target: 530000 },
  { month: "Oct", revenue: 628900, commissions: 75468, target: 575000 },
  { month: "Nov", revenue: 671500, commissions: 80580, target: 610000 },
  { month: "Dec", revenue: 724800, commissions: 86976, target: 650000 },
];

const BASE_PAYOUT_OVERVIEW: PayoutOverviewPoint[] = [
  { period: "Jul", paid: 58200, pending: 11400, scheduled: 8600 },
  { period: "Aug", paid: 61900, pending: 12800, scheduled: 9200 },
  { period: "Sep", paid: 66400, pending: 14100, scheduled: 10500 },
  { period: "Oct", paid: 71800, pending: 15900, scheduled: 11400 },
  { period: "Nov", paid: 76300, pending: 18400, scheduled: 12800 },
  { period: "Dec", paid: 81400, pending: 21500, scheduled: 14900 },
];

const RECENT_TRANSACTIONS: RecentTransaction[] = [
  {
    id: "tx-1001",
    reference: "INV-2026-8841",
    customerName: "Northstar Logistics Inc.",
    customerEmail: "ap@northstarlogistics.com",
    partnerName: "Vanguard Advisory Group",
    amount: 48500,
    type: "Enterprise License",
    status: "completed",
    date: "2026-12-16",
  },
  {
    id: "tx-1002",
    reference: "INV-2026-8839",
    customerName: "Meridian Health Systems",
    customerEmail: "finance@meridianhealth.org",
    partnerName: "Apex Channel Partners",
    amount: 32400,
    type: "Renewal",
    status: "completed",
    date: "2026-12-15",
  },
  {
    id: "tx-1003",
    reference: "INV-2026-8834",
    customerName: "Kestrel Cloud Solutions",
    customerEmail: "billing@kestrelcloud.io",
    partnerName: "Summit FinTech Collective",
    amount: 19750,
    type: "Subscription",
    status: "processing",
    date: "2026-12-15",
  },
  {
    id: "tx-1004",
    reference: "INV-2026-8828",
    customerName: "Alder & Finch Capital",
    customerEmail: "treasury@alderfinch.com",
    partnerName: "Direct Enterprise",
    amount: 64000,
    type: "Enterprise License",
    status: "pending",
    date: "2026-12-14",
  },
  {
    id: "tx-1005",
    reference: "INV-2026-8821",
    customerName: "Bluewave Retail Group",
    customerEmail: "accounts@bluewaveretail.com",
    partnerName: "Horizon Growth Network",
    amount: 12850,
    type: "Usage Overage",
    status: "failed",
    date: "2026-12-13",
  },
];

const TOP_PARTNERS: TopPartner[] = [
  {
    id: "pt-01",
    name: "Vanguard Advisory Group",
    tier: "Strategic",
    region: "North America",
    activeCustomers: 64,
    revenueGenerated: 1420500,
    commissionEarned: 170460,
    growthPercent: 24.6,
  },
  {
    id: "pt-02",
    name: "Apex Channel Partners",
    tier: "Strategic",
    region: "EMEA",
    activeCustomers: 51,
    revenueGenerated: 1185000,
    commissionEarned: 142200,
    growthPercent: 18.2,
  },
  {
    id: "pt-03",
    name: "Summit FinTech Collective",
    tier: "Enterprise",
    region: "North America",
    activeCustomers: 39,
    revenueGenerated: 842000,
    commissionEarned: 92620,
    growthPercent: 15.4,
  },
  {
    id: "pt-04",
    name: "Horizon Growth Network",
    tier: "Enterprise",
    region: "APAC",
    activeCustomers: 28,
    revenueGenerated: 615400,
    commissionEarned: 67694,
    growthPercent: 11.8,
  },
  {
    id: "pt-05",
    name: "Catalyst B2B Solutions",
    tier: "Growth",
    region: "LATAM",
    activeCustomers: 19,
    revenueGenerated: 394800,
    commissionEarned: 39480,
    growthPercent: 9.3,
  },
];

const NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    title: "December Payout Batch Ready",
    description: "$142,800 across 28 partner accounts is queued for approval.",
    timestamp: "12 minutes ago",
    category: "payout",
    unread: true,
  },
  {
    id: "notif-2",
    title: "New Enterprise Tenant Onboarded",
    description: "Northstar Logistics Inc. activated 250 seats via Vanguard Advisory.",
    timestamp: "2 hours ago",
    category: "customer",
    unread: true,
  },
  {
    id: "notif-3",
    title: "ACH Settlement Exception",
    description: "INV-2026-8821 ($12,850) requires bank account re-verification.",
    timestamp: "5 hours ago",
    category: "security",
    unread: true,
  },
  {
    id: "notif-4",
    title: "Q4 Commission Rules Synced",
    description: "Tiered partner multipliers updated for 2026 Q4 close.",
    timestamp: "Yesterday",
    category: "system",
    unread: false,
  },
];

const PERIOD_MULTIPLIER: Record<DashboardPeriod, number> = {
  "7d": 0.24,
  "30d": 1,
  "90d": 2.75,
  "12m": 8.4,
};

const DATE_RANGE_FACTOR: Record<DateRangePreset, number> = {
  current_month: 1,
  last_quarter: 1.08,
  ytd: 1.15,
  last_12_months: 1.22,
};

function getTrendSlice(period: DashboardPeriod): MonthlyRevenuePoint[] {
  if (period === "7d") return BASE_REVENUE_TREND.slice(-4);
  if (period === "30d") return BASE_REVENUE_TREND.slice(-6);
  if (period === "90d") return BASE_REVENUE_TREND.slice(-9);
  return BASE_REVENUE_TREND;
}

/**
 * Fetches executive dashboard metrics.
 * Currently backed by deterministic enterprise mock data; swap to `apiClient.get`
 * once `/api/v1/dashboard/summary` is exposed by the Express backend.
 */
export async function fetchDashboardSummary(params: {
  period: DashboardPeriod;
  dateRange: DateRangePreset;
}): Promise<DashboardSummary> {
  const { period, dateRange } = params;
  const scale = PERIOD_MULTIPLIER[period] * DATE_RANGE_FACTOR[dateRange];

  // Brief async yield so loading skeletons and TanStack Query transitions behave realistically
  await new Promise((resolve) => setTimeout(resolve, 180));

  const totalRevenue = Math.round(724800 * scale);
  const totalCustomers = Math.round(1482 + scale * 42);
  const activePartners = Math.round(184 + scale * 6);
  const pendingPayouts = Math.round(142800 * (0.65 + scale * 0.12));

  return {
    period,
    dateRange,
    lastUpdated: new Date().toISOString(),
    kpis: [
      {
        id: "revenue",
        label: "Total Revenue",
        value: totalRevenue,
        format: "currency",
        deltaPercent: 14.8,
        trend: "up",
        comparisonLabel: "vs previous period",
        subtitle: "Recognized ARR & usage billing",
      },
      {
        id: "customers",
        label: "Total Customers",
        value: totalCustomers,
        format: "number",
        deltaPercent: 8.4,
        trend: "up",
        comparisonLabel: "vs previous period",
        subtitle: "Active multi-tenant accounts",
      },
      {
        id: "partners",
        label: "Active Partners",
        value: activePartners,
        format: "number",
        deltaPercent: 6.2,
        trend: "up",
        comparisonLabel: "vs previous period",
        subtitle: "Verified revenue-generating partners",
      },
      {
        id: "payouts",
        label: "Pending Payouts",
        value: pendingPayouts,
        format: "currency",
        deltaPercent: -3.1,
        trend: "down",
        comparisonLabel: "vs previous cycle",
        subtitle: "Awaiting treasury batch approval",
      },
    ],
    revenueTrend: getTrendSlice(period).map((point) => ({
      ...point,
      revenue: Math.round(point.revenue * DATE_RANGE_FACTOR[dateRange]),
      commissions: Math.round(point.commissions * DATE_RANGE_FACTOR[dateRange]),
      target: Math.round(point.target * DATE_RANGE_FACTOR[dateRange]),
    })),
    payoutOverview: BASE_PAYOUT_OVERVIEW.map((point) => ({
      ...point,
      paid: Math.round(point.paid * DATE_RANGE_FACTOR[dateRange]),
      pending: Math.round(point.pending * DATE_RANGE_FACTOR[dateRange]),
      scheduled: Math.round(point.scheduled * DATE_RANGE_FACTOR[dateRange]),
    })),
    recentTransactions: RECENT_TRANSACTIONS,
    topPartners: TOP_PARTNERS,
  };
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  return NOTIFICATIONS;
}

export async function searchWorkspace(
  rawQuery: string
): Promise<GlobalSearchResult[]> {
  const query = rawQuery.trim().toLowerCase();

  const moduleResults: GlobalSearchResult[] = FLAT_NAV_ITEMS.map((item) => ({
    id: `nav-${item.id}`,
    title: item.label,
    subtitle: item.description ?? "Workspace module",
    category: "Module",
    href: item.href,
    status: item.status,
  }));

  const entityResults: GlobalSearchResult[] = [
    ...TOP_PARTNERS.map((partner) => ({
      id: `search-${partner.id}`,
      title: partner.name,
      subtitle: `${partner.tier} Partner · ${partner.region}`,
      category: "Partner" as const,
      href: "/partners",
      status: "planned" as const,
    })),
    ...RECENT_TRANSACTIONS.map((tx) => ({
      id: `search-${tx.id}`,
      title: `${tx.reference} · ${tx.customerName}`,
      subtitle: `${tx.type} · ${tx.partnerName}`,
      category: "Invoice" as const,
      href: "/invoices",
      status: "planned" as const,
    })),
  ];

  const all = [...moduleResults, ...entityResults];
  if (!query) {
    return all.slice(0, 6);
  }

  return all
    .filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        item.subtitle.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query)
    )
    .slice(0, 8);
}
