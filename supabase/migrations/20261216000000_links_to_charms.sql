-- ============================================================
-- "Links" become "Charms", and the photo charms become Custom Charms.
--
--   … Links (and Gold … Links)  →  … Charms (and Gold … Charms)
--   Photo Charms                →  Custom Charms
--   Locket Links                →  Locket Charms (shown as Custom Charms'
--                                  "Locket Charm" switch on both sites)
--   Gold/Silver Keychain Link   →  Gold/Silver Keychain Charm
--
-- Renames the section (main site), the builder category (builder) and the
-- two keychain names. Picture paths (image_path, e.g. "Concave Links/…")
-- are storage folders and stay as they are. Past orders keep the names
-- they were placed with. Both sites still accept the old names in carts
-- that were filled before this ran.
--
-- Run once in the Supabase dashboard → SQL Editor → New query → paste → Run,
-- just before the two sites' new code goes live.
-- ============================================================

begin;

create temporary table renamed (old text primary key, new text not null);
insert into renamed (old, new) values
  ('Photo Charms',        'Custom Charms'),
  ('Locket Links',        'Locket Charms'),
  ('Concave Links',       'Concave Charms'),
  ('Gold Concave Links',  'Gold Concave Charms'),
  ('Letter Links',        'Letter Charms'),
  ('Gold Letter Links',   'Gold Letter Charms'),
  ('Number Links',        'Number Charms'),
  ('Gold Number Links',   'Gold Number Charms'),
  ('Colored Links',       'Colored Charms'),
  ('Gold Colored Links',  'Gold Colored Charms'),
  ('Gold Outline Links',  'Gold Outline Charms'),
  ('Dangling Links',      'Dangling Charms'),
  ('Gold Dangling Links', 'Gold Dangling Charms'),
  ('Twin Chain Links',    'Twin Chain Charms'),
  ('Keychain Links',      'Keychain Charms');

update public.products p set section = r.new from renamed r where p.section = r.old;
update public.products p set builder_category = r.new from renamed r where p.builder_category = r.old;
update public.products set name = regexp_replace(name, 'Keychain Link$', 'Keychain Charm')
  where section = 'Keychain Charms' and name ~ 'Keychain Link$';

drop table renamed;

commit;
