import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentUserQuery } from "@/lib/current-user";
import { money, productsQuery } from "@/lib/products";
import {
  canPurchase, dbErrorMessage, formatDate, formatDateTime, lineTotal, poDetailQuery, poTotal,
  purchaseOrdersQuery, suppliersQuery,
} from "@/lib/purchasing";
import { PoEditorDialog } from "@/components/purchasing/PoEditorDialog";
import { StatusBadge } from "@/components/purchasing/StatusBadge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/purchase-orders/$poId")({
  loader: async ({ context, params }) => {
    const po = await context.queryClient.ensureQueryData(poDetailQuery(params.poId));
    if (!po) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(suppliersQuery),
      context.queryClient.ensureQueryData(productsQuery),
    ]);
    return { poNumber: po.po_number };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.poNumber ?? "Purchase order"} — SMPL ERP` },
      { name: "description", content: "Purchase order details." },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: () => <p className="text-sm text-destructive">Couldn't load this purchase order. Please refresh.</p>,
  notFoundComponent: () => (
    <div>
      <p className="text-lg font-medium">Purchase order not found.</p>
      <Link to="/purchasing" search={{ tab: "orders" }} className="mt-2 inline-block text-sm text-primary hover:underline">Back to purchase orders</Link>
    </div>
  ),
  component: PoDetailPage,
});

type Action = "submit" | "approve" | "decline" | "issue";

function PoDetailPage() {
  const { poId } = Route.useParams();
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(currentUserQuery);
  const { data: po } = useSuspenseQuery(poDetailQuery(poId));
  const [editing, setEditing] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = useMutation({
    mutationFn: async (v: { action: Action; reason?: string }) => {
      const { error } = await supabase.rpc("transition_purchase_order", {
        _id: poId, _action: v.action, ...(v.reason ? { _reason: v.reason } : {}),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setError(null);
      setDeclining(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: poDetailQuery(poId).queryKey }),
        qc.invalidateQueries({ queryKey: purchaseOrdersQuery.queryKey, exact: true }),
      ]);
    },
    onError: (e) => setError(dbErrorMessage(e, "Couldn't update the PO. Please try again.")),
  });

  if (!po) return null;
  const isAdmin = me?.role === "admin";
  const editable = canPurchase(me?.role) && (po.status === "Draft" || po.status === "Declined");
  const lines = po.purchase_order_lines;
  const history = [...po.purchase_order_history].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <div>
      <Link to="/purchasing" search={{ tab: "orders" }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Purchase orders
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{po.po_number}</h1>
        <StatusBadge status={po.status} />
        <div className="ml-auto flex flex-wrap gap-2">
          {editable && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>Edit</Button>
              <Button disabled={act.isPending} onClick={() => act.mutate({ action: "submit" })}>
                {po.status === "Declined" ? "Resubmit for approval" : "Submit for approval"}
              </Button>
            </>
          )}
          {isAdmin && po.status === "Pending approval" && (
            <>
              <Button variant="outline" disabled={act.isPending} onClick={() => setDeclining(true)}>Decline</Button>
              <Button disabled={act.isPending} onClick={() => act.mutate({ action: "approve" })}>Approve</Button>
            </>
          )}
          {isAdmin && po.status === "Approved" && (
            <Button disabled={act.isPending} onClick={() => act.mutate({ action: "issue" })}>Mark as Issued</Button>
          )}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      {po.status === "Declined" && po.decline_reason && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
          <span className="font-medium">Declined:</span> {po.decline_reason}
        </div>
      )}

      <dl className="mt-8 grid gap-6 rounded-lg border bg-surface p-6 sm:grid-cols-3">
        <Info label="Supplier" value={po.suppliers?.name ?? "—"} sub={po.suppliers ? `${po.suppliers.country} · ${po.suppliers.payment_terms}` : ""} />
        <Info label="Order date" value={formatDate(po.order_date)} />
        <Info label="Expected delivery" value={formatDate(po.expected_delivery)} />
        <Info label="Raised by" value={po.raised_by_name} />
        <Info label="Total value" value={money(poTotal(lines))} />
      </dl>

      <h2 className="mt-10 text-lg font-semibold">Lines</h2>
      <div className="mt-4 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-surface">
            <TableRow>
              <TableHead className="px-5">SKU</TableHead>
              <TableHead className="px-5">Name</TableHead>
              <TableHead className="px-5 text-right">Quantity</TableHead>
              <TableHead className="px-5 text-right">Unit price</TableHead>
              <TableHead className="px-5 text-right">Received</TableHead>
              <TableHead className="px-5 text-right">Line total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="px-5 py-4 font-mono text-xs font-medium">{l.products?.sku}</TableCell>
                <TableCell className="px-5 py-4">{l.products?.name}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{l.quantity}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{money(l.unit_price)}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums text-muted-foreground">{l.received_quantity}</TableCell>
                <TableCell className="px-5 py-4 text-right tabular-nums">{money(lineTotal(l.quantity, l.unit_price))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={5} className="px-5 py-4 text-right font-medium">PO total</TableCell>
              <TableCell className="px-5 py-4 text-right font-semibold tabular-nums">{money(poTotal(lines))}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      <h2 className="mt-10 text-lg font-semibold">Status history</h2>
      <ol className="mt-4 grid gap-3">
        {history.map((h) => (
          <li key={h.id} className="rounded-lg border px-5 py-4 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium">{h.action}</span>
              <span className="text-muted-foreground">by {h.actor_name}</span>
              <span className="ml-auto text-muted-foreground">{formatDateTime(h.created_at)}</span>
            </div>
            {h.note && <p className="mt-1 text-muted-foreground">{h.note}</p>}
          </li>
        ))}
      </ol>

      {editing && (
        <PoEditorDialog
          initial={{
            id: po.id,
            title: `Edit ${po.po_number}`,
            supplier_id: po.supplier_id,
            order_date: po.order_date,
            expected_delivery: po.expected_delivery,
            lines: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: l.unit_price })),
          }}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            await qc.invalidateQueries({ queryKey: poDetailQuery(poId).queryKey });
            setEditing(false);
          }}
        />
      )}
      {declining && (
        <DeclineDialog pending={act.isPending} onClose={() => setDeclining(false)}
          onConfirm={(reason) => act.mutate({ action: "decline", reason })} />
      )}
    </div>
  );
}

function Info({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
      {sub && <dd className="text-sm text-muted-foreground">{sub}</dd>}
    </div>
  );
}

function DeclineDialog({ pending, onClose, onConfirm }: { pending: boolean; onClose: () => void; onConfirm: (r: string) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Decline purchase order</DialogTitle></DialogHeader>
        <form className="grid gap-5" onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return setError("A reason is required.");
          onConfirm(reason.trim());
        }}>
          <div className="grid gap-2">
            <Label htmlFor="decline-reason">Reason</Label>
            <Textarea id="decline-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={pending}>Decline</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
