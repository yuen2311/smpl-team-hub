CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  product_type text NOT NULL CHECK (product_type IN ('T-Shirt','Long Sleeve','Hoodie','Socks')),
  size text NOT NULL CHECK (size IN ('XS','S','M','L','XL','XXL','Crew','Ankle')),
  colour text NOT NULL CHECK (colour IN ('White','Black','Gray','Navy')),
  sales_price numeric(10,2) NOT NULL CHECK (sales_price >= 0),
  supplier_cost numeric(10,2) NOT NULL CHECK (supplier_cost >= 0),
  is_live boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view products" ON public.products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can add products" ON public.products FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can edit products" ON public.products FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.products (sku,name,product_type,size,colour,sales_price,supplier_cost,is_live) VALUES
('TEE-WHT-M','Essential Tee','T-Shirt','M','White',28.00,11.20,true),
('TEE-BLK-L','Essential Tee','T-Shirt','L','Black',28.00,11.20,true),
('TEE-NVY-S','Heavyweight Tee','T-Shirt','S','Navy',34.00,13.60,true),
('LS-GRY-M','Essential Long Sleeve','Long Sleeve','M','Gray',38.00,15.20,true),
('LS-WHT-XL','Essential Long Sleeve','Long Sleeve','XL','White',38.00,15.20,true),
('LS-BLK-S','Heavyweight Long Sleeve','Long Sleeve','S','Black',44.00,17.60,false),
('HOOD-BLK-M','Classic Hoodie','Hoodie','M','Black',78.00,31.20,true),
('HOOD-GRY-L','Classic Hoodie','Hoodie','L','Gray',78.00,31.20,true),
('HOOD-NVY-XL','Heavyweight Hoodie','Hoodie','XL','Navy',88.00,35.20,true),
('SOCK-WHT-CREW','Everyday Socks','Socks','Crew','White',14.00,5.60,true),
('SOCK-BLK-ANK','Everyday Socks','Socks','Ankle','Black',12.00,4.80,true),
('SOCK-NVY-CREW','Cushioned Socks','Socks','Crew','Navy',18.00,7.20,false);