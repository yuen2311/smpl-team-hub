import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentUserQuery } from "@/lib/current-user";
import { colours, money, productsQuery, productTypes, sizesFor, type Product } from "@/lib/products";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/products")({
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search["q"] === "string" && search["q"] ? { q: search["q"] } : {},
  head: () => ({
    meta: [
      { title: "Products — SMPL ERP" },
      { name: "description", content: "Products in SMPL ERP." },
      { property: "og:title", content: "Products — SMPL ERP" },
      { property: "og:description", content: "Products in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  errorComponent: () => <p className="text-sm text-destructive">Couldn't load products. Please refresh.</p>,
  notFoundComponent: () => <p>Not found.</p>,
  component: ProductsPage,
});

function ProductsPage() {
  const { data: me } = useSuspenseQuery(currentUserQuery);
  const { data: products } = useSuspenseQuery(productsQuery);
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const isAdmin = me?.role === "admin";
  const [editing, setEditing] = useState<Product | "new" | null>(null);

  const term = q.trim().toLowerCase();
  const rows = term
    ? products.filter((p) =>
        [p.sku, p.name, p.product_type, p.size, p.colour, p.is_live ? "live" : "non-live"]
          .some((v) => v.toLowerCase().includes(term)),
      )
    : products;

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex">
        <h1 className="truncate text-2xl font-semibold tracking-tight">Products</h1>
        {isAdmin && (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add product
          </Button>
        )}
      </div>

      <div className="relative mt-8 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search products"
          placeholder="Search SKU, name, type, size, colour…"
          className="pl-9"
          value={q}
          onChange={(e) => navigate({ to: ".", search: e.target.value ? { q: e.target.value } : {}, replace: true })}
        />
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">SKU</TableHead>
              <TableHead className="px-5">Name</TableHead>
              <TableHead className="px-5">Type</TableHead>
              <TableHead className="px-5">Size</TableHead>
              <TableHead className="px-5">Colour</TableHead>
              <TableHead className="px-5 text-right">Sales price</TableHead>
              <TableHead className="px-5 text-right">Supplier cost</TableHead>
              <TableHead className="px-5">Status</TableHead>
              {isAdmin && <TableHead className="px-5"><span className="sr-only">Edit</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="px-5 py-4 font-mono text-xs font-medium">{p.sku}</TableCell>
                <TableCell className="px-5 py-4 font-medium">{p.name}</TableCell>
                <TableCell className="px-5 py-4">{p.product_type}</TableCell>
                <TableCell className="px-5 py-4">{p.size}</TableCell>
                <TableCell className="px-5 py-4">{p.colour}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{money(p.sales_price)}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums text-muted-foreground">{money(p.supplier_cost)}</TableCell>
                <TableCell className="px-5 py-4">
                  <span className={p.is_live
                    ? "rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                    : "rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"}>
                    {p.is_live ? "Live" : "Non-live"}
                  </span>
                </TableCell>
                {isAdmin && (
                  <TableCell className="px-5 py-4 text-right">
                    <Button variant="ghost" size="sm" aria-label={`Edit ${p.sku}`} onClick={() => setEditing(p)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={isAdmin ? 9 : 8} className="px-5 py-12 text-center text-muted-foreground">
                  No products match "{q}".
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {isAdmin && editing && (
        <ProductDialog product={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    sku: product?.sku ?? "",
    name: product?.name ?? "",
    product_type: product?.product_type ?? "T-Shirt",
    size: product?.size ?? "M",
    colour: product?.colour ?? "White",
    sales_price: product ? String(product.sales_price) : "",
    supplier_cost: product ? String(product.supplier_cost) : "",
    is_live: product?.is_live ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        product_type: form.product_type,
        size: form.size,
        colour: form.colour,
        sales_price: Number(form.sales_price),
        supplier_cost: Number(form.supplier_cost),
        is_live: form.is_live,
      };
      const { error } = product
        ? await supabase.from("products").update(payload).eq("id", product.id)
        : await supabase.from("products").insert(payload);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productsQuery.queryKey });
      onClose();
    },
    onError: (e: { code?: string }) =>
      setError(e.code === "23505" ? "That SKU already exists." : "Couldn't save. Check the fields and try again."),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const price = Number(form.sales_price), cost = Number(form.supplier_cost);
    if (!form.sku.trim() || !form.name.trim()) return setError("SKU and name are required.");
    if (form.sales_price === "" || form.supplier_cost === "" || !(price >= 0) || !(cost >= 0))
      return setError("Enter valid prices.");
    save.mutate();
  }

  const sizes = sizesFor(form.product_type);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product ? `Edit ${product.sku}` : "Add product"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="SKU" id="sku">
              <Input id="sku" value={form.sku} placeholder="TEE-WHT-M" onChange={(e) => set("sku", e.target.value)} />
            </Field>
            <Field label="Name" id="name">
              <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Type" id="type">
              <Select
                value={form.product_type}
                onValueChange={(v) => setForm((f) => ({
                  ...f, product_type: v, size: sizesFor(v).includes(f.size) ? f.size : (sizesFor(v)[0] ?? ""),
                }))}
              >
                <SelectTrigger id="type"><SelectValue /></SelectTrigger>
                <SelectContent>{productTypes.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Size" id="size">
              <Select value={form.size} onValueChange={(v) => set("size", v)}>
                <SelectTrigger id="size"><SelectValue /></SelectTrigger>
                <SelectContent>{sizes.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Colour" id="colour">
              <Select value={form.colour} onValueChange={(v) => set("colour", v)}>
                <SelectTrigger id="colour"><SelectValue /></SelectTrigger>
                <SelectContent>{colours.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Status" id="status">
              <Select value={form.is_live ? "live" : "non-live"} onValueChange={(v) => set("is_live", v === "live")}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="live">Live</SelectItem>
                  <SelectItem value="non-live">Non-live</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Sales price ($)" id="price">
              <Input id="price" type="number" step="0.01" min="0" value={form.sales_price} onChange={(e) => set("sales_price", e.target.value)} />
            </Field>
            <Field label="Supplier cost ($)" id="cost">
              <Input id="cost" type="number" step="0.01" min="0" value={form.supplier_cost} onChange={(e) => set("supplier_cost", e.target.value)} />
            </Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
