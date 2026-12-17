export type CustomerType = "enterprise" | "mid_market" | "smb" | "partner_referred";

export type CustomerStatus = "active" | "inactive" | "pending" | "archived";

export type CustomerSource =
  | "direct_sales"
  | "partner_referral"
  | "inbound_web"
  | "enterprise_rfp"
  | "event";

export type CustomerActivityType =
  | "created"
  | "updated"
  | "note_added"
  | "status_changed";

export interface CustomerAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface CustomerActivity {
  id: string;
  customerId: string;
  type: CustomerActivityType;
  title: string;
  description: string;
  actor: string;
  timestamp: string;
}

export interface CustomerNote {
  id: string;
  customerId: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface CustomerDocument {
  id: string;
  customerId: string;
  name: string;
  category: "Contract" | "MSA" | "Compliance" | "Tax";
  sizeLabel: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  customerType: CustomerType;
  status: CustomerStatus;
  address: CustomerAddress;
  assignedRep: string;
  source: CustomerSource;
  notes: string;
  annualContractValue: number;
  createdAt: string;
  updatedAt: string;
}

export type CustomerSortField =
  | "id"
  | "name"
  | "companyName"
  | "status"
  | "customerType"
  | "createdAt";

export type SortDirection = "asc" | "desc";

export interface CustomerListParams {
  search?: string;
  status?: CustomerStatus | "all";
  customerType?: CustomerType | "all";
  sortBy?: CustomerSortField;
  sortDirection?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface CustomerSummaryMetrics {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  newThisMonth: number;
}

export interface CustomerListResult {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: CustomerSummaryMetrics;
}

export interface CustomerDetailResult {
  customer: Customer;
  activities: CustomerActivity[];
  noteRecords: CustomerNote[];
  documents: CustomerDocument[];
}
