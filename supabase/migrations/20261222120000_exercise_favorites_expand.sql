-- F4.2b · EXPAND: favoritos de ejercicios propios y de referencias del catálogo empaquetado (contrato A).
-- Contrato: docs/product/specs/f4-2b-favorites-contract.md. Rollback: supabase/rollbacks/exercise_favorites_expand.sql.
-- Aditivo: no cambia exercises, vínculos, rutinas, sesiones, series, récords ni ninguna respuesta existente.
-- Nada lo lee hasta el ADOPT (lectura opt-in ?favorites=1 de Mobile API v1).
--
-- Invariantes:
-- - Un favorito apunta a un ejercicio propio O a una referencia del catálogo (ol:<slug>), nunca a los dos.
-- - Los dos espacios son independientes: vincular o desvincular no copia ni borra favoritos.
-- - Marcar y desmarcar son idempotentes por estado (sin versión): repetir da la misma respuesta.
-- - Nunca se toca la fila de exercises (ni su updated_at, que es el CAS de la edición de identidad) ni un ID.
-- - Archivar conserva el favorito; borrar la fila física del ejercicio lo arrastra en cascada.
-- - El cliente solo lee la tabla; las escrituras pasan por las RPC de abajo (SECURITY DEFINER, identidad
--   desde auth.uid(), propiedad explícita, mismo mutex por usuario 412 que la baja de cuenta).

begin;

create table public.exercise_favorites (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  target_kind text not null,
  exercise_id uuid null references public.exercises(id) on delete cascade,
  catalog_ref text null,
  created_at  timestamptz not null default now(),
  constraint exercise_favorites_target_kind
    check (target_kind in ('personal', 'catalog')),
  constraint exercise_favorites_target_exclusive
    check (case target_kind
      when 'personal' then exercise_id is not null and catalog_ref is null
      when 'catalog' then catalog_ref is not null and exercise_id is null
      else false end),
  constraint exercise_favorites_ref_format
    check (catalog_ref is null or catalog_ref ~ '^ol:[a-z0-9][a-z0-9-]{0,79}$')
);

comment on table public.exercise_favorites is
  'F4.2b: favoritos por usuario, de ejercicios propios (exercise_id) o de referencias del catálogo empaquetado (catalog_ref ol:<slug>). Espacios separados.';

create unique index uniq_exercise_favorites_user_exercise on public.exercise_favorites(user_id, exercise_id)
  where exercise_id is not null;
create unique index uniq_exercise_favorites_user_ref on public.exercise_favorites(user_id, catalog_ref)
  where catalog_ref is not null;
-- Para la cascada al borrar un ejercicio (los únicos empiezan por user_id).
create index idx_exercise_favorites_exercise on public.exercise_favorites(exercise_id)
  where exercise_id is not null;

-- El ejercicio marcado tiene que ser del mismo usuario que la fila (patrón de exercise_catalog_links_enforce_owner).
create function public.exercise_favorites_enforce_owner()
returns trigger language plpgsql set search_path = '' as $$
declare v_exercise_user uuid;
begin
  if new.exercise_id is null then return new; end if;
  select e.user_id into v_exercise_user from public.exercises e where e.id = new.exercise_id;
  if v_exercise_user is null then
    raise exception using errcode = '23503', message = 'exercise_id inválido';
  end if;
  if v_exercise_user <> new.user_id then
    raise exception using errcode = '42501', message = 'exercise_favorites debe referenciar un ejercicio del mismo usuario';
  end if;
  return new;
end;
$$;

create trigger tr_exercise_favorites_owner
before insert or update of exercise_id, user_id on public.exercise_favorites
for each row execute function public.exercise_favorites_enforce_owner();

alter table public.exercise_favorites enable row level security;
revoke all on table public.exercise_favorites from public, anon, authenticated;
grant select on table public.exercise_favorites to authenticated;

create policy exercise_favorites_select_own
on public.exercise_favorites
for select to authenticated
using (user_id = (select auth.uid()));

revoke all on function public.exercise_favorites_enforce_owner() from public, anon, authenticated;

