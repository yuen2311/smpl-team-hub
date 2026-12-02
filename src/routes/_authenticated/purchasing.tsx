import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentUserQuery } from "@/lib/current-user";
import { money, productsQuery } from "@/lib/products";
import { stockQuery } from "@/lib/inventory";
import {
  canPurchase, dbErrorMessage, formatDate, poTotal, purchaseOrdersQuery, requisitionsQuery,
  suggestedOrderQty, suppliersQuery, type Requisition, type Supplier,
} from "@/lib/purchasing";
import { PoEditorDialog, type PoEditorInitial } from "@/components/purchasing/PoEditorDialog";
import { StatusBadge } from "@/components/purchasing/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Tab = "suppliers" | "requisitions" | "orders";
type Search = { tab?: Tab; q?: string };

export const Route = createFileRoute("/_authenticated/purchasing")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    ...(s["tab"] === "requisitions" || s["tab"] === "orders" ? { tab: s["tab"] } : {}),
    ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Suppliers & Purchasing — SMPL ERP" },
      { name: "description", content: "Suppliers & Purchasing in SMPL ERP." },
      { property: "og:title", content: "Suppliers & Purchasing — SMPL ERP" },
      { property: "og:description", content: "Suppliers & Purchasing in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(suppliersQuery),
      context.queryClient.ensureQueryData(requisitionsQuery),
      context.queryClient.ensureQueryData(purchaseOrdersQuery),
      context.queryClient.ensureQueryData(productsQuery),
      context.queryClient.ensureQueryData(stockQuery),
    ]),
  errorComponent: () => <p className="text-sm text-destructive">Couldn't load purchasing data. Please refresh.</p>,
  notFoundComponent: () => <p>Not found.</p>,
  component: PurchasingPage,
});

