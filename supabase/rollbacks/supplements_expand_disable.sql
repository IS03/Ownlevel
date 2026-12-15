-- Rollback conservador de 20261215120000_supplements_expand.sql (F1.1a #774).
-- Desde F1.1b (#776) usar supplements_nutrition_disable.sql: apagado combinado de F1 que también cubre supplement_nutrition_effects.
-- Corta el acceso de clientes a Suplementos sin borrar datos, recibos ni versiones; Nutrición y Entrenar no cambian.
-- Para reactivar: grant execute on function <firma> to authenticated (las mismas siete).
-- Revertir delete_account no hace falta: borrar suplementos de una cuenta que se elimina es correcto aun deshabilitado.
revoke execute on function public.mobile_read_supplements() from authenticated;
revoke execute on function public.mobile_read_supplements_day(date) from authenticated;
revoke execute on function public.mobile_mutate_supplement(jsonb) from authenticated;
revoke execute on function public.mobile_register_supplement_events(jsonb) from authenticated;
revoke execute on function public.mobile_correct_supplement_event(jsonb) from authenticated;
revoke execute on function public.mobile_undo_supplement_operation(jsonb) from authenticated;
revoke execute on function public.mobile_set_supplement_day_context(jsonb) from authenticated;
revoke select on table public.supplements, public.supplement_schedule_versions, public.supplement_slots,
  public.supplement_events, public.supplement_day_contexts from authenticated;
notify pgrst, 'reload schema';
