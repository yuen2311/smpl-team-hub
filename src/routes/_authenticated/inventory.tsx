import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { PackagePlus, Pencil, Search, SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentUserQuery } from "@/lib/current-user";
import { movementsQuery, stockQuery, stockStatus, type StockRow } from "@/lib/inventory";
import { productsQuery } from "@/lib/products";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Search = { tab?: "movements"; q?: string; low?: boolean; sku?: string };
type Patch = { [K in keyof Search]?: Search[K] | undefined };

export const Route = createFileRoute("/_authenticated/inventory")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    ...(s["tab"] === "movements" ? { tab: "movements" as const } : {}),
    ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
    ...(s["low"] === true || s["low"] === "true" ? { low: true } : {}),
    ...(typeof s["sku"] === "string" && s["sku"] ? { sku: s["sku"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Inventory — SMPL ERP" },
      { name: "description", content: "Inventory in SMPL ERP." },
      { property: "og:title", content: "Inventory — SMPL ERP" },
      { property: "og:description", content: "Inventory in SMPL ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(stockQuery),
      context.queryClient.ensureQueryData(movementsQuery),
    ]),
  errorComponent: () => <p className="text-sm text-destructive">Couldn't load inventory. Please refresh.</p>,
  notFoundComponent: () => <p>Not found.</p>,
  component: InventoryPage,
});

type DialogState = { kind: "receive" | "adjust"; productId?: string } | { kind: "reorder"; row: StockRow } | null;

