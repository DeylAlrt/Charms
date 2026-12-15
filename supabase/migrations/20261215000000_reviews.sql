-- ============================================================
-- Customer reviews: a short looping video or a photo, their words, their
-- profile picture and the bracelet they're wearing, shown on the main
-- site's homepage (NavilleraCharms/Js_Folder/reviews.js).
--
-- Only the admin panel adds them (the builder's server, secret key):
-- customers can't post, so there's nothing to troll. Visitors (the
-- publishable key) can only read the reviews that are switched on.
--
-- Files live in the public "reviews" bucket:
--   videos/<random>.mp4|webm|mov   the clip (at most 50 MB)
--   posters/<random>.jpg           its first frame, shown while it loads
--   photos/<random>.jpg            a photo instead of a clip
--   avatars/<random>.jpg           the customer's profile picture
-- (the admin panel turns every picture into a JPEG before uploading it)
--
-- Run once in the Supabase dashboard → SQL Editor → New query → paste → Run.
-- ============================================================

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  quote text check (quote is null or char_length(quote) <= 300),
  video_path text,
  poster_path text,
  photo_path text,
  avatar_path text,
  -- The bracelet they're wearing: a pre-made bracelet's name, or 'Customized Bracelet'
  wearing text check (wearing is null or char_length(wearing) between 1 and 80),
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  -- A review is a video or a photo (not both), words, or both
  check (video_path is null or photo_path is null),
  check (video_path is not null or photo_path is not null or quote is not null)
);

comment on table public.reviews is 'Customer reviews on the homepage. Added in the admin panel (Reviews).';

alter table public.reviews enable row level security;

revoke insert, update, delete, truncate on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

create policy "Visitors read the reviews that are shown"
  on public.reviews for select to anon, authenticated
  using (is_visible);

-- The public bucket for the clips and their first frames
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg'])
on conflict (id) do nothing;
