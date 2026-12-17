-- F4.1 PR 2 · EXPAND: vínculo opcional ejercicio propio ↔ referencia del catálogo empaquetado.
-- Contrato: docs/product/specs/f4-1-catalog-contract.md §1. Rollback: supabase/rollbacks/exercise_catalog_links_expand.sql.
-- Aditivo: no cambia exercises, rutinas, sesiones, series, récords ni ninguna respuesta existente.
-- Nada lo lee hasta el ADOPT (lectura opt-in ?catalogLinks=1 de Mobile API v1).
--
-- Invariantes:
-- - Un ejercicio propio apunta a lo sumo a una referencia; varias propias pueden apuntar a la misma.
-- - Vincular, cambiar y desvincular nunca tocan la fila de exercises (ni su updated_at, que es el CAS
--   de mobile_update_training_exercise_identity) ni ningún ID.
-- - Desvincular deja la fila con nulls y sube link_version: la versión es monótona, sin ABA.
-- - La referencia es propia de OWNLEVEL (ol:<slug>), nunca un ID del proveedor.
-- - El cliente solo lee la tabla; las escrituras pasan por las RPC de abajo (SECURITY DEFINER,
--   identidad desde auth.uid(), propiedad explícita, mismo mutex por usuario 412 que la baja de cuenta).

begin;