-- ---------------------------------------------------------------- validación común

-- Devuelve el uuid del ejercicio propio (personal) o null (catálogo); falla con 22023 si el destino está mal
-- formado y con P0002 si el ejercicio no existe o es ajeno.
create function ownlevel_private.exercise_favorite_target(p_user uuid, p_kind text, p_id text)
returns uuid language plpgsql set search_path = '' as $$
declare v_exercise uuid;
begin
  if p_kind = 'catalog' and p_id ~ '^ol:[a-z0-9][a-z0-9-]{0,79}$' then
    return null;
  end if;
  if p_kind is distinct from 'personal' or p_id is null
    or p_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'INVALID_FAVORITE: El favorito no es válido.';
  end if;
  -- FOR SHARE serializa con archivar, editar y borrar sin tocar la fila ni su updated_at.
  select e.id into v_exercise from public.exercises e
  where e.id = p_id::uuid and e.user_id = p_user
  for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'TRAINING_EXERCISE_NOT_FOUND';
  end if;
  return v_exercise;
end;
$$;

revoke all on function ownlevel_private.exercise_favorite_target(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- marcar

create function public.mobile_mark_training_exercise_favorite(p_kind text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  v_exercise uuid;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));
  v_exercise := ownlevel_private.exercise_favorite_target(u, p_kind, p_id);
  -- Ya marcado (reintento): misma respuesta y la fila original, con su created_at.
  if p_kind = 'personal' then
    insert into public.exercise_favorites(user_id, target_kind, exercise_id)
    values (u, 'personal', v_exercise)
    on conflict (user_id, exercise_id) where exercise_id is not null do nothing;
    return jsonb_build_object('kind', 'personal', 'id', v_exercise, 'favorite', true);
  end if;
  insert into public.exercise_favorites(user_id, target_kind, catalog_ref)
  values (u, 'catalog', p_id)
  on conflict (user_id, catalog_ref) where catalog_ref is not null do nothing;
  return jsonb_build_object('kind', 'catalog', 'id', p_id, 'favorite', true);
end;
$$;

-- ---------------------------------------------------------------- desmarcar

create function public.mobile_unmark_training_exercise_favorite(p_kind text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  v_exercise uuid;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));
  v_exercise := ownlevel_private.exercise_favorite_target(u, p_kind, p_id);
  if p_kind = 'personal' then
    delete from public.exercise_favorites f where f.user_id = u and f.exercise_id = v_exercise;
    return jsonb_build_object('kind', 'personal', 'id', v_exercise, 'favorite', false);
  end if;
  delete from public.exercise_favorites f where f.user_id = u and f.catalog_ref = p_id;
  return jsonb_build_object('kind', 'catalog', 'id', p_id, 'favorite', false);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.mobile_mark_training_exercise_favorite(text,text)',
    'public.mobile_unmark_training_exercise_favorite(text,text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- baja de cuenta: favoritos antes que ejercicios

-- Parche exacto de la definición vigente (20261217120000_exercise_catalog_links_expand.sql): una sola línea nueva.
-- Los FK on delete cascade son la red de seguridad; el borrado explícito deja el orden a la vista.
create function pg_temp.ownlevel_patch(p_def text, p_old text, p_new text, p_label text) returns text
language plpgsql as $helper$
declare v_count integer := (length(p_def) - length(replace(p_def, p_old, ''))) / nullif(length(p_old), 0);
begin
  if v_count is distinct from 1 then
    raise exception 'exercise favorites patch %: expected exactly one match, found %', p_label, coalesce(v_count, 0);
  end if;
  return replace(p_def, p_old, p_new);
end
$helper$;

do $do$
declare d text := pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$  delete from public.exercise_catalog_links where user_id=u;
  delete from public.exercises where user_id=u;$patch$,
$patch$  delete from public.exercise_favorites where user_id=u;
  delete from public.exercise_catalog_links where user_id=u;
  delete from public.exercises where user_id=u;$patch$,
    'delete_account');
  execute d;
end
$do$;

notify pgrst, 'reload schema';

commit;
