-- ============================================================
-- Necklaces on the main site (collection.html?category=necklaces).
--
--   1. "necklaces" becomes a collection page products can be on.
--   2. Products get sold_out_options: which of the necklace's chains,
--      flowers and letters are sold out, e.g.
--      { "chain": ["cable"], "flower": [], "letter": ["Q", "X"] }
--      (switched in the admin panel; src/lib/necklace.ts).
--   3. The Necklace itself: 49.99 AED for any chain, flower and letter.
--      Its pictures are in the main site's files (images/necklace/).
--
-- Visitors can read the new column like every other product column (they
-- can only read products that are shown on the sites).
--
-- Run in the Supabase dashboard → SQL Editor → New query → paste → Run,
-- before the two sites' new code goes live. Safe to run more than once.
-- ============================================================

-- The old list of pages (whatever its rule is called), then the new one
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.products'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%category%'
  loop
    execute format('alter table public.products drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.products add constraint products_category_check
  check (category in ('links', 'bracelets', 'necklaces', 'watch', 'keychain'));

alter table public.products
  add column if not exists sold_out_options jsonb not null default '{}'::jsonb
  check (jsonb_typeof(sold_out_options) = 'object');

comment on column public.products.sold_out_options is
  'The necklace''s sold out choices, e.g. {"chain": ["cable"], "letter": ["Q"]}. Empty = everything in stock.';

insert into public.products (name, category, section, builder_category, kind, price_aed, image_url, sort_order)
select 'Necklace', 'necklaces', 'Necklaces', null, 'other', 49.99,
       'https://navilleracharms.com/images/necklace/necklace-1-thumb.webp', 1
where not exists (select 1 from public.products where category = 'necklaces');
