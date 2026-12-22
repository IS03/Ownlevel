-- Rollback of F4.2b EXPAND (20261222120000_exercise_favorites_expand.sql).
-- Order: baja de cuenta a su texto anterior, después las RPC, la función privada y la tabla.
-- ATENCIÓN: borrar la tabla pierde los favoritos guardados. Una vez que Mobile los adopte, el rollback
-- recomendado es NO correr este archivo: dejar la tabla y apagar la lectura (el servidor responde
-- favorites: {status: 'unavailable'} y la biblioteca sigue igual).
-- Si se deshacen los dos EXPAND de F4, este va antes que exercise_catalog_links_expand.sql.

begin;

create function pg_temp.ownlevel_patch(p_def text, p_old text, p_new text, p_label text) returns text
language plpgsql as $helper$
declare v_count integer := (length(p_def) - length(replace(p_def, p_old, ''))) / nullif(length(p_old), 0);
begin
  if v_count is distinct from 1 then
    raise exception 'exercise favorites rollback %: expected exactly one match, found %', p_label, coalesce(v_count, 0);
  end if;
  return replace(p_def, p_old, p_new);
end
$helper$;

do $do$
declare d text := pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$  delete from public.exercise_favorites where user_id=u;
$patch$, '', 'delete_account');
  execute d;
end
$do$;

drop function public.mobile_unmark_training_exercise_favorite(text, text);
drop function public.mobile_mark_training_exercise_favorite(text, text);
drop function ownlevel_private.exercise_favorite_target(uuid, text, text);
drop table public.exercise_favorites;
drop function public.exercise_favorites_enforce_owner();

notify pgrst, 'reload schema';

commit;
