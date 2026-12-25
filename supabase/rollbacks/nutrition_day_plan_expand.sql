-- Rollback de 20261225010000_nutrition_day_plan_expand.sql.
-- Las comidas creadas con «Lo comí» son meal_entries comunes y quedan. Los recibos quedan en el ledger. Lo previsto sin comer SE PIERDE:
-- si ya hay filas, exportarlas antes. Conviene desplegar primero sin las rutas; mientras tanto la API responde 503 y la app no muestra previstos.
begin;
drop function if exists public.mobile_undo_planned_meals(jsonb);
drop function if exists public.mobile_eat_planned_meal(jsonb);
drop function if exists public.mobile_change_planned_meal(jsonb);
drop function if exists public.mobile_plan_meals(jsonb);
drop function if exists public.mobile_read_planned_meals(date);
drop function if exists ownlevel_private.plan_freeze(jsonb);
drop function if exists ownlevel_private.plan_current_source(uuid, jsonb);
drop function if exists ownlevel_private.plan_option_version(uuid, text, uuid);
drop function if exists ownlevel_private.plan_description(public.planned_meals, numeric);
drop function if exists ownlevel_private.plan_values(public.planned_meals, numeric);
drop function if exists ownlevel_private.plan_label(jsonb);
drop function if exists ownlevel_private.plan_quantity(jsonb);
drop function if exists ownlevel_private.plan_user();
drop table if exists public.planned_meals;
notify pgrst, 'reload schema';
commit;
