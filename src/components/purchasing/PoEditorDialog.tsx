import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { money, productsQuery } from "@/lib/products";
import {
  addDays, dbErrorMessage, lineTotal, poTotal, purchaseOrdersQuery, requisitionsQuery, suppliersQuery, todayIso,
} from "@/lib/purchasing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type LineDraft = { key: number; product_id: string; quantity: string; unit_price: string };

export type PoEditorInitial = {
  id?: string;
  title: string;
  supplier_id?: string;
  order_date?: string;
  expected_delivery?: string;
  lines?: { product_id: string; quantity: number; unit_price?: number }[];
  requisitionId?: string;
};

let keySeq = 1;

export function PoEditorDialog({
  initial, onClose, onSaved,
}: { initial: PoEditorInitial; onClose: () => void; onSaved: (id: string) => void }) {
  const qc = useQueryClient();
  const { data: suppliers } = useSuspenseQuery(suppliersQuery);
  const { data: products } = useSuspenseQuery(productsQuery);
  const live = products.filter((p) => p.is_live);
  const costOf = (id: string) => products.find((p) => p.id === id)?.supplier_cost ?? 0;
  const activeSuppliers = suppliers.filter((s) => s.is_active || s.id === initial.supplier_id);

  const [supplierId, setSupplierId] = useState(initial.supplier_id ?? "");
  const [orderDate, setOrderDate] = useState(initial.order_date ?? todayIso());
  const [expected, setExpected] = useState(initial.expected_delivery ?? "");
  const [lines, setLines] = useState<LineDraft[]>(
    (initial.lines?.length ? initial.lines : [{ product_id: "", quantity: 0 }]).map((l) => ({
      key: keySeq++,
      product_id: l.product_id,
      quantity: l.quantity ? String(l.quantity) : "",
      unit_price: l.product_id ? String(l.unit_price ?? costOf(l.product_id)) : "",
    })),
  );
  const [error, setError] = useState<string | null>(null);

  const leadOf = (id: string) => suppliers.find((s) => s.id === id)?.lead_time_days;
  function changeSupplier(id: string) {
    setSupplierId(id);
    const lead = leadOf(id);
    if (lead != null && orderDate) setExpected(addDays(orderDate, lead));
  }
  function changeOrderDate(d: string) {
    setOrderDate(d);
    const lead = leadOf(supplierId);
    if (lead != null && d) setExpected(addDays(d, lead));
  }
  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const parsed = lines.map((l) => ({ ...l, q: Number(l.quantity) || 0, p: Number(l.unit_price) || 0 }));
  const total = poTotal(parsed.map((l) => ({ quantity: l.q, unit_price: l.p })));

  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("save_purchase_order", {
        _id: (initial.id ?? null) as unknown as string,
        _supplier_id: supplierId,
        _order_date: orderDate,
        _expected_delivery: expected,
        _lines: parsed.map((l) => ({ product_id: l.product_id, quantity: l.q, unit_price: l.p })),
        ...(initial.requisitionId ? { _requisition_id: initial.requisitionId } : {}),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (id) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: purchaseOrdersQuery.queryKey }),
        qc.invalidateQueries({ queryKey: requisitionsQuery.queryKey }),
      ]);
      onSaved(id);
    },
    onError: (e) => setError(dbErrorMessage(e)),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!supplierId) return setError("Choose a supplier.");
    if (!orderDate || !expected) return setError("Enter the order and expected delivery dates.");
    if (expected < orderDate) return setError("Expected delivery must be on or after the order date.");
    if (parsed.length === 0) return setError("Add at least one line.");
    for (const l of parsed) {
      if (!l.product_id) return setError("Choose a SKU on every line.");
      if (!Number.isInteger(l.q) || l.q <= 0) return setError("Quantities must be whole numbers above 0.");
      if (l.unit_price === "" || l.p < 0) return setError("Enter a valid unit price on every line.");
    }
    save.mutate();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{initial.title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-6">
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="po-supplier">Supplier</Label>
              <Select value={supplierId} onValueChange={changeSupplier}>
                <SelectTrigger id="po-supplier"><SelectValue placeholder="Choose a supplier" /></SelectTrigger>
                <SelectContent>
                  {activeSuppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id} disabled={!s.is_active}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="po-date">Order date</Label>
              <Input id="po-date" type="date" value={orderDate} onChange={(e) => changeOrderDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="po-expected">Expected delivery</Label>
              <Input id="po-expected" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="w-28 px-4 py-3 font-medium">Quantity</th>
                  <th className="w-32 px-4 py-3 font-medium">Unit price ($)</th>
                  <th className="w-28 px-4 py-3 text-right font-medium">Line total</th>
                  <th className="w-12 px-2 py-3"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {parsed.map((l, i) => (
                  <tr key={l.key} className="border-t">
                    <td className="px-4 py-2">
                      <Select
                        value={l.product_id}
                        onValueChange={(v) => updateLine(l.key, { product_id: v, unit_price: String(costOf(v)) })}
                      >
                        <SelectTrigger aria-label={`Line ${i + 1} SKU`}><SelectValue placeholder="Choose a SKU" /></SelectTrigger>
                        <SelectContent>
                          {live.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} — {p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-4 py-2">
                      <Input aria-label={`Line ${i + 1} quantity`} type="number" min="1" step="1" value={l.quantity}
                        onChange={(e) => updateLine(l.key, { quantity: e.target.value })} />
                    </td>
                    <td className="px-4 py-2">
                      <Input aria-label={`Line ${i + 1} unit price`} type="number" min="0" step="0.01" value={l.unit_price}
                        onChange={(e) => updateLine(l.key, { unit_price: e.target.value })} />
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(lineTotal(l.q, l.p))}</td>
                    <td className="px-2 py-2">
                      <Button type="button" variant="ghost" size="sm" aria-label={`Remove line ${i + 1}`}
                        disabled={lines.length === 1}
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-surface">
                  <td className="px-4 py-3" colSpan={3}>
                    <Button type="button" variant="outline" size="sm"
                      onClick={() => setLines((ls) => [...ls, { key: keySeq++, product_id: "", quantity: "", unit_price: "" }])}>
                      <Plus className="h-4 w-4" /> Add line
                    </Button>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : initial.id ? "Save changes" : "Save as draft"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