function PurchasingPage() {
  const { data: me } = useSuspenseQuery(currentUserQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const goToPo = useNavigate();
  const allowed = canPurchase(me?.role);
  const [editor, setEditor] = useState<PoEditorInitial | null>(null);

  return (
    <div>
      <h1 className="truncate text-2xl font-semibold tracking-tight">Suppliers & Purchasing</h1>
      <Tabs
        className="mt-8"
        value={search.tab ?? "suppliers"}
        onValueChange={(v) =>
          navigate({ to: ".", replace: true, search: v === "suppliers" ? {} : { tab: v as Tab } })
        }
      >
        <TabsList>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="requisitions">Requisitions</TabsTrigger>
          <TabsTrigger value="orders">Purchase Orders</TabsTrigger>
        </TabsList>
        <TabsContent value="suppliers" className="mt-6">
          <SuppliersTab
            q={search.q ?? ""}
            allowed={allowed}
            setQ={(q) => navigate({ to: ".", replace: true, search: q ? { q } : {} })}
          />
        </TabsContent>
        <TabsContent value="requisitions" className="mt-6">
          <RequisitionsTab
            allowed={allowed}
            onCreatePo={(r) =>
              setEditor({
                title: `Create PO from ${r.pr_number}`,
                requisitionId: r.id,
                lines: [{ product_id: r.product_id, quantity: r.quantity }],
              })
            }
          />
        </TabsContent>
        <TabsContent value="orders" className="mt-6">
          <OrdersTab allowed={allowed} onNew={() => setEditor({ title: "New purchase order" })} />
        </TabsContent>
      </Tabs>

      {allowed && editor && (
        <PoEditorDialog
          initial={editor}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            goToPo({ to: "/purchase-orders/$poId", params: { poId: id } });
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Suppliers ---------------- */

function SuppliersTab({ q, allowed, setQ }: { q: string; allowed: boolean; setQ: (q: string) => void }) {
  const { data: suppliers } = useSuspenseQuery(suppliersQuery);
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const term = q.trim().toLowerCase();
  const rows = term
    ? suppliers.filter((s) =>
        [s.name, s.country, s.main_fabric, s.payment_terms, s.is_active ? "active" : "inactive"]
          .some((v) => v.toLowerCase().includes(term)))
    : suppliers;

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search suppliers" placeholder="Search name, country, fabric…" className="pl-9"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {allowed && (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add supplier
          </Button>
        )}
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">Name</TableHead>
              <TableHead className="px-5">Country</TableHead>
              <TableHead className="px-5">Main fabric</TableHead>
              <TableHead className="px-5 text-right">Lead time</TableHead>
              <TableHead className="px-5 text-right">MOQ</TableHead>
              <TableHead className="px-5">Payment terms</TableHead>
              <TableHead className="px-5">Status</TableHead>
              {allowed && <TableHead className="px-5"><span className="sr-only">Edit</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="px-5 py-4 font-medium">{s.name}</TableCell>
                <TableCell className="px-5 py-4">{s.country}</TableCell>
                <TableCell className="px-5 py-4">{s.main_fabric}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{s.lead_time_days} days</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{s.moq}</TableCell>
                <TableCell className="px-5 py-4">{s.payment_terms}</TableCell>
                <TableCell className="px-5 py-4"><StatusBadge status={s.is_active ? "Active" : "Inactive"} /></TableCell>
                {allowed && (
                  <TableCell className="px-5 py-4 text-right">
                    <Button variant="ghost" size="sm" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={8} className="px-5 py-12 text-center text-muted-foreground">No suppliers match.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {allowed && editing && (
        <SupplierDialog supplier={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function SupplierDialog({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: supplier?.name ?? "",
    country: supplier?.country ?? "",
    main_fabric: supplier?.main_fabric ?? "",
    lead_time_days: supplier ? String(supplier.lead_time_days) : "",
    moq: supplier ? String(supplier.moq) : "",
    payment_terms: supplier?.payment_terms ?? "Net 30",
    is_active: supplier?.is_active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(), country: form.country.trim(), main_fabric: form.main_fabric.trim(),
        lead_time_days: Number(form.lead_time_days), moq: Number(form.moq),
        payment_terms: form.payment_terms.trim(), is_active: form.is_active,
      };
      const { error } = supplier
        ? await supabase.from("suppliers").update(payload).eq("id", supplier.id)
        : await supabase.from("suppliers").insert(payload);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: suppliersQuery.queryKey }); onClose(); },
    onError: () => setError("Couldn't save. Please try again."),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.country.trim()) return setError("Name and country are required.");
    const lt = Number(form.lead_time_days), moq = Number(form.moq);
    if (form.lead_time_days === "" || !Number.isInteger(lt) || lt < 0) return setError("Enter a lead time in whole days.");
    if (form.moq === "" || !Number.isInteger(moq) || moq < 0) return setError("Enter a whole-number MOQ.");
    save.mutate();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{supplier ? `Edit ${supplier.name}` : "Add supplier"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="s-name" label="Name"><Input id="s-name" value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field id="s-country" label="Country"><Input id="s-country" value={form.country} onChange={(e) => set("country", e.target.value)} /></Field>
            <Field id="s-fabric" label="Main fabric"><Input id="s-fabric" placeholder="100% Cotton" value={form.main_fabric} onChange={(e) => set("main_fabric", e.target.value)} /></Field>
            <Field id="s-terms" label="Payment terms"><Input id="s-terms" placeholder="Net 30" value={form.payment_terms} onChange={(e) => set("payment_terms", e.target.value)} /></Field>
            <Field id="s-lead" label="Lead time (days)"><Input id="s-lead" type="number" min="0" step="1" value={form.lead_time_days} onChange={(e) => set("lead_time_days", e.target.value)} /></Field>
            <Field id="s-moq" label="MOQ"><Input id="s-moq" type="number" min="0" step="1" value={form.moq} onChange={(e) => set("moq", e.target.value)} /></Field>
            <Field id="s-status" label="Status">
              <Select value={form.is_active ? "active" : "inactive"} onValueChange={(v) => set("is_active", v === "active")}>
                <SelectTrigger id="s-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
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

/* ---------------- Requisitions ---------------- */

function RequisitionsTab({ allowed, onCreatePo }: { allowed: boolean; onCreatePo: (r: Requisition) => void }) {
  const qc = useQueryClient();
  const { data: stock } = useSuspenseQuery(stockQuery);
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: prs } = useSuspenseQuery(requisitionsQuery);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveIds = new Set(products.filter((p) => p.is_live).map((p) => p.id));
  const low = stock.filter((s) => liveIds.has(s.id) && s.on_hand <= s.reorder_level);

  const raise = useMutation({
    mutationFn: async (v: { product_id: string; quantity: number }) => {
      const { error } = await supabase.rpc("raise_requisition", { _product_id: v.product_id, _quantity: v.quantity });
      if (error) throw error;
    },
    onSuccess: () => { setError(null); return qc.invalidateQueries({ queryKey: requisitionsQuery.queryKey }); },
    onError: (e) => setError(dbErrorMessage(e, "Couldn't raise the requisition. Please try again.")),
  });

  return (
    <div className="grid gap-10">
      <section>
        <h2 className="text-lg font-semibold">Low stock</h2>
        <p className="mt-1 text-sm text-muted-foreground">Live SKUs at or below their reorder level.</p>
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader className="bg-surface">
              <TableRow>
                <TableHead className="px-5">SKU</TableHead>
                <TableHead className="px-5">Name</TableHead>
                <TableHead className="px-5 text-right">Stock on hand</TableHead>
                <TableHead className="px-5 text-right">Reorder level</TableHead>
                <TableHead className="px-5 text-right">Suggested qty</TableHead>
                <TableHead className="px-5"><span className="sr-only">Action</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {low.map((s) => {
                const qty = suggestedOrderQty(s.reorder_level, s.on_hand);
                return (
                  <TableRow key={s.id}>
                    <TableCell className="px-5 py-4 font-mono text-xs font-medium">{s.sku}</TableCell>
                    <TableCell className="px-5 py-4 font-medium">{s.name}</TableCell>
                    <TableCell className="px-5 py-4 text-right tabular-nums">{s.on_hand}</TableCell>
                    <TableCell className="px-5 py-4 text-right tabular-nums">{s.reorder_level}</TableCell>
                    <TableCell className="px-5 py-4 text-right tabular-nums">{qty}</TableCell>
                    <TableCell className="px-5 py-4 text-right">
                      <Button size="sm" variant="outline" disabled={raise.isPending || qty <= 0}
                        aria-label={`Raise requisition for ${s.sku}`}
                        onClick={() => raise.mutate({ product_id: s.id, quantity: qty })}>
                        Raise requisition
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {low.length === 0 && (
                <TableRow><TableCell colSpan={6} className="px-5 py-12 text-center text-muted-foreground">No Live SKUs are low on stock.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </section>

      <section>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex">
          <h2 className="truncate text-lg font-semibold">Requisitions</h2>
          <Button className="sm:ml-auto" variant="outline" onClick={() => setManual(true)}>
            <Plus className="h-4 w-4" /> Raise requisition
          </Button>
        </div>
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader className="bg-surface">
              <TableRow>
                <TableHead className="px-5">PR number</TableHead>
                <TableHead className="px-5">SKU</TableHead>
                <TableHead className="px-5 text-right">Quantity</TableHead>
                <TableHead className="px-5">Requested by</TableHead>
                <TableHead className="px-5">Date</TableHead>
                <TableHead className="px-5">Status</TableHead>
                <TableHead className="px-5"><span className="sr-only">Action</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {prs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="px-5 py-4 font-medium">{r.pr_number}</TableCell>
                  <TableCell className="px-5 py-4 font-mono text-xs">{r.products?.sku}</TableCell>
                  <TableCell className="px-5 py-4 text-right tabular-nums">{r.quantity}</TableCell>
                  <TableCell className="px-5 py-4">{r.requested_by_name}</TableCell>
                  <TableCell className="px-5 py-4 whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                  <TableCell className="px-5 py-4"><StatusBadge status={r.status} /></TableCell>
                  <TableCell className="px-5 py-4 text-right">
                    {r.status === "Open" && allowed && (
                      <Button size="sm" aria-label={`Create PO from ${r.pr_number}`} onClick={() => onCreatePo(r)}>Create PO</Button>
                    )}
                    {r.status === "Converted" && r.purchase_order_id && (
                      <Link to="/purchase-orders/$poId" params={{ poId: r.purchase_order_id }} className="text-sm text-primary hover:underline">
                        {r.purchase_orders?.po_number}
                      </Link>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {prs.length === 0 && (
                <TableRow><TableCell colSpan={7} className="px-5 py-12 text-center text-muted-foreground">No requisitions yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {manual && <ManualPrDialog onClose={() => setManual(false)} />}
    </div>
  );
}

function ManualPrDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { data: products } = useSuspenseQuery(productsQuery);
  const live = products.filter((p) => p.is_live);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("raise_requisition", { _product_id: productId, _quantity: Number(qty) });
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: requisitionsQuery.queryKey }); onClose(); },
    onError: (e) => setError(dbErrorMessage(e)),
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(qty);
    if (!productId) return setError("Choose a SKU.");
    if (!Number.isInteger(n) || n <= 0) return setError("Enter a whole quantity above 0.");
    save.mutate();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Raise requisition</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <Field id="pr-sku" label="SKU">
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger id="pr-sku"><SelectValue placeholder="Choose a Live SKU" /></SelectTrigger>
              <SelectContent>{live.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} — {p.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field id="pr-qty" label="Quantity">
            <Input id="pr-qty" type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Raise requisition"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Purchase orders ---------------- */

function OrdersTab({ allowed, onNew }: { allowed: boolean; onNew: () => void }) {
  const { data: pos } = useSuspenseQuery(purchaseOrdersQuery);
  return (
    <>
      {allowed && (
        <div className="flex">
          <Button className="ml-auto" onClick={onNew}><Plus className="h-4 w-4" /> New purchase order</Button>
        </div>
      )}
      <div className="mt-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">PO number</TableHead>
              <TableHead className="px-5">Supplier</TableHead>
              <TableHead className="px-5">Order date</TableHead>
              <TableHead className="px-5">Expected delivery</TableHead>
              <TableHead className="px-5 text-right">Total value</TableHead>
              <TableHead className="px-5">Status</TableHead>
              <TableHead className="px-5">Raised by</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pos.map((po) => (
              <TableRow key={po.id}>
                <TableCell className="px-5 py-4 font-medium">
                  <Link to="/purchase-orders/$poId" params={{ poId: po.id }} className="text-primary hover:underline">
                    {po.po_number}
                  </Link>
                </TableCell>
                <TableCell className="px-5 py-4">{po.suppliers?.name}</TableCell>
                <TableCell className="px-5 py-4 whitespace-nowrap">{formatDate(po.order_date)}</TableCell>
                <TableCell className="px-5 py-4 whitespace-nowrap">{formatDate(po.expected_delivery)}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{money(poTotal(po.purchase_order_lines))}</TableCell>
                <TableCell className="px-5 py-4"><StatusBadge status={po.status} /></TableCell>
                <TableCell className="px-5 py-4">{po.raised_by_name}</TableCell>
              </TableRow>
            ))}
            {pos.length === 0 && (
              <TableRow><TableCell colSpan={7} className="px-5 py-12 text-center text-muted-foreground">No purchase orders yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
