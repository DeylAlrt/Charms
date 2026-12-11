-- ============================================================
-- Promo codes: a minimum spend, and each customer can use a code only once.
-- Adds MORELOVE10 (10% off from AED 200) and LITTLELOVE5 (5% off from AED 150),
-- both ending as 1 January 2027 starts: the last day is 31 December 2026 (Dubai time),
-- written the way the admin panel's "Last day" saves it.
--
-- Safe to run more than once.
-- ============================================================

alter table public.discount_codes
  add column if not exists min_spend_aed numeric(10, 2) check (min_spend_aed > 0);   -- empty = no minimum

comment on column public.discount_codes.min_spend_aed is
  'AED of items the order needs before the code works. Delivery never counts; free bundle links count as 0. Empty = no minimum.';


-- ============================================================
-- check_discount: now also refuses a code this customer has already used,
-- and says the code's minimum spend (the builder's server compares it with
-- the order, which it prices itself).
-- Returns {ok: true, code, percent_off, min_spend_aed} or {ok: false, message}.
-- Without an email and phone, the per-customer rules aren't checked (e.g. when
-- the code is typed into the cart, before the customer's details are filled in).
-- ============================================================
create or replace function public.check_discount(p_code text, p_email text default null, p_phone text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d public.discount_codes;
  has_customer boolean := coalesce(p_email, '') <> '' or coalesce(p_phone, '') <> '';
begin
  select * into d from public.discount_codes where code = upper(trim(p_code));
  if not found or not d.is_active then
    return jsonb_build_object('ok', false, 'message', 'That code isn''t valid.');
  end if;
  if d.expires_at is not null and d.expires_at <= now() then
    return jsonb_build_object('ok', false, 'message', 'That code has expired.');
  end if;
  if d.max_uses is not null and d.times_used >= d.max_uses then
    return jsonb_build_object('ok', false, 'message', 'That code has been fully used.');
  end if;
  if has_customer and exists (
    select 1 from public.orders o
    where o.discount_code = d.code
      and o.status not in ('cancelled', 'awaiting_payment')
      and (
        (coalesce(p_email, '') <> '' and lower(o.email) = lower(trim(p_email)))
        or (length(public.phone_key(p_phone)) >= 7 and public.phone_key(o.phone) = public.phone_key(p_phone))
      )
  ) then
    return jsonb_build_object('ok', false, 'message', 'You''ve already used this code. Each code works once per customer.');
  end if;
  if d.first_order_only and has_customer and exists (
    select 1 from public.orders o
    where o.status not in ('cancelled', 'awaiting_payment')
      and (
        (coalesce(p_email, '') <> '' and lower(o.email) = lower(trim(p_email)))
        or (length(public.phone_key(p_phone)) >= 7 and public.phone_key(o.phone) = public.phone_key(p_phone))
      )
  ) then
    return jsonb_build_object('ok', false, 'message', 'That code is for your first order only. It looks like you''ve ordered with us before.');
  end if;
  return jsonb_build_object('ok', true, 'code', d.code, 'percent_off', d.percent_off, 'min_spend_aed', d.min_spend_aed);
end;
$$;

-- Still only the builder's server may call it
revoke all on function public.check_discount(text, text, text) from public, anon, authenticated;
grant execute on function public.check_discount(text, text, text) to service_role;


-- ============================================================
-- The "Extra Love from Navillera" codes
-- ============================================================
insert into public.discount_codes (code, percent_off, min_spend_aed, expires_at)
values
  ('MORELOVE10', 10, 200, '2026-12-31 23:59:59+04'),
  ('LITTLELOVE5', 5, 150, '2026-12-31 23:59:59+04')
on conflict (code) do update
  set percent_off = excluded.percent_off,
      min_spend_aed = excluded.min_spend_aed,
      expires_at = excluded.expires_at,
      is_active = true;