function InventoryPage() {
  const { data: me } = useSuspenseQuery(currentUserQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const isAdmin = me?.role === "admin";
  const [dialog, setDialog] = useState<DialogState>(null);

  const setSearch = (patch: Patch) =>
    navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const next = { ...prev, ...patch } as Patch;
        (Object.keys(next) as (keyof Search)[]).forEach((k) => { if (!next[k]) delete next[k]; });
        return next as Search;
      },
    });

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex">
        <h1 className="truncate text-2xl font-semibold tracking-tight">Inventory</h1>
        {isAdmin && (
          <div className="flex gap-2 sm:ml-auto">
            <Button variant="outline" onClick={() => setDialog({ kind: "adjust" })}>
              <SlidersHorizontal className="h-4 w-4" /> Adjust stock
            </Button>
            <Button onClick={() => setDialog({ kind: "receive" })}>
              <PackagePlus className="h-4 w-4" /> Receive stock
            </Button>
          </div>
        )}
      </div>

      <Tabs
        className="mt-8"
        value={search.tab ?? "stock"}
        onValueChange={(v) => setSearch({ tab: v === "movements" ? "movements" : undefined })}
      >
        <TabsList>
          <TabsTrigger value="stock">Stock</TabsTrigger>
          <TabsTrigger value="movements">Movements</TabsTrigger>
        </TabsList>
        <TabsContent value="stock" className="mt-6">
          <StockTab
            q={search.q ?? ""}
            low={!!search.low}
            isAdmin={isAdmin}
            setSearch={setSearch}
            onEditReorder={(row) => setDialog({ kind: "reorder", row })}
          />
        </TabsContent>
        <TabsContent value="movements" className="mt-6">
          <MovementsTab sku={search.sku ?? ""} setSearch={setSearch} />
        </TabsContent>
      </Tabs>

      {isAdmin && dialog?.kind === "reorder" && <ReorderDialog row={dialog.row} onClose={() => setDialog(null)} />}
      {isAdmin && (dialog?.kind === "receive" || dialog?.kind === "adjust") && (
        <MovementDialog kind={dialog.kind} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

const statusClass: Record<string, string> = {
  "In stock": "bg-primary/10 text-primary",
  Low: "bg-amber-100 text-amber-800",
  "Out of stock": "bg-red-100 text-red-700",
};

function StockTab({
  q, low, isAdmin, setSearch, onEditReorder,
}: {
  q: string; low: boolean; isAdmin: boolean;
  setSearch: (p: Patch) => void; onEditReorder: (r: StockRow) => void;
}) {
  const { data: stock } = useSuspenseQuery(stockQuery);
  const term = q.trim().toLowerCase();
  const rows = stock
    .map((r) => ({ ...r, status: stockStatus(r.on_hand, r.reorder_level) }))
    .filter((r) => !low || r.status !== "In stock")
    .filter((r) => !term || [r.sku, r.name, r.size, r.colour].some((v) => v.toLowerCase().includes(term)));

  return (
    <>
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search inventory"
            placeholder="Search SKU, name, size, colour…"
            className="pl-9"
            value={q}
            onChange={(e) => setSearch({ q: e.target.value })}
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="low-only" checked={low} onCheckedChange={(c) => setSearch({ low: c })} />
          <Label htmlFor="low-only">Low stock only</Label>
        </div>
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">SKU</TableHead>
              <TableHead className="px-5">Name</TableHead>
              <TableHead className="px-5">Size</TableHead>
              <TableHead className="px-5">Colour</TableHead>
              <TableHead className="px-5 text-right">Stock on hand</TableHead>
              <TableHead className="px-5 text-right">Reorder level</TableHead>
              <TableHead className="px-5">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="px-5 py-4 font-mono text-xs font-medium">{r.sku}</TableCell>
                <TableCell className="px-5 py-4 font-medium">{r.name}</TableCell>
                <TableCell className="px-5 py-4">{r.size}</TableCell>
                <TableCell className="px-5 py-4">{r.colour}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{r.on_hand}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    {r.reorder_level}
                    {isAdmin && (
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" aria-label={`Edit reorder level for ${r.sku}`} onClick={() => onEditReorder(r)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </span>
                </TableCell>
                <TableCell className="px-5 py-4">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[r.status]}`}>
                    {r.status}
                  </span>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="px-5 py-12 text-center text-muted-foreground">No SKUs match.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function MovementsTab({ sku, setSearch }: { sku: string; setSearch: (p: Patch) => void }) {
  const { data: movements } = useSuspenseQuery(movementsQuery);
  const { data: stock } = useSuspenseQuery(stockQuery);
  const rows = sku ? movements.filter((m) => m.sku === sku) : movements;
  const fmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <div className="w-full max-w-xs">
        <Select value={sku || "all"} onValueChange={(v) => setSearch({ sku: v === "all" ? undefined : v })}>
          <SelectTrigger aria-label="Filter by SKU"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All SKUs</SelectItem>
            {stock.map((s) => <SelectItem key={s.id} value={s.sku}>{s.sku}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">Date</TableHead>
              <TableHead className="px-5">SKU</TableHead>
              <TableHead className="px-5">Type</TableHead>
              <TableHead className="px-5 text-right">Quantity</TableHead>
              <TableHead className="px-5">Reason / note</TableHead>
              <TableHead className="px-5">User</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap px-5 py-4 text-muted-foreground">{fmt.format(new Date(m.created_at))}</TableCell>
                <TableCell className="px-5 py-4 font-mono text-xs font-medium">{m.sku}</TableCell>
                <TableCell className="px-5 py-4">{m.movement_type}</TableCell>
                <TableCell className={`px-5 py-4 text-right tabular-nums ${m.quantity < 0 ? "text-red-700" : ""}`}>
                  {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                </TableCell>
                <TableCell className="px-5 py-4">{m.note || "—"}</TableCell>
                <TableCell className="px-5 py-4">{m.created_by_name}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="px-5 py-12 text-center text-muted-foreground">No movements yet.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function useInvalidateStock() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: stockQuery.queryKey }),
      qc.invalidateQueries({ queryKey: movementsQuery.queryKey }),
      qc.invalidateQueries({ queryKey: productsQuery.queryKey }),
    ]);
}

function MovementDialog({ kind, onClose }: { kind: "receive" | "adjust"; onClose: () => void }) {
  const { data: stock } = useSuspenseQuery(stockQuery);
  const invalidate = useInvalidateStock();
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const selected = stock.find((s) => s.id === productId);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("stock_movements").insert({
        product_id: productId,
        movement_type: kind === "receive" ? "Receipt" : "Adjustment",
        quantity: Number(qty),
        note: note.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async () => { await invalidate(); onClose(); },
    onError: (e: { message?: string }) =>
      setError(e.message?.includes("below zero") ? "That would take stock below zero." : "Couldn't save. Please try again."),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(qty);
    if (!productId) return setError("Choose a SKU.");
    if (!Number.isInteger(n) || n === 0) return setError("Enter a whole, non-zero quantity.");
    if (kind === "receive" && n < 0) return setError("Quantity received must be positive.");
    if (kind === "adjust" && !note.trim()) return setError("A reason is required.");
    if (selected && selected.on_hand + n < 0) return setError(`That would take stock below zero (on hand: ${selected.on_hand}).`);
    save.mutate();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{kind === "receive" ? "Receive stock" : "Adjust stock"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="mv-sku">SKU</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger id="mv-sku"><SelectValue placeholder="Choose a SKU" /></SelectTrigger>
              <SelectContent>
                {stock.map((s) => <SelectItem key={s.id} value={s.id}>{s.sku} — {s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selected && <p className="text-xs text-muted-foreground">On hand: {selected.on_hand}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="mv-qty">{kind === "receive" ? "Quantity received" : "Quantity (+ or −)"}</Label>
            <Input id="mv-qty" type="number" step="1" min={kind === "receive" ? 1 : undefined} value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="mv-note">{kind === "receive" ? "Note (optional)" : "Reason"}</Label>
            <Input id="mv-note" value={note} placeholder={kind === "adjust" ? "e.g. damaged, count variance" : ""} onChange={(e) => setNote(e.target.value)} />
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

function ReorderDialog({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const invalidate = useInvalidateStock();
  const [value, setValue] = useState(String(row.reorder_level));
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("products").update({ reorder_level: Number(value) }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: async () => { await invalidate(); onClose(); },
    onError: () => setError("Couldn't save. Please try again."),
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(value);
    if (value === "" || !Number.isInteger(n) || n < 0) return setError("Enter a whole number of 0 or more.");
    save.mutate();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Reorder level — {row.sku}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="reorder">Reorder level</Label>
            <Input id="reorder" type="number" min="0" step="1" value={value} onChange={(e) => setValue(e.target.value)} />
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
