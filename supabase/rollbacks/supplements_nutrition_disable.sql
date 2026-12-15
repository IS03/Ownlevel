-- Rollback conservador de 20261215180000_supplements_nutrition_expand.sql (F1.1b #776).
-- Corta la lectura de efectos nutricionales y, junto con supplements_expand_disable.sql (revoca las RPC), deshabilita
-- Suplementos sin borrar nada. Las comidas creadas son meal_entries `manual` comunes: siguen en Nutrición y sus totales.
-- No se revierte la configuración por versión: columnas nulas por defecto, invisibles para clientes F1.1a.
revoke select on table public.supplement_nutrition_effects from authenticated;
notify pgrst, 'reload schema';
