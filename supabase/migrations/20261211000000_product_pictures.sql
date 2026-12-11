-- Navillera: product pictures live in Supabase Storage instead of the builder's code.
-- Run once in the Supabase dashboard → SQL Editor → New query → paste → Run.
--
-- Every product photo is kept in the public "charms" bucket, three ways:
--   photos/<path>.webp   the photo, at most 1200 px (main site, order emails)
--   thumbs/<path>.webp   a 256 px square (charm lists, carts, My Orders)
--   strip/<path>.webp    the bracelet picture: the link a set width, with what hangs from it
--                        (twin chains: strip/<path>__a.webp and __b.webp, one per half)
-- <path> is the product's image_path without its extension, e.g. "Concave Links/Concave_Silver_Links (1)".
-- Only the builder's server (secret key) can add or change pictures; anyone can view them.


-- Where the link sits in the bracelet picture, so the builder can line charms up (made with the pictures)
alter table public.products add column picture jsonb;

comment on column public.products.picture is 'Internal: measurements of the bracelet picture, made automatically when the photo is uploaded.';


-- The public bucket for the pictures
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('charms', 'charms', true, 10485760, array['image/webp', 'image/png', 'image/jpeg']);
