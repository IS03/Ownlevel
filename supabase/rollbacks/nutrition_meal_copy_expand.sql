-- Rollback de 20261224234500_nutrition_meal_copy_expand.sql. No toca datos: las comidas copiadas son meal_entries comunes y
-- los recibos quedan en el ledger. La API responde 503 y la app avisa que no se copió; conviene desplegar antes sin la ruta.
begin;
drop function if exists public.mobile_undo_meal_copy(jsonb);
drop function if exists public.mobile_copy_meals(jsonb);
notify pgrst, 'reload schema';
commit;
