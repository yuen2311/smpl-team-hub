import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const poStatuses = [
  "Draft", "Pending approval", "Declined", "Approved", "Issued", "Partially received", "Closed",
] as const;

/** Suggested order quantity for a low-stock SKU: reorder level × 2 minus stock on hand (never below 0). */
export function suggestedOrderQty(reorderLevel: number, onHand: number): number {
  return Math.max(0, reorderLevel * 2 - onHand);
}

/** Expected delivery = order date + supplier lead time (days). Dates are YYYY-MM-DD. */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function lineTotal(qty: number, price: number): number {
  return Math.round(qty * price * 100) / 100;
}

export function poTotal(lines: { quantity: number; unit_price: number }[]): number {
  return Math.round(lines.reduce((s, l) => s + l.quantity * l.unit_price, 0) * 100) / 100;
}

export const canPurchase = (role: string | null | undefined) => role === "admin" || role === "purchasing";

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}
export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

export const suppliersQuery = queryOptions({
  queryKey: ["suppliers"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("suppliers")
      .select("id, name, country, main_fabric, lead_time_days, moq, payment_terms, is_active")
      .order("name");
    if (error) throw error;
    return data;
  },
});
export type Supplier = Awaited<ReturnType<NonNullable<typeof suppliersQuery.queryFn>>>[number];

export const requisitionsQuery = queryOptions({
  queryKey: ["requisitions"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("purchase_requisitions")
      .select("id, pr_number, product_id, quantity, requested_by_name, status, created_at, purchase_order_id, products(sku, name), purchase_orders(po_number)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});
export type Requisition = Awaited<ReturnType<NonNullable<typeof requisitionsQuery.queryFn>>>[number];

export const purchaseOrdersQuery = queryOptions({
  queryKey: ["purchase-orders"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("purchase_orders")
      .select("id, po_number, order_date, expected_delivery, status, raised_by_name, suppliers(name), purchase_order_lines(quantity, unit_price)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const poDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["purchase-orders", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_orders")
        .select(`id, po_number, supplier_id, order_date, expected_delivery, status, decline_reason, raised_by_name, created_at,
          suppliers(name, country, payment_terms, lead_time_days),
          purchase_order_lines(id, product_id, quantity, unit_price, received_quantity, products(sku, name)),
          purchase_order_history(id, action, note, actor_name, created_at)`)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
export type PoDetail = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof poDetailQuery>["queryFn"]>>>>;

export function dbErrorMessage(e: unknown, fallback = "Couldn't save. Please try again.") {
  const m = (e as { message?: string })?.message ?? "";
  const known = [
    "Choose an Active supplier", "Only Live SKUs", "Add at least one line", "Quantities must be positive",
    "Unit prices cannot be negative", "Expected delivery", "reason is required", "Requisition is not Open",
    "can be edited", "can be submitted", "not pending approval", "can be issued", "Only Admin",
  ];
  return known.some((k) => m.includes(k)) ? m : fallback;
}
