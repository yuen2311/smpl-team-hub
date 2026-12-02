import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const productTypes = ["T-Shirt", "Long Sleeve", "Hoodie", "Socks"] as const;
export const apparelSizes = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const sockSizes = ["Crew", "Ankle"] as const;
export const colours = ["White", "Black", "Gray", "Navy"] as const;

export function sizesFor(type: string): readonly string[] {
  return type === "Socks" ? sockSizes : apparelSizes;
}

export const productsQuery = queryOptions({
  queryKey: ["products"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("products")
      .select("id, sku, name, product_type, size, colour, sales_price, supplier_cost, is_live")
      .order("product_type")
      .order("sku");
    if (error) throw error;
    return data;
  },
});

export type Product = Awaited<ReturnType<NonNullable<typeof productsQuery.queryFn>>>[number];

export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
