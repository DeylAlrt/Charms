-- ============================================================
-- Products: a short description, shown in a pre-made bracelet's
-- popup on the main site (collection.html?category=bracelets).
-- Typed in the admin panel; empty = the popup's shared line.
--
-- Visitors can read it like every other product column (they can
-- only read products that are shown on the sites).
--
-- Safe to run more than once.
-- ============================================================

alter table public.products
  add column if not exists description text check (char_length(description) <= 1000);

comment on column public.products.description is
  'A short description for the main site (pre-made bracelets). Empty = a shared line about the bracelet.';
