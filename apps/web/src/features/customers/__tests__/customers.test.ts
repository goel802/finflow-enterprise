import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { customerFormSchema } from "../schemas/customer.schema";
import { MockCustomerService } from "../services/customer.service";
import type { CustomerFormValues } from "../schemas/customer.schema";

const VALID_CUSTOMER_PAYLOAD: CustomerFormValues = {
  firstName: "Avery",
  lastName: "Stone",
  email: "avery.stone@enterprise.io",
  phone: "+1 (415) 555-0199",
  companyName: "Stonebridge Financial",
  customerType: "enterprise",
  addressLine1: "100 California St",
  addressLine2: "Suite 900",
  city: "San Francisco",
  state: "CA",
  postalCode: "94111",
  country: "United States",
  assignedRep: "Marcus Holloway",
  status: "active",
  source: "direct_sales",
  notes: "Onboarding in Q4.",
};

describe("Customer form validation (Zod)", () => {
  it("accepts a valid customer payload", () => {
    const result = customerFormSchema.safeParse(VALID_CUSTOMER_PAYLOAD);
    assert.equal(result.success, true);
  });

  it("rejects invalid email and short names", () => {
    const result = customerFormSchema.safeParse({
      ...VALID_CUSTOMER_PAYLOAD,
      firstName: "A",
      email: "not-an-email",
      companyName: "",
    });
    assert.equal(result.success, false);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      assert.ok(fields.firstName);
      assert.ok(fields.email);
      assert.ok(fields.companyName);
    }
  });
});

describe("MockCustomerService filtering, search, status, and CRUD", () => {
  it("seeds at least 20 realistic customers", async () => {
    const service = new MockCustomerService();
    const result = await service.listCustomers({ pageSize: 50 });
    assert.ok(result.total >= 20, `Expected >= 20 customers, got ${result.total}`);
  });

  it("filters by status and customerType", async () => {
    const service = new MockCustomerService();
    const activeEnterprise = await service.listCustomers({
      status: "active",
      customerType: "enterprise",
      pageSize: 50,
    });
    assert.ok(activeEnterprise.items.length > 0);
    for (const item of activeEnterprise.items) {
      assert.equal(item.status, "active");
      assert.equal(item.customerType, "enterprise");
    }
  });

  it("searches by customer name, email, and company", async () => {
    const service = new MockCustomerService();

    const byCompany = await service.listCustomers({ search: "Northstar" });
    assert.equal(byCompany.items[0]?.id, "CUS-1001");

    const byEmail = await service.listCustomers({ search: "apendleton@meridianhealth.org" });
    assert.equal(byEmail.items[0]?.id, "CUS-1002");

    const byName = await service.listCustomers({ search: "Nadia Kowalski" });
    assert.equal(byName.items[0]?.id, "CUS-1003");
  });

  it("creates, updates, and archives a customer while retaining the record", async () => {
    const service = new MockCustomerService();

    const created = await service.createCustomer(VALID_CUSTOMER_PAYLOAD);
    assert.equal(created.companyName, "Stonebridge Financial");
    assert.equal(created.status, "active");

    const updated = await service.updateCustomer(created.id, {
      ...VALID_CUSTOMER_PAYLOAD,
      status: "pending",
      companyName: "Stonebridge Global LLC",
    });
    assert.equal(updated.status, "pending");
    assert.equal(updated.companyName, "Stonebridge Global LLC");

    const archived = await service.archiveCustomer(created.id);
    assert.equal(archived.status, "archived");

    // Record must remain accessible after archiving
    const detail = await service.getCustomerById(created.id);
    assert.equal(detail.customer.status, "archived");
    assert.ok(detail.activities.some((a) => a.type === "status_changed"));
  });
});
