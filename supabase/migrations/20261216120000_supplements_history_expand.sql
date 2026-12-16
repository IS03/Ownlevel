-- F1.3a Suplementos: lectura de historial por período (#787). Spec: docs/product/specs/supplements.md §14.22.
-- EXPAND mínimo y solo de lectura: una función nueva, sin tablas, columnas, triggers ni cambios en las existentes.
-- Entrega HECHOS crudos (versiones con sus tomas, eventos no anulados y contexto efectivo por fecha) en una sola
-- llamada; la derivación (estados, elegibilidad, métricas) es la función pura compartida de TypeScript
-- (src/lib/supplements/), la misma que usa la lectura por día. No duplica reglas en SQL.
-- Sin service_role: la identidad sale de auth.uid() y toda fila se filtra por dueño. No toma locks de escritura.
-- Rollback/apagado: supabase/rollbacks/supplements_nutrition_disable.sql (apagado de F1 completa) revoca esta función.

create function public.mobile_read_supplement_history(p_supplement uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '8s' as $$
declare
  u uuid := (select auth.uid());
  s public.supplements;
  today date := ownlevel_private.supp_today();
  last_day date;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  if p_supplement is null or p_from is null or p_to is null
     or p_from < date '2000-01-01' or p_to > date '2100-12-31' or p_from > p_to then
    raise exception using errcode = '22023', message = 'INVALID_RANGE';
  end if;
  -- Máximo 366 días civiles inclusive.
  if p_to - p_from > 365 then raise exception using errcode = '22023', message = 'RANGE_TOO_LONG'; end if;
  select * into s from public.supplements where id = p_supplement and user_id = u;
  -- Ajeno, inexistente o eliminado: indistinguibles (404), nunca se revela otra fila.
  if not found then raise exception using errcode = 'PT404', message = 'NOT_FOUND'; end if;

  -- Los días que todavía no llegaron no existen: ni consumo ni obligaciones. `through` = último día leído (null si todo es futuro).
  last_day := least(p_to, today);
  if p_from > last_day then
    return jsonb_build_object('today', today, 'from', p_from, 'to', p_to, 'through', null,
      'supplement', jsonb_build_object('id', s.id, 'name', s.name, 'iconKey', s.icon_key, 'sortOrder', s.sort_order,
        'archivedAt', s.archived_at, 'updatedAt', s.updated_at),
      'versions', '[]'::jsonb, 'events', '[]'::jsonb, 'contexts', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'today', today, 'from', p_from, 'to', p_to, 'through', last_day,
    'supplement', jsonb_build_object('id', s.id, 'name', s.name, 'iconKey', s.icon_key, 'sortOrder', s.sort_order,
      'archivedAt', s.archived_at, 'updatedAt', s.updated_at),
    -- Versiones que se solapan con [from, through]: la pauta de CADA fecha, no la configuración actual. Un rango vacío
    -- (effective_to = effective_from) no rigió ningún día: solo guarda la configuración de un archivado y no es historia.
    'versions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'effectiveFrom', v.effective_from, 'effectiveTo', v.effective_to,
        'frequency', v.frequency, 'weekdays', v.weekdays, 'unit', v.unit, 'customUnitLabel', v.custom_unit_label,
        'equivalence', case when v.equivalence_quantity is null then null
          else jsonb_build_object('quantity', trim_scale(v.equivalence_quantity), 'unit', v.equivalence_unit) end,
        'slots', (select coalesce(jsonb_agg(jsonb_build_object('slotKey', sl.slot_key, 'moment', sl.moment,
            'localTime', to_char(sl.local_time, 'HH24:MI'), 'dose', trim_scale(sl.dose), 'position', sl.position)
            order by sl.position), '[]'::jsonb)
          from public.supplement_slots sl where sl.schedule_version_id = v.id and sl.user_id = u)
      ) order by v.effective_from), '[]'::jsonb)
      from public.supplement_schedule_versions v
     where v.user_id = u and v.supplement_id = s.id
       and (v.effective_to is null or v.effective_to > v.effective_from)
       and v.effective_from <= last_day and (v.effective_to is null or v.effective_to > p_from)),
    -- Solo hechos vigentes (no anulados). Sin efecto nutricional ni comida: no hacen falta para métricas.
    'events', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'supplementId', e.supplement_id, 'date', e.log_date, 'kind', e.kind,
        'slotKey', e.slot_key, 'scheduleVersionId', e.schedule_version_id, 'quantity', trim_scale(e.quantity),
        'unit', e.unit, 'customUnitLabel', e.custom_unit_label, 'declaredTime', to_char(e.declared_time, 'HH24:MI'),
        'timeSource', e.time_source, 'context', jsonb_build_object('value', e.context_value, 'source', e.context_source),
        'operationId', e.operation_id, 'voidedAt', e.voided_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at)
        order by e.log_date, e.created_at, e.id), '[]'::jsonb)
      from public.supplement_events e
     where e.user_id = u and e.supplement_id = s.id and e.log_date between p_from and last_day and e.voided_at is null),
    -- Contexto efectivo (sesión > manual > Nutrición) solo de las fechas que tienen evidencia; el resto es desconocido.
    'contexts', (select coalesce(jsonb_agg(jsonb_build_object('date', d.day, 'value', c.ctx->>'value', 'source', c.ctx->>'source')
        order by d.day), '[]'::jsonb)
      from generate_series(p_from, last_day, interval '1 day') as g(ts)
      cross join lateral (select g.ts::date as day) d
      cross join lateral (select ownlevel_private.supp_context(u, d.day) as ctx) c
     where c.ctx->>'value' is not null)
  );
end $$;

revoke all on function public.mobile_read_supplement_history(uuid, date, date) from public, anon;
grant execute on function public.mobile_read_supplement_history(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';
