-- ============================================================
-- Products: visitors (the publishable key) may only read them.
--
-- 20261110000000_create_tables.sql already took these rights away; this says
-- it again so the rule is easy to find and re-apply. (Row level security
-- refuses every change too: there is no policy that allows one.)
--
-- Safe to run more than once.
-- ============================================================

revoke insert, update, delete, truncate on public.products from anon, authenticated;
