-- End of Year Clearance Sale: 28 Dec 2026 – 8 Jan 2027 (UAE time).
--
-- Adds a sale price to products, with when it starts and ends. While a sale
-- is on, the shop, the builder and checkout charge the sale price and show
-- the normal price crossed out (src/lib/sale.ts, NavilleraCharms
-- Js_Folder/products.js). price_aed is never changed, so on 9 Jan every price
-- goes back on its own.
--
--   Dangling Charms (silver and gold)                          16.99 → 12.99
--   Premium Charms (silver and gold), Animals, Cars,
--     Characters, Flags, Sports                                 9.99 → 6.99
--   Classic charms: Plain, Concave, Colored, Gold Outline   1.50–5.00 → 1.50
--   Letter and Number Charms (silver and gold)                  4.50 → 2.99
--
-- (A charm already at or under its sale price, like Plain Silver at 1.50,
-- is left as it is.)
--
-- Safe to run more than once. Run in the Supabase dashboard → SQL Editor →
-- New query → paste → Run.

alter table public.products
  add column if not exists sale_price_aed numeric(10, 2),
  add column if not exists sale_starts_at timestamptz,
  add column if not exists sale_ends_at timestamptz;

update public.products p
set sale_price_aed = s.price,
    sale_starts_at = '2026-12-28 00:00:00+04',
    sale_ends_at   = '2027-01-09 00:00:00+04'
from (values
  ('Dangling Charms', 12.99),
  ('Premium Charms', 6.99), ('Animals', 6.99), ('Cars', 6.99), ('Characters', 6.99), ('Flags', 6.99), ('Sports', 6.99),
  ('Plain Charms', 1.50), ('Concave Charms', 1.50), ('Colored Charms', 1.50), ('Gold Outline Charms', 1.50),
  ('Letter Charms', 2.99), ('Number Charms', 2.99)
) as s(builder_category, price)
where p.builder_category = s.builder_category
  and p.category = 'links'
  and p.price_aed > s.price;

-- Check: every charm on sale, with its normal and sale price
-- select section, name, price_aed, sale_price_aed from public.products where sale_price_aed is not null order by section, name;

-- To end the sale early:
-- update public.products set sale_ends_at = now() where sale_price_aed is not null;
