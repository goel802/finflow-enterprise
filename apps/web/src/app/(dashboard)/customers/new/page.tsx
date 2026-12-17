import type { Metadata } from "next";
import { CreateCustomerView } from "@/features/customers/components/create-customer-view";

export const metadata: Metadata = {
  title: "Add Customer",
  description: "Create a new customer profile in FinFlow Enterprise.",
};

export default function NewCustomerPage() {
  return <CreateCustomerView />;
}
