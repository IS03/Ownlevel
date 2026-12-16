-- Apagado combinado de Suplementos F1 (F1.1a 20261215120000 + F1.1b 20261215180000 + F1.3a 20261216120000), #776 auditoría D3.
-- Decisión de Dirección: la unidad de desactivación es F1 completa; no hay bandera ni rollback parcial de F1.1b.
-- Autocontenido y atómico: una transacción que solo revoca permisos. Sin DROP, sin revertir cuerpos de funciones,
-- sin tocar meal_entries, day_logs, totales, foods ni el ledger mobile_idempotency_keys. Reemplaza, después de F1.1b,
-- a supplements_expand_disable.sql (que solo cubre F1.1a y deja visible supplement_nutrition_effects).
--
-- Alcance:
--   1. EXECUTE de las RPC de F1 para authenticated (anon y public ya no lo tienen): dos lecturas y cinco escrituras de F1.1,
--      más la lectura de historial de F1.3a solo si existe. El mismo archivo sirve antes y después de aplicar 20261216120000.
--   2. SELECT directo de las siete tablas propias (RLS sigue activa; supplement_operation_resources nunca tuvo grants).
-- Efecto: la API v1 de Suplementos responde 503 DATA_UNAVAILABLE (permiso denegado, sin recibo nuevo) y ningún cliente
-- puede leer ni escribir Suplementos. Las comidas creadas por Suplementos siguen siendo meal_entries `manual` comunes:
-- Nutrición las lee, edita y totaliza igual. Los datos de Suplementos quedan intactos para reactivar.
--
-- Orden: aplicar solo después de retirar o pausar el cliente que use Suplementos (F1.2); el SQL no depende del orden de
-- despliegue de la API, que ya trata el permiso denegado como no disponible.
--
-- Reactivación segura (misma transacción, mismo alcance, sin backfill; volver a desplegar la misma API):
--   begin;
--   grant execute on function public.mobile_read_supplements(), public.mobile_read_supplements_day(date),
--     public.mobile_mutate_supplement(jsonb), public.mobile_register_supplement_events(jsonb),
--     public.mobile_correct_supplement_event(jsonb), public.mobile_undo_supplement_operation(jsonb),
--     public.mobile_set_supplement_day_context(jsonb) to authenticated;
--   do $$ begin
--     if to_regprocedure('public.mobile_read_supplement_history(uuid, date, date)') is not null then
--       grant execute on function public.mobile_read_supplement_history(uuid, date, date) to authenticated;
--     end if;
--   end $$;
--   grant select on table public.supplements, public.supplement_schedule_versions, public.supplement_slots,
--     public.supplement_events, public.supplement_day_contexts, public.supplement_nutrition_effects to authenticated;
--   notify pgrst, 'reload schema';
--   commit;
-- Las intenciones que quedaron inciertas durante el apagado se recuperan reenviando la misma clave: si no llegaron a
-- confirmarse no hay recibo y se evalúan contra el estado vigente; si se confirmaron, el replay devuelve su recibo.
begin;
revoke execute on function public.mobile_read_supplements() from authenticated;
revoke execute on function public.mobile_read_supplements_day(date) from authenticated;
revoke execute on function public.mobile_mutate_supplement(jsonb) from authenticated;
revoke execute on function public.mobile_register_supplement_events(jsonb) from authenticated;
revoke execute on function public.mobile_correct_supplement_event(jsonb) from authenticated;
revoke execute on function public.mobile_undo_supplement_operation(jsonb) from authenticated;
revoke execute on function public.mobile_set_supplement_day_context(jsonb) from authenticated;
-- F1.3a: antes de la migración 20261216120000 la función no existe y no hay nada que revocar.
do $$ begin
  if to_regprocedure('public.mobile_read_supplement_history(uuid, date, date)') is not null then
    revoke execute on function public.mobile_read_supplement_history(uuid, date, date) from authenticated;
  end if;
end $$;
revoke select on table public.supplements, public.supplement_schedule_versions, public.supplement_slots,
  public.supplement_events, public.supplement_day_contexts, public.supplement_nutrition_effects,
  public.supplement_operation_resources from authenticated;
notify pgrst, 'reload schema';
commit;
