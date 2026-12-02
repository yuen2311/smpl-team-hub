ALTER TABLE public.products ADD COLUMN reorder_level integer NOT NULL DEFAULT 25 CHECK (reorder_level >= 0);

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  movement_type text NOT NULL CHECK (movement_type IN ('Receipt','Adjustment','Opening balance')),
  quantity integer NOT NULL,
  note text NOT NULL DEFAULT '',
  created_by uuid,
  created_by_name text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX stock_movements_created_idx ON public.stock_movements (created_at DESC);
GRANT SELECT, INSERT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view movements" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can record movements" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.validate_stock_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_qty integer;
BEGIN
  NEW.note := btrim(coalesce(NEW.note, ''));
  NEW.created_at := now();
  IF NEW.movement_type = 'Receipt' AND NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Received quantity must be positive';
  END IF;
  IF NEW.movement_type = 'Adjustment' THEN
    IF NEW.quantity = 0 THEN RAISE EXCEPTION 'Adjustment quantity cannot be zero'; END IF;
    IF NEW.note = '' THEN RAISE EXCEPTION 'A reason is required for adjustments'; END IF;
  END IF;
  IF NEW.movement_type = 'Opening balance' AND NEW.quantity < 0 THEN
    RAISE EXCEPTION 'Opening balance cannot be negative';
  END IF;
  -- lock product row to serialise concurrent movements
  PERFORM 1 FROM products WHERE id = NEW.product_id FOR UPDATE;
  SELECT coalesce(sum(quantity), 0) INTO current_qty FROM stock_movements WHERE product_id = NEW.product_id;
  IF current_qty + NEW.quantity < 0 THEN
    RAISE EXCEPTION 'Stock cannot go below zero (on hand: %)', current_qty USING ERRCODE = 'P0001';
  END IF;
  NEW.created_by := auth.uid();
  IF NEW.created_by IS NOT NULL THEN
    SELECT coalesce(nullif(full_name, ''), email) INTO NEW.created_by_name FROM profiles WHERE id = NEW.created_by;
    NEW.created_by_name := coalesce(NEW.created_by_name, 'Unknown');
  ELSE
    NEW.created_by_name := 'System';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_stock_movement() FROM public, anon, authenticated;
CREATE TRIGGER stock_movements_validate BEFORE INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.validate_stock_movement();

CREATE VIEW public.product_stock WITH (security_invoker = true) AS
SELECT p.id, p.sku, p.name, p.size, p.colour, p.reorder_level,
  coalesce((SELECT sum(m.quantity) FROM public.stock_movements m WHERE m.product_id = p.id), 0)::integer AS on_hand
FROM public.products p;
GRANT SELECT ON public.product_stock TO authenticated, service_role;

UPDATE public.products SET reorder_level = v.r FROM (VALUES
 ('TEE-WHT-M',30),('TEE-BLK-L',30),('TEE-NVY-S',25),('LS-GRY-M',25),('LS-WHT-XL',25),('LS-BLK-S',25),
 ('HOOD-BLK-M',30),('HOOD-GRY-L',25),('HOOD-NVY-XL',25),('SOCK-WHT-CREW',30),('SOCK-BLK-ANK',30),('SOCK-NVY-CREW',25)
) AS v(s, r) WHERE sku = v.s;

INSERT INTO public.stock_movements (product_id, movement_type, quantity, note)
SELECT p.id, 'Opening balance', v.q, 'Opening balance' FROM public.products p JOIN (VALUES
 ('TEE-WHT-M',142),('TEE-BLK-L',118),('TEE-NVY-S',22),('LS-GRY-M',64),('LS-WHT-XL',18),('LS-BLK-S',0),
 ('HOOD-BLK-M',45),('HOOD-GRY-L',38),('HOOD-NVY-XL',20),('SOCK-WHT-CREW',150),('SOCK-BLK-ANK',96),('SOCK-NVY-CREW',57)
) AS v(s, q) ON p.sku = v.s;