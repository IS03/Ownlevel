-- Rollback of 20261224230000_training_records_unregistered_variant_expand.sql. No data is touched; v3 is not affected.
-- The server falls back to the paged read (PGRST202).
begin;
drop function if exists public.mobile_read_training_records_v4(date);
commit;