create table public.exercise_catalog_links (
  exercise_id     uuid primary key references public.exercises(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  catalog_ref     text null,
  catalog_version integer null,
  link_version    integer not null default 1,
  linked_at       timestamptz null,
  updated_at      timestamptz not null default now(),
  constraint exercise_catalog_links_ref_format
    check (catalog_ref is null or catalog_ref ~ '^ol:[a-z0-9][a-z0-9-]{0,79}$'),
  constraint exercise_catalog_links_catalog_version_positive
    check (catalog_version is null or catalog_version > 0),
  constraint exercise_catalog_links_link_version_positive
    check (link_version > 0),
  constraint exercise_catalog_links_ref_version_together
    check ((catalog_ref is null) = (catalog_version is null)),
  constraint exercise_catalog_links_ref_linked_at_together
    check ((catalog_ref is null) = (linked_at is null))
);

comment on table public.exercise_catalog_links is
  'F4.1: enlace opcional de un ejercicio propio a una referencia del catálogo empaquetado (ol:<slug>). Complementa; nunca reemplaza el ID personal.';

create index idx_exercise_catalog_links_user on public.exercise_catalog_links(user_id);
create index idx_exercise_catalog_links_user_ref on public.exercise_catalog_links(user_id, catalog_ref)
  where catalog_ref is not null;

-- El ejercicio enlazado tiene que ser del mismo usuario que la fila (mismo patrón que
-- routine_exercises_enforce_owner y workout_sets_enforce_owner).
create function public.exercise_catalog_links_enforce_owner()
returns trigger language plpgsql set search_path = '' as $$
declare v_exercise_user uuid;
begin
  select e.user_id into v_exercise_user from public.exercises e where e.id = new.exercise_id;
  if v_exercise_user is null then
    raise exception using errcode = '23503', message = 'exercise_id inválido';
  end if;
  if v_exercise_user <> new.user_id then
    raise exception using errcode = '42501', message = 'exercise_catalog_links debe referenciar un ejercicio del mismo usuario';
  end if;
  return new;
end;
$$;

create trigger tr_exercise_catalog_links_owner
before insert or update of exercise_id, user_id on public.exercise_catalog_links
for each row execute function public.exercise_catalog_links_enforce_owner();

alter table public.exercise_catalog_links enable row level security;
revoke all on table public.exercise_catalog_links from public, anon, authenticated;
grant select on table public.exercise_catalog_links to authenticated;

create policy exercise_catalog_links_select_own
on public.exercise_catalog_links
for select to authenticated
using (user_id = (select auth.uid()));

revoke all on function public.exercise_catalog_links_enforce_owner() from public, anon, authenticated;

-- ---------------------------------------------------------------- forma pública de un vínculo

create function ownlevel_private.exercise_catalog_link_json(p_link public.exercise_catalog_links)
returns jsonb language sql immutable set search_path = '' as $$
  select case when p_link.catalog_ref is null then null else jsonb_build_object(
    'exerciseId', p_link.exercise_id,
    'catalogRef', p_link.catalog_ref,
    'catalogVersion', p_link.catalog_version,
    'linkVersion', p_link.link_version,
    'linkedAt', to_char(p_link.linked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  ) end;
$$;

-- Estado actual para respuestas y conflictos: {link, linkVersion}. linkVersion null = nunca tuvo fila.
create function ownlevel_private.exercise_catalog_link_state(p_link public.exercise_catalog_links)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'link', ownlevel_private.exercise_catalog_link_json(p_link),
    'linkVersion', p_link.link_version
  );
$$;

revoke all on function ownlevel_private.exercise_catalog_link_json(public.exercise_catalog_links) from public, anon, authenticated;
revoke all on function ownlevel_private.exercise_catalog_link_state(public.exercise_catalog_links) from public, anon, authenticated;

-- ---------------------------------------------------------------- vincular o cambiar el vínculo

create function public.mobile_set_training_exercise_catalog_link(
  p_exercise_id uuid,
  p_catalog_ref text,
  p_catalog_version integer,
  p_expected_link_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  v_exercise public.exercises%rowtype;
  v_link public.exercise_catalog_links%rowtype;
  v_found boolean;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  if p_exercise_id is null
    or p_catalog_ref is null or p_catalog_ref !~ '^ol:[a-z0-9][a-z0-9-]{0,79}$'
    or p_catalog_version is null or p_catalog_version < 1
    or (p_expected_link_version is not null and p_expected_link_version < 1) then
    raise exception using errcode = '22023', message = 'INVALID_CATALOG_REF: La referencia del catálogo no es válida.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));

  -- FOR SHARE serializa con archivar/editar sin tocar la fila ni su updated_at.
  select * into v_exercise from public.exercises e
  where e.id = p_exercise_id and e.user_id = u
  for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'TRAINING_EXERCISE_NOT_FOUND';
  end if;

  select * into v_link from public.exercise_catalog_links l where l.exercise_id = p_exercise_id for update;
  v_found := found;

  -- Ya está como se pide (reintento tras una respuesta perdida): misma respuesta, sin cambios.
  if v_found and v_link.catalog_ref = p_catalog_ref and v_link.catalog_version = p_catalog_version then
    return ownlevel_private.exercise_catalog_link_state(v_link);
  end if;

  if not v_exercise.is_active then
    raise exception using errcode = 'PT409', message = 'EXERCISE_ARCHIVED';
  end if;

  if (case when v_found then v_link.link_version else null end) is distinct from p_expected_link_version then
    raise exception using errcode = 'PT409', message = 'CATALOG_LINK_CHANGED',
      detail = (case when v_found then ownlevel_private.exercise_catalog_link_state(v_link)
                else jsonb_build_object('link', null, 'linkVersion', null) end)::text;
  end if;

  if v_found then
    update public.exercise_catalog_links l
    set catalog_ref = p_catalog_ref, catalog_version = p_catalog_version,
        linked_at = now(), link_version = l.link_version + 1, updated_at = now()
    where l.exercise_id = p_exercise_id
    returning * into v_link;
  else
    insert into public.exercise_catalog_links(exercise_id, user_id, catalog_ref, catalog_version, link_version, linked_at)
    values (p_exercise_id, u, p_catalog_ref, p_catalog_version, 1, now())
    returning * into v_link;
  end if;
  return ownlevel_private.exercise_catalog_link_state(v_link);
end;
$$;

-- ---------------------------------------------------------------- desvincular

create function public.mobile_clear_training_exercise_catalog_link(
  p_exercise_id uuid,
  p_expected_link_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  v_link public.exercise_catalog_links%rowtype;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  if p_exercise_id is null or (p_expected_link_version is not null and p_expected_link_version < 1) then
    raise exception using errcode = '22023', message = 'El vínculo no es válido.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));

  -- Desvincular está permitido también sobre un archivado.
  perform 1 from public.exercises e where e.id = p_exercise_id and e.user_id = u for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'TRAINING_EXERCISE_NOT_FOUND';
  end if;

  select * into v_link from public.exercise_catalog_links l where l.exercise_id = p_exercise_id for update;
  if not found then
    return jsonb_build_object('link', null, 'linkVersion', null);
  end if;
  -- Ya desvinculado (reintento): misma respuesta.
  if v_link.catalog_ref is null then
    return ownlevel_private.exercise_catalog_link_state(v_link);
  end if;
  if v_link.link_version is distinct from p_expected_link_version then
    raise exception using errcode = 'PT409', message = 'CATALOG_LINK_CHANGED',
      detail = ownlevel_private.exercise_catalog_link_state(v_link)::text;
  end if;

  update public.exercise_catalog_links l
  set catalog_ref = null, catalog_version = null, linked_at = null,
      link_version = l.link_version + 1, updated_at = now()
  where l.exercise_id = p_exercise_id
  returning * into v_link;
  return ownlevel_private.exercise_catalog_link_state(v_link);
end;
$$;

-- ---------------------------------------------------------------- crear desde el catálogo y vincular, atómico

-- Envuelve mobile_create_training_exercise (sin cambiarla: los clientes viejos la siguen usando) con su
-- propio libro de idempotencia. La creación interna usa una clave derivada; todo ocurre en una transacción:
-- si el vínculo falla no queda ejercicio, y un reintento con la misma clave devuelve la misma respuesta.
create function public.mobile_create_training_exercise_linked(
  p_idempotency_key text,
  p_exercise jsonb,
  p_routine_ids uuid[],
  p_catalog_link jsonb
)
returns table (response_status smallint, response_body jsonb, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := (select auth.uid());
  v_operation constant text := 'training.exercise.create_linked.v1';
  v_ref text;
  v_version integer;
  v_routine_ids uuid[];
  v_hash text;
  v_ledger public.mobile_idempotency_keys%rowtype;
  v_inner record;
  v_exercise_id uuid;
  v_existing uuid;
  v_link public.exercise_catalog_links%rowtype;
  v_response jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  -- 100 y no 128: la clave interna lleva el prefijo «catalog-link:».
  if p_idempotency_key is null or char_length(p_idempotency_key) not between 1 and 100
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception using errcode = '22023', message = 'La operación no es válida.';
  end if;
  if p_catalog_link is null or pg_catalog.jsonb_typeof(p_catalog_link) <> 'object'
    or exists (select 1 from pg_catalog.jsonb_object_keys(p_catalog_link) k(key) where k.key not in ('catalogRef', 'catalogVersion'))
    or pg_catalog.jsonb_typeof(p_catalog_link -> 'catalogRef') is distinct from 'string'
    or pg_catalog.jsonb_typeof(p_catalog_link -> 'catalogVersion') is distinct from 'number' then
    raise exception using errcode = '22023', message = 'INVALID_CATALOG_REF: La referencia del catálogo no es válida.';
  end if;
  v_ref := p_catalog_link ->> 'catalogRef';
  if v_ref !~ '^ol:[a-z0-9][a-z0-9-]{0,79}$'
    or (p_catalog_link ->> 'catalogVersion')::numeric <> trunc((p_catalog_link ->> 'catalogVersion')::numeric)
    or (p_catalog_link ->> 'catalogVersion')::numeric not between 1 and 2147483647 then
    raise exception using errcode = '22023', message = 'INVALID_CATALOG_REF: La referencia del catálogo no es válida.';
  end if;
  v_version := (p_catalog_link ->> 'catalogVersion')::integer;

  select coalesce(array_agg(distinct item order by item), '{}'::uuid[]) into v_routine_ids
  from unnest(coalesce(p_routine_ids, '{}'::uuid[])) item;
  v_hash := encode(extensions.digest(convert_to(jsonb_build_object(
    'exercise', p_exercise, 'routineIds', to_jsonb(v_routine_ids),
    'catalogLink', jsonb_build_object('catalogRef', v_ref, 'catalogVersion', v_version))::text, 'UTF8'), 'sha256'), 'hex');

  -- Mismo orden que todo escritor de producto y la baja de cuenta: mutex 412 -> libro -> filas.
  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));
  insert into public.mobile_idempotency_keys(user_id, operation, idempotency_key, request_hash, expires_at)
  values (u, v_operation, p_idempotency_key, v_hash, now() + interval '30 days')
  on conflict (user_id, operation, idempotency_key) do nothing;
  select * into v_ledger from public.mobile_idempotency_keys
  where user_id = u and operation = v_operation and idempotency_key = p_idempotency_key
  for update;
  if v_ledger.request_hash <> v_hash then
    raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_KEY_REUSED';
  end if;
  if v_ledger.state = 'completed' then
    return query select v_ledger.response_status, v_ledger.response_body, true;
    return;
  end if;

  begin
    select * into v_inner
    from public.mobile_create_training_exercise('catalog-link:' || p_idempotency_key, p_exercise, v_routine_ids);
  exception when unique_violation then
    select e.id into v_existing from public.exercises e
    where e.user_id = u and lower(e.nombre) = lower(public.normalize_name(p_exercise ->> 'name'));
    raise exception using errcode = 'PT409', message = 'EXERCISE_NAME_TAKEN',
      detail = jsonb_build_object('existingExerciseId', v_existing)::text;
  end;

  v_exercise_id := (v_inner.response_body -> 'exercise' ->> 'id')::uuid;
  insert into public.exercise_catalog_links(exercise_id, user_id, catalog_ref, catalog_version, link_version, linked_at)
  values (v_exercise_id, u, v_ref, v_version, 1, now())
  returning * into v_link;

  v_response := v_inner.response_body || jsonb_build_object('catalogLink', ownlevel_private.exercise_catalog_link_json(v_link));
  update public.mobile_idempotency_keys
  set state = 'completed', response_status = 201, response_body = v_response,
      resource_type = 'exercise', resource_id = v_exercise_id, completed_at = now()
  where user_id = u and operation = v_operation and idempotency_key = p_idempotency_key;
  return query select 201::smallint, v_response, false;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.mobile_set_training_exercise_catalog_link(uuid,text,integer,integer)',
    'public.mobile_clear_training_exercise_catalog_link(uuid,integer)',
    'public.mobile_create_training_exercise_linked(text,jsonb,uuid[],jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- baja de cuenta: vínculos antes que ejercicios

-- Parche exacto de la definición vigente (20261215120000_supplements_expand.sql): una sola línea nueva.
-- El FK on delete cascade es la red de seguridad; el borrado explícito deja el orden a la vista.
create function pg_temp.ownlevel_patch(p_def text, p_old text, p_new text, p_label text) returns text
language plpgsql as $helper$
declare v_count integer := (length(p_def) - length(replace(p_def, p_old, ''))) / nullif(length(p_old), 0);
begin
  if v_count is distinct from 1 then
    raise exception 'catalog links patch %: expected exactly one match, found %', p_label, coalesce(v_count, 0);
  end if;
  return replace(p_def, p_old, p_new);
end
$helper$;

do $do$
declare d text := pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$  delete from public.exercises where user_id=u;$patch$,
$patch$  delete from public.exercise_catalog_links where user_id=u;
  delete from public.exercises where user_id=u;$patch$,
    'delete_account');
  execute d;
end
$do$;

notify pgrst, 'reload schema';

commit;
