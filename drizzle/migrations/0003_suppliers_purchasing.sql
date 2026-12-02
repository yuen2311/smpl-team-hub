CREATE OR REPLACE FUNCTION public.can_purchase(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _uid AND role IN ('admin','purchasing'))
$$;
REVOKE EXECUTE ON FUNCTION public.can_purchase(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_purchase(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.actor_name(_uid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT coalesce(nullif(full_name,''), email) FROM profiles WHERE id = _uid), 'Unknown')
$$;
REVOKE EXECUTE ON FUNCTION public.actor_name(uuid) FROM public, anon, authenticated;

-- Suppliers
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  country text NOT NULL,
  main_fabric text NOT NULL DEFAULT '',
  lead_time_days integer NOT NULL CHECK (lead_time_days >= 0),
  moq integer NOT NULL DEFAULT 0 CHECK (moq >= 0),
  payment_terms text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view suppliers" ON public.suppliers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Purchasing can add suppliers" ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK ((select public.can_purchase((select auth.uid()))));
CREATE POLICY "Purchasing can edit suppliers" ON public.suppliers FOR UPDATE TO authenticated
  USING ((select public.can_purchase((select auth.uid()))))
  WITH CHECK ((select public.can_purchase((select auth.uid()))));

-- Purchase orders
CREATE SEQUENCE public.po_number_seq;
CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number text NOT NULL UNIQUE DEFAULT ('PO-' || lpad(nextval('public.po_number_seq')::text, 4, '0')),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id),
  order_date date NOT NULL DEFAULT current_date,
  expected_delivery date NOT NULL,
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Pending approval','Declined','Approved','Issued','Partially received','Closed')),
  decline_reason text,
  raised_by uuid,
  raised_by_name text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchase_orders_supplier_idx ON public.purchase_orders (supplier_id);
CREATE INDEX purchase_orders_created_idx ON public.purchase_orders (created_at DESC);
GRANT SELECT ON public.purchase_orders TO authenticated;
GRANT ALL ON public.purchase_orders TO service_role;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view POs" ON public.purchase_orders FOR SELECT TO authenticated USING (true);

CREATE TABLE public.purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  received_quantity integer NOT NULL DEFAULT 0 CHECK (received_quantity >= 0)
);
CREATE INDEX po_lines_po_idx ON public.purchase_order_lines (purchase_order_id);
CREATE INDEX po_lines_product_idx ON public.purchase_order_lines (product_id);
GRANT SELECT ON public.purchase_order_lines TO authenticated;
GRANT ALL ON public.purchase_order_lines TO service_role;
ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view PO lines" ON public.purchase_order_lines FOR SELECT TO authenticated USING (true);

CREATE TABLE public.purchase_order_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  action text NOT NULL,
  note text NOT NULL DEFAULT '',
  actor_id uuid,
  actor_name text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX po_history_po_idx ON public.purchase_order_history (purchase_order_id, created_at);
GRANT SELECT ON public.purchase_order_history TO authenticated;
GRANT ALL ON public.purchase_order_history TO service_role;
ALTER TABLE public.purchase_order_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view PO history" ON public.purchase_order_history FOR SELECT TO authenticated USING (true);

