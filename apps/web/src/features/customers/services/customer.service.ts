import {
  CUSTOMER_STATUS_LABELS,
  MOCK_CUSTOMERS,
  MOCK_CUSTOMER_ACTIVITIES,
  MOCK_CUSTOMER_DOCUMENTS,
  MOCK_CUSTOMER_NOTES,
} from "../data/customers.mock";
import type { CustomerFormValues } from "../schemas/customer.schema";
import type {
  Customer,
  CustomerActivity,
  CustomerDetailResult,
  CustomerDocument,
  CustomerListParams,
  CustomerListResult,
  CustomerNote,
  CustomerSummaryMetrics,
} from "../types/customer.types";

/**
 * Service contract for Customer Management.
 * Designed so the mock implementation can be swapped for Express REST API calls
 * (`/api/v1/customers`) in a future phase without changing UI components.
 */
export interface CustomerService {
  listCustomers(params?: CustomerListParams): Promise<CustomerListResult>;
  getCustomerById(id: string): Promise<CustomerDetailResult>;
  createCustomer(values: CustomerFormValues): Promise<Customer>;
  updateCustomer(id: string, values: CustomerFormValues): Promise<Customer>;
  archiveCustomer(id: string): Promise<Customer>;
  addCustomerNote(
    id: string,
    content: string,
    author?: string
  ): Promise<CustomerNote>;
}

/**
 * In-memory mock store for Phase 2A.
 * Changes persist only for the current browser session and are NOT persisted on a server.
 */
export class MockCustomerService implements CustomerService {
  private customers: Customer[];
  private activities: CustomerActivity[];
  private notes: CustomerNote[];
  private documents: CustomerDocument[];

  constructor(seed?: {
    customers?: Customer[];
    activities?: CustomerActivity[];
    notes?: CustomerNote[];
    documents?: CustomerDocument[];
  }) {
    this.customers = structuredClone(seed?.customers ?? MOCK_CUSTOMERS);
    this.activities = structuredClone(
      seed?.activities ?? MOCK_CUSTOMER_ACTIVITIES
    );
    this.notes = structuredClone(seed?.notes ?? MOCK_CUSTOMER_NOTES);
    this.documents = structuredClone(
      seed?.documents ?? MOCK_CUSTOMER_DOCUMENTS
    );
  }

  public computeSummary(referenceDate = new Date()): CustomerSummaryMetrics {
    const currentYear = referenceDate.getUTCFullYear();
    const currentMonth = referenceDate.getUTCMonth();

    let activeCustomers = 0;
    let inactiveCustomers = 0;
    let newThisMonth = 0;

    for (const customer of this.customers) {
      if (customer.status === "active") activeCustomers += 1;
      if (customer.status === "inactive") inactiveCustomers += 1;

      const created = new Date(customer.createdAt);
      if (
        created.getUTCFullYear() === currentYear &&
        created.getUTCMonth() === currentMonth
      ) {
        newThisMonth += 1;
      }
    }

    return {
      totalCustomers: this.customers.length,
      activeCustomers,
      inactiveCustomers,
      newThisMonth,
    };
  }

  async listCustomers(
    params: CustomerListParams = {}
  ): Promise<CustomerListResult> {
    const {
      search = "",
      status = "all",
      customerType = "all",
      sortBy = "createdAt",
      sortDirection = "desc",
      page = 1,
      pageSize = 10,
    } = params;

    const normalizedSearch = search.trim().toLowerCase();

    const filtered = this.customers.filter((customer) => {
      if (status !== "all" && customer.status !== status) {
        return false;
      }
      if (customerType !== "all" && customer.customerType !== customerType) {
        return false;
      }
      if (normalizedSearch) {
        const fullName =
          `${customer.firstName} ${customer.lastName}`.toLowerCase();
        const matchesSearch =
          fullName.includes(normalizedSearch) ||
          customer.email.toLowerCase().includes(normalizedSearch) ||
          customer.companyName.toLowerCase().includes(normalizedSearch) ||
          customer.id.toLowerCase().includes(normalizedSearch);

        if (!matchesSearch) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let comparison = 0;

      if (sortBy === "name") {
        const nameA = `${a.firstName} ${a.lastName}`.toLowerCase();
        const nameB = `${b.firstName} ${b.lastName}`.toLowerCase();
        comparison = nameA.localeCompare(nameB);
      } else if (sortBy === "createdAt") {
        comparison =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else {
        comparison = String(a[sortBy]).localeCompare(String(b[sortBy]));
      }

      return sortDirection === "asc" ? comparison : -comparison;
    });

    const safePageSize = Math.max(1, pageSize);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIndex = (safePage - 1) * safePageSize;

    return {
      items: sorted.slice(startIndex, startIndex + safePageSize),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
      summary: this.computeSummary(),
    };
  }

  async getCustomerById(id: string): Promise<CustomerDetailResult> {
    const customer = this.customers.find((item) => item.id === id);
    if (!customer) {
      throw new Error(`Customer "${id}" was not found.`);
    }

    const customerActivities = this.activities
      .filter((act) => act.customerId === id)
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

    // Ensure every customer has at least a baseline creation activity in mock mode
    const activities =
      customerActivities.length > 0
        ? customerActivities
        : [
            {
              id: `act-seed-${customer.id}`,
              customerId: customer.id,
              type: "created" as const,
              title: "Customer profile created",
              description: `Onboarded ${customer.companyName} under ${customer.assignedRep}.`,
              actor: customer.assignedRep,
              timestamp: customer.createdAt,
            },
          ];

    const noteRecords = this.notes
      .filter((note) => note.customerId === id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    const documents = this.documents.filter((doc) => doc.customerId === id);

    return {
      customer: structuredClone(customer),
      activities,
      noteRecords,
      documents,
    };
  }

  async createCustomer(values: CustomerFormValues): Promise<Customer> {
    const now = new Date().toISOString();
    const nextNumber = 1001 + this.customers.length;
    const id = `CUS-${nextNumber}`;

    const newCustomer: Customer = {
      id,
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone,
      companyName: values.companyName,
      customerType: values.customerType,
      status: values.status,
      address: {
        line1: values.addressLine1,
        line2: values.addressLine2 || undefined,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        country: values.country,
      },
      assignedRep: values.assignedRep,
      source: values.source,
      notes: values.notes ?? "",
      annualContractValue: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.customers.unshift(newCustomer);
    this.activities.unshift({
      id: `act-${Date.now()}`,
      customerId: id,
      type: "created",
      title: "Customer profile created",
      description: `Created ${newCustomer.companyName} (${CUSTOMER_STATUS_LABELS[newCustomer.status]}).`,
      actor: values.assignedRep,
      timestamp: now,
    });

    if (values.notes?.trim()) {
      this.notes.unshift({
        id: `note-${Date.now()}`,
        customerId: id,
        author: values.assignedRep,
        content: values.notes.trim(),
        createdAt: now,
      });
    }

    return structuredClone(newCustomer);
  }

  async updateCustomer(
    id: string,
    values: CustomerFormValues
  ): Promise<Customer> {
    const index = this.customers.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Customer "${id}" was not found.`);
    }

    const existing = this.customers[index];
    const now = new Date().toISOString();
    const statusChanged = existing.status !== values.status;

    const updated: Customer = {
      ...existing,
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone,
      companyName: values.companyName,
      customerType: values.customerType,
      status: values.status,
      address: {
        line1: values.addressLine1,
        line2: values.addressLine2 || undefined,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        country: values.country,
      },
      assignedRep: values.assignedRep,
      source: values.source,
      notes: values.notes ?? "",
      updatedAt: now,
    };

    this.customers[index] = updated;

    this.activities.unshift({
      id: `act-upd-${Date.now()}`,
      customerId: id,
      type: "updated",
      title: "Customer information updated",
      description: "Updated contact, address, or account details.",
      actor: "Elena Vance",
      timestamp: now,
    });

    if (statusChanged) {
      this.activities.unshift({
        id: `act-sts-${Date.now() + 1}`,
        customerId: id,
        type: "status_changed",
        title: `Status changed to ${CUSTOMER_STATUS_LABELS[values.status]}`,
        description: `Transitioned from ${CUSTOMER_STATUS_LABELS[existing.status]} to ${CUSTOMER_STATUS_LABELS[values.status]}.`,
        actor: "Elena Vance",
        timestamp: now,
      });
    }

    return structuredClone(updated);
  }

  async archiveCustomer(id: string): Promise<Customer> {
    const index = this.customers.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Customer "${id}" was not found.`);
    }

    const existing = this.customers[index];
    const now = new Date().toISOString();

    const archived: Customer = {
      ...existing,
      status: "archived",
      updatedAt: now,
    };

    this.customers[index] = archived;
    this.activities.unshift({
      id: `act-arch-${Date.now()}`,
      customerId: id,
      type: "status_changed",
      title: "Customer archived",
      description: `Moved from ${CUSTOMER_STATUS_LABELS[existing.status]} to Archived. Record retained for audit history.`,
      actor: "Elena Vance",
      timestamp: now,
    });

    return structuredClone(archived);
  }

  async addCustomerNote(
    id: string,
    content: string,
    author = "Elena Vance"
  ): Promise<CustomerNote> {
    const existing = this.customers.find((item) => item.id === id);
    if (!existing) {
      throw new Error(`Customer "${id}" was not found.`);
    }

    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error("Note content cannot be empty.");
    }

    const now = new Date().toISOString();
    const note: CustomerNote = {
      id: `note-${Date.now()}`,
      customerId: id,
      author,
      content: trimmed,
      createdAt: now,
    };

    this.notes.unshift(note);
    this.activities.unshift({
      id: `act-note-${Date.now()}`,
      customerId: id,
      type: "note_added",
      title: "Note added",
      description: trimmed,
      actor: author,
      timestamp: now,
    });

    return structuredClone(note);
  }
}

export const customerService: CustomerService = new MockCustomerService();
