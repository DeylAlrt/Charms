-- Spotify charms: "Spotify Charm Silver" and "Spotify Charm Gold", 12 AED each.
-- They show on the main site's Charms page in Custom Charms, behind the
-- "Spotify Charm" switch (the shop knows them by the section "Spotify Charms").
-- The customer pastes the song's Spotify link; the order carries the song,
-- artist, link and colour (src/lib/spotifyCharm.ts).
--
-- No builder category yet: they are not in the bracelet builder until it sells
-- them. Their photo is the empty frame on the main site.
--
-- Safe to run more than once: a charm that is already there is skipped.
-- Run in the Supabase dashboard → SQL Editor → New query → paste → Run.

insert into public.products (name, category, section, builder_category, kind, metal, price_aed, image_url, sort_order)
select v.name, 'links', 'Spotify Charms', null, 'other', v.metal, 12, v.image_url, v.sort_order
from (values
  ('Spotify Charm Silver', 'silver', 'https://navilleracharms.com/images/spotify-charm/frame-silver.webp', 1),
  ('Spotify Charm Gold',   'gold',   'https://navilleracharms.com/images/spotify-charm/frame-gold.webp',   2)
) as v(name, metal, image_url, sort_order)
where not exists (
  select 1 from public.products p where p.section = 'Spotify Charms' and p.name = v.name
);