-- Requisitions
CREATE SEQUENCE public.pr_number_seq;
CREATE TABLE public.purchase_requisitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pr_number text NOT NULL UNIQUE DEFAULT ('PR-' || lpad(nextval('public.pr_number_seq')::text, 4, '0')),
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  requested_by uuid,
  requested_by_name text NOT NULL DEFAULT 'System',
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Converted')),
  purchase_order_id uuid REFERENCES public.purchase_orders(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pr_product_idx ON public.purchase_requisitions (product_id);
CREATE INDEX pr_po_idx ON public.purchase_requisitions (purchase_order_id);
CREATE INDEX pr_created_idx ON public.purchase_requisitions (created_at DESC);
GRANT SELECT ON public.purchase_requisitions TO authenticated;
GRANT ALL ON public.purchase_requisitions TO service_role;
ALTER TABLE public.purchase_requisitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view PRs" ON public.purchase_requisitions FOR SELECT TO authenticated USING (true);

-- Actions
CREATE OR REPLACE FUNCTION public.raise_requisition(_product_id uuid, _quantity integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _quantity IS NULL OR _quantity <= 0 THEN RAISE EXCEPTION 'Quantity must be positive'; END IF;
  IF NOT EXISTS (SELECT 1 FROM products WHERE id = _product_id AND is_live) THEN
    RAISE EXCEPTION 'Only Live SKUs can be requisitioned';
  END IF;
  INSERT INTO purchase_requisitions (product_id, quantity, requested_by, requested_by_name)
  VALUES (_product_id, _quantity, uid, actor_name(uid)) RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.save_purchase_order(
  _id uuid, _supplier_id uuid, _order_date date, _expected_delivery date, _lines jsonb, _requisition_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); po_id uuid; cur_status text; line jsonb;
BEGIN
  IF NOT can_purchase(uid) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE id = _supplier_id AND is_active) THEN
    RAISE EXCEPTION 'Choose an Active supplier';
  END IF;
  IF _order_date IS NULL OR _expected_delivery IS NULL OR _expected_delivery < _order_date THEN
    RAISE EXCEPTION 'Expected delivery must be on or after the order date';
  END IF;
  IF _lines IS NULL OR jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN
    RAISE EXCEPTION 'Add at least one line';
  END IF;
  FOR line IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    IF NOT EXISTS (SELECT 1 FROM products WHERE id = (line->>'product_id')::uuid AND is_live) THEN
      RAISE EXCEPTION 'Only Live SKUs can be ordered';
    END IF;
    IF coalesce((line->>'quantity')::integer, 0) <= 0 THEN RAISE EXCEPTION 'Quantities must be positive'; END IF;
    IF coalesce((line->>'unit_price')::numeric, -1) < 0 THEN RAISE EXCEPTION 'Unit prices cannot be negative'; END IF;
  END LOOP;

  IF _id IS NULL THEN
    INSERT INTO purchase_orders (supplier_id, order_date, expected_delivery, raised_by, raised_by_name)
    VALUES (_supplier_id, _order_date, _expected_delivery, uid, actor_name(uid)) RETURNING id INTO po_id;
    INSERT INTO purchase_order_history (purchase_order_id, action, actor_id, actor_name)
    VALUES (po_id, 'Created as Draft', uid, actor_name(uid));
  ELSE
    SELECT status INTO cur_status FROM purchase_orders WHERE id = _id FOR UPDATE;
    IF cur_status IS NULL THEN RAISE EXCEPTION 'PO not found'; END IF;
    IF cur_status NOT IN ('Draft','Declined') THEN RAISE EXCEPTION 'Only Draft or Declined POs can be edited'; END IF;
    po_id := _id;
    UPDATE purchase_orders SET supplier_id = _supplier_id, order_date = _order_date, expected_delivery = _expected_delivery
      WHERE id = po_id;
    DELETE FROM purchase_order_lines WHERE purchase_order_id = po_id;
    INSERT INTO purchase_order_history (purchase_order_id, action, actor_id, actor_name)
    VALUES (po_id, 'Edited', uid, actor_name(uid));
  END IF;

  INSERT INTO purchase_order_lines (purchase_order_id, product_id, quantity, unit_price)
  SELECT po_id, (l->>'product_id')::uuid, (l->>'quantity')::integer, (l->>'unit_price')::numeric
  FROM jsonb_array_elements(_lines) l;

  IF _requisition_id IS NOT NULL THEN
    UPDATE purchase_requisitions SET status = 'Converted', purchase_order_id = po_id
      WHERE id = _requisition_id AND status = 'Open';
    IF NOT FOUND THEN RAISE EXCEPTION 'Requisition is not Open'; END IF;
  END IF;
  RETURN po_id;
END $$;

CREATE OR REPLACE FUNCTION public.transition_purchase_order(_id uuid, _action text, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); cur text; next_status text; label text;
BEGIN
  SELECT status INTO cur FROM purchase_orders WHERE id = _id FOR UPDATE;
  IF cur IS NULL THEN RAISE EXCEPTION 'PO not found'; END IF;
  IF _action = 'submit' THEN
    IF NOT can_purchase(uid) THEN RAISE EXCEPTION 'Not allowed'; END IF;
    IF cur NOT IN ('Draft','Declined') THEN RAISE EXCEPTION 'Only Draft or Declined POs can be submitted'; END IF;
    next_status := 'Pending approval'; label := CASE WHEN cur = 'Declined' THEN 'Resubmitted for approval' ELSE 'Submitted for approval' END;
  ELSIF _action IN ('approve','decline','issue') THEN
    IF NOT has_role(uid, 'admin') THEN RAISE EXCEPTION 'Only Admin can do this'; END IF;
    IF _action = 'approve' THEN
      IF cur <> 'Pending approval' THEN RAISE EXCEPTION 'PO is not pending approval'; END IF;
      next_status := 'Approved'; label := 'Approved';
    ELSIF _action = 'decline' THEN
      IF cur <> 'Pending approval' THEN RAISE EXCEPTION 'PO is not pending approval'; END IF;
      IF btrim(coalesce(_reason,'')) = '' THEN RAISE EXCEPTION 'A reason is required to decline'; END IF;
      next_status := 'Declined'; label := 'Declined';
    ELSE
      IF cur <> 'Approved' THEN RAISE EXCEPTION 'Only Approved POs can be issued'; END IF;
      next_status := 'Issued'; label := 'Marked as Issued';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
  UPDATE purchase_orders SET status = next_status,
    decline_reason = CASE WHEN _action = 'decline' THEN btrim(_reason) WHEN _action = 'submit' THEN NULL ELSE decline_reason END
    WHERE id = _id;
  INSERT INTO purchase_order_history (purchase_order_id, action, note, actor_id, actor_name)
  VALUES (_id, label, CASE WHEN _action = 'decline' THEN btrim(_reason) ELSE '' END, uid, actor_name(uid));
END $$;

REVOKE EXECUTE ON FUNCTION public.raise_requisition(uuid, integer) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.save_purchase_order(uuid, uuid, date, date, jsonb, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.transition_purchase_order(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.raise_requisition(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_purchase_order(uuid, uuid, date, date, jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_purchase_order(uuid, text, text) TO authenticated;

-- Sample data
INSERT INTO public.suppliers (name, country, main_fabric, lead_time_days, moq, payment_terms) VALUES
 ('Dhaka Knitwear Ltd', 'Bangladesh', '100% Cotton', 45, 300, 'Net 30'),
 ('Saigon Apparel Co', 'Vietnam', 'Cotton/Linen', 35, 200, 'Net 45'),
 ('Nile Cotton Mills', 'Egypt', '100% Egyptian Cotton', 30, 150, 'Net 30');

DO $$
DECLARE
  pu uuid; pu_name text; ad uuid; ad_name text;
  s_bd uuid; s_vn uuid; s_eg uuid; po uuid;
BEGIN
  SELECT id, coalesce(nullif(full_name,''), email) INTO pu, pu_name FROM public.profiles WHERE email = 'purchasing@smpl.test';
  SELECT id, coalesce(nullif(full_name,''), email) INTO ad, ad_name FROM public.profiles WHERE email = 'admin@smpl.test';
  pu_name := coalesce(pu_name, 'Purchasing'); ad_name := coalesce(ad_name, 'Admin');
  SELECT id INTO s_bd FROM public.suppliers WHERE country = 'Bangladesh';
  SELECT id INTO s_vn FROM public.suppliers WHERE country = 'Vietnam';
  SELECT id INTO s_eg FROM public.suppliers WHERE country = 'Egypt';

  -- PO-0001 Issued (Bangladesh)
  INSERT INTO public.purchase_orders (supplier_id, order_date, expected_delivery, status, raised_by, raised_by_name, created_at)
  VALUES (s_bd, current_date - 20, current_date + 25, 'Issued', pu, pu_name, now() - interval '20 days') RETURNING id INTO po;
  INSERT INTO public.purchase_order_lines (purchase_order_id, product_id, quantity, unit_price)
  SELECT po, id, q, supplier_cost FROM public.products JOIN (VALUES ('TEE-WHT-M',200),('TEE-BLK-L',150)) v(s,q) ON sku = v.s;
  INSERT INTO public.purchase_order_history (purchase_order_id, action, actor_id, actor_name, created_at) VALUES
   (po, 'Created as Draft', pu, pu_name, now() - interval '20 days'),
   (po, 'Submitted for approval', pu, pu_name, now() - interval '20 days' + interval '1 hour'),
   (po, 'Approved', ad, ad_name, now() - interval '19 days'),
   (po, 'Marked as Issued', ad, ad_name, now() - interval '19 days' + interval '2 hours');

  -- PO-0002 Approved (Egypt)
  INSERT INTO public.purchase_orders (supplier_id, order_date, expected_delivery, status, raised_by, raised_by_name, created_at)
  VALUES (s_eg, current_date - 6, current_date + 24, 'Approved', pu, pu_name, now() - interval '6 days') RETURNING id INTO po;
  INSERT INTO public.purchase_order_lines (purchase_order_id, product_id, quantity, unit_price)
  SELECT po, id, q, supplier_cost FROM public.products JOIN (VALUES ('SOCK-WHT-CREW',200),('SOCK-BLK-ANK',150)) v(s,q) ON sku = v.s;
  INSERT INTO public.purchase_order_history (purchase_order_id, action, actor_id, actor_name, created_at) VALUES
   (po, 'Created as Draft', pu, pu_name, now() - interval '6 days'),
   (po, 'Submitted for approval', pu, pu_name, now() - interval '6 days' + interval '1 hour'),
   (po, 'Approved', ad, ad_name, now() - interval '5 days');

  -- PO-0003 Pending (Vietnam)
  INSERT INTO public.purchase_orders (supplier_id, order_date, expected_delivery, status, raised_by, raised_by_name, created_at)
  VALUES (s_vn, current_date - 2, current_date + 33, 'Pending approval', pu, pu_name, now() - interval '2 days') RETURNING id INTO po;
  INSERT INTO public.purchase_order_lines (purchase_order_id, product_id, quantity, unit_price)
  SELECT po, id, q, supplier_cost FROM public.products JOIN (VALUES ('LS-GRY-M',120),('LS-WHT-XL',80)) v(s,q) ON sku = v.s;
  INSERT INTO public.purchase_order_history (purchase_order_id, action, actor_id, actor_name, created_at) VALUES
   (po, 'Created as Draft', pu, pu_name, now() - interval '2 days'),
   (po, 'Submitted for approval', pu, pu_name, now() - interval '2 days' + interval '1 hour');

  -- PO-0004 Pending (Bangladesh)
  INSERT INTO public.purchase_orders (supplier_id, order_date, expected_delivery, status, raised_by, raised_by_name, created_at)
  VALUES (s_bd, current_date - 1, current_date + 44, 'Pending approval', pu, pu_name, now() - interval '1 day') RETURNING id INTO po;
  INSERT INTO public.purchase_order_lines (purchase_order_id, product_id, quantity, unit_price)
  SELECT po, id, q, supplier_cost FROM public.products JOIN (VALUES ('HOOD-BLK-M',100),('HOOD-GRY-L',60)) v(s,q) ON sku = v.s;
  INSERT INTO public.purchase_order_history (purchase_order_id, action, actor_id, actor_name, created_at) VALUES
   (po, 'Created as Draft', pu, pu_name, now() - interval '1 day'),
   (po, 'Submitted for approval', pu, pu_name, now() - interval '1 day' + interval '1 hour');

  -- Open requisitions
  INSERT INTO public.purchase_requisitions (product_id, quantity, requested_by, requested_by_name, created_at)
  SELECT id, q, pu, pu_name, now() - d FROM public.products
  JOIN (VALUES ('TEE-NVY-S', 28, interval '3 days'), ('HOOD-NVY-XL', 30, interval '1 day')) v(s,q,d) ON sku = v.s;
END $$;