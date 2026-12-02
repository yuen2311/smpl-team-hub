import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type StockStatus = "In stock" | "Low" | "Out of stock";

/** Out of stock at zero; Low when at or below the reorder level; otherwise In stock. */
export function stockStatus(onHand: number, reorderLevel: number): StockStatus {
  if (onHand <= 0) return "Out of stock";
  if (onHand <= reorderLevel) return "Low";
  return "In stock";
}

export const stockQuery = queryOptions({
  queryKey: ["product-stock"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("product_stock")
      .select("id, sku, name, size, colour, reorder_level, on_hand")
      .order("sku");
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id ?? "",
      sku: r.sku ?? "",
      name: r.name ?? "",
      size: r.size ?? "",
      colour: r.colour ?? "",
      reorder_level: r.reorder_level ?? 0,
      on_hand: r.on_hand ?? 0,
    }));
  },
});

export type StockRow = Awaited<ReturnType<NonNullable<typeof stockQuery.queryFn>>>[number];

export const movementsQuery = queryOptions({
  queryKey: ["stock-movements"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("stock_movements")
      .select("id, created_at, movement_type, quantity, note, created_by_name, products(sku)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((m) => ({ ...m, sku: m.products?.sku ?? "" }));
  },
});
