<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## SMPL ERP rules
- Roles live in public.user_roles (enum app_role: admin, sales, purchasing, warehouse, finance); profiles hold only full_name and email. Why: avoids privilege escalation.
- Public sign-up is disabled; staff accounts are created by admins. Why: internal staff-only tool.
- Signed-in pages live under src/routes/_authenticated/ (ssr:false gate); sidebar items are defined in src/lib/nav.ts. Why: one place for nav and auth gating.
- Stock on hand = sum of public.stock_movements per product (view product_stock); a BEFORE INSERT trigger blocks negative stock, requires adjustment reasons and stamps the user. Movements are insert-only. Why: history always consistent.
- Purchasing writes (requisitions, PO save, PO status changes) go through SECURITY DEFINER RPCs (raise_requisition, save_purchase_order, transition_purchase_order) that enforce roles and the workflow; PO tables are select-only for clients. Why: workflow can't be bypassed from the browser.
- PO detail lives at /purchase-orders/$poId (separate from /purchasing) so purchasing.tsx stays a leaf page.
