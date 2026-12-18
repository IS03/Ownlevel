-- Rollback of F4.1 PR 2 (20261217120000_exercise_catalog_links_expand.sql).
-- Order: baja de cuenta a su texto anterior, después las RPC, las funciones privadas y la tabla.
-- ATENCIÓN: borrar la tabla pierde los vínculos guardados. Una vez que Mobile los adopte, el rollback
-- recomendado es NO correr este archivo: dejar la tabla y apagar la lectura (el servidor responde
-- catalogLinks: {status: 'unavailable'} y la biblioteca personal sigue igual). Ver contrato §1.4.

begin;

create function pg_temp.ownlevel_patch(p_def text, p_old text, p_new text, p_label text) returns text
language plpgsql as $helper$
declare v_count integer := (length(p_def) - length(replace(p_def, p_old, ''))) / nullif(length(p_old), 0);
begin
  if v_count is distinct from 1 then
    raise exception 'catalog links rollback %: expected exactly one match, found %', p_label, coalesce(v_count, 0);
  end if;
  return replace(p_def, p_old, p_new);
end
$helper$;

do $do$
declare d text := pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$  delete from public.exercise_catalog_links where user_id=u;
$patch$, '', 'delete_account');
  execute d;
end
$do$;

drop function public.mobile_create_training_exercise_linked(text, jsonb, uuid[], jsonb);
drop function public.mobile_clear_training_exercise_catalog_link(uuid, integer);
drop function public.mobile_set_training_exercise_catalog_link(uuid, text, integer, integer);
drop function ownlevel_private.exercise_catalog_link_state(public.exercise_catalog_links);
drop function ownlevel_private.exercise_catalog_link_json(public.exercise_catalog_links);
drop table public.exercise_catalog_links;
drop function public.exercise_catalog_links_enforce_owner();

notify pgrst, 'reload schema';

commit;
