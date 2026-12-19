-- ============================================================
-- Pop-ups: where and when the shop has a stall, shown on the main
-- site's Pop-ups page (NavilleraCharms/popups.html) and as a "Next
-- pop-up" strip on its homepage (NavilleraCharms/Js_Folder/popups.js).
--
-- Only the admin panel adds and changes them (admin → Pop-ups, the
-- builder's server with the secret key). Visitors (the publishable key)
-- can only read the ones that haven't ended yet: a pop-up leaves the
-- site the day after its last day (UAE time), and stays in the admin.
--
-- A pop-up runs from starts_on to ends_on (the same day for a one-day
-- pop-up), opening and closing at the same times each day. It can also have:
--   event_name  its own name ("Spot Camp 2026"), shown big on its sticker on
--               the calendar with the place under it (empty = the place)
--   map_url     a Google Maps link to the place (Share → Copy link), opened
--               by "Get directions" (empty = a search for the place and
--               address). Only Google Maps links are accepted.
--   photo_path  one photo of the place, in the public "popups" bucket as
--               photos/<random>.jpg (the admin panel makes every picture a
--               JPEG and uploads it there; only its server can add or remove)
--
-- Run once in the Supabase dashboard → SQL Editor → New query → paste → Run,
-- before the two sites' new code goes live. Safe to run more than once.
-- ============================================================

create table if not exists public.popups (
  id uuid primary key default gen_random_uuid(),
  place text not null check (char_length(place) between 1 and 80),
  address text not null check (char_length(address) between 1 and 200),
  starts_on date not null,
  ends_on date not null,
  opens_at time not null,
  closes_at time not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 60),
  check (closes_at > opens_at)
);

comment on table public.popups is 'Pop-up stalls on the main site''s Pop-ups page. Added in the admin panel (Pop-ups).';

-- The optional extras (see above). Added this way so running this file again
-- also adds any that a table made earlier doesn't have yet.
alter table public.popups add column if not exists event_name text check (event_name is null or char_length(event_name) between 1 and 80);
alter table public.popups add column if not exists map_url text check (map_url is null or (char_length(map_url) <= 500 and map_url ~ '^https://((www\.)?google\.[a-z.]{2,7}/maps|maps\.google\.[a-z.]{2,7}/|maps\.app\.goo\.gl/|goo\.gl/maps/)'));
alter table public.popups add column if not exists photo_path text check (photo_path is null or photo_path ~ '^photos/[0-9a-f-]{36}\.jpg$');

create index if not exists popups_ends_on on public.popups (ends_on);

alter table public.popups enable row level security;

revoke insert, update, delete, truncate on public.popups from anon, authenticated;
grant select on public.popups to anon, authenticated;

drop policy if exists "Visitors read the pop-ups that haven't ended" on public.popups;
create policy "Visitors read the pop-ups that haven't ended"
  on public.popups for select to anon, authenticated
  -- A day's grace, so visitors in time zones behind the UAE still see today's
  using (ends_on >= (now() at time zone 'Asia/Dubai')::date - 1);

-- The public bucket for the photos (JPEGs up to 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('popups', 'popups', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
