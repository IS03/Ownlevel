-- Rollback de 20261229220000_nutrition_recipe_from_meals_expand.sql. No toca datos: las recetas creadas son comidas guardadas
-- compuestas comunes y los recibos quedan en el ledger. La API responde 503 y la app avisa que no sabe si se guardó.
begin;
drop function if exists public.mobile_create_recipe_from_meals(jsonb);
notify pgrst, 'reload schema';
commit;
