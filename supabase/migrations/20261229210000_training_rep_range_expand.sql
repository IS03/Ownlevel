-- #994 · EXPAND: optional rep range per routine exercise («8–12»), and its snapshot in each session.
-- Spec: docs/product/specs/training-p2-rep-range-load-step.md, stage 2.
-- The single target (target_reps of each set) stays as it is and is still what a session starts with. No existing row changes: no range.
-- Writers that do not know the range keep it: it lives in routine_exercises, which they update field by field.
-- Read functions keep their output: the server reads the range on its own, only for clients that ask for it.
-- The function changes are exact text patches over the current definitions; each must match exactly once.
alter table public.routine_exercises
  add column if not exists target_reps_min integer,
  add column if not exists target_reps_max integer;
alter table public.routine_exercises drop constraint if exists routine_exercises_reps_range_check;
alter table public.routine_exercises add constraint routine_exercises_reps_range_check check (
  (target_reps_min is null and target_reps_max is null)
  or (target_reps_min is not null and target_reps_max is not null and target_reps_min >= 1 and target_reps_max <= 1000 and target_reps_min <= target_reps_max)
);
alter table public.workout_session_exercises
  add column if not exists target_reps_min_snapshot integer,
  add column if not exists target_reps_max_snapshot integer;
alter table public.workout_session_exercises drop constraint if exists workout_session_exercises_reps_range_check;
alter table public.workout_session_exercises add constraint workout_session_exercises_reps_range_check check (
  (target_reps_min_snapshot is null and target_reps_max_snapshot is null)
  or (target_reps_min_snapshot is not null and target_reps_max_snapshot is not null and target_reps_min_snapshot >= 1 and target_reps_max_snapshot <= 1000 and target_reps_min_snapshot <= target_reps_max_snapshot)
);

create function pg_temp.ownlevel_patch(p_def text, p_old text, p_new text, p_label text) returns text
language plpgsql as $helper$
declare v_count integer := (length(p_def) - length(replace(p_def, p_old, ''))) / nullif(length(p_old), 0);
begin
  if v_count is distinct from 1 then
    raise exception 'rep_range patch %: expected exactly one match, found %', p_label, coalesce(v_count, 0);
  end if;
  return replace(p_def, p_old, p_new);
end
$helper$;

do $do$
declare d text := pg_get_functiondef('public.start_workout_session(uuid,uuid)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$      rest_min_seconds_snapshot, rest_max_seconds_snapshot,
$patch$,
$patch$      rest_min_seconds_snapshot, rest_max_seconds_snapshot,
      target_reps_min_snapshot, target_reps_max_snapshot,
$patch$,
  'public.start_workout_session · snapshot columns');
  d := pg_temp.ownlevel_patch(d,
$patch$      re.rest_min_seconds, re.rest_max_seconds,
$patch$,
$patch$      re.rest_min_seconds, re.rest_max_seconds,
      re.target_reps_min, re.target_reps_max,
$patch$,
  'public.start_workout_session · snapshot values');
  execute d;
end
$do$;

do $do$
declare d text := pg_get_functiondef('public.mobile_start_workout_from_template(uuid,uuid)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$      rest_min_seconds_snapshot, rest_max_seconds_snapshot,
$patch$,
$patch$      rest_min_seconds_snapshot, rest_max_seconds_snapshot,
      target_reps_min_snapshot, target_reps_max_snapshot,
$patch$,
  'public.mobile_start_workout_from_template · snapshot columns');
  d := pg_temp.ownlevel_patch(d,
$patch$      re.rest_min_seconds, re.rest_max_seconds,
$patch$,
$patch$      re.rest_min_seconds, re.rest_max_seconds,
      re.target_reps_min, re.target_reps_max,
$patch$,
  'public.mobile_start_workout_from_template · snapshot values');
  execute d;
end
$do$;

do $do$
declare d text := pg_get_functiondef('public.finish_workout_session(uuid,jsonb)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$          rest_min_seconds, rest_max_seconds, next_adjustment, next_adjustment_note)
$patch$,
$patch$          rest_min_seconds, rest_max_seconds, target_reps_min, target_reps_max, next_adjustment, next_adjustment_note)
$patch$,
  'public.finish_workout_session · addition columns');
  d := pg_temp.ownlevel_patch(d,
$patch$          v_exercise.rest_min_seconds_snapshot, v_exercise.rest_max_seconds_snapshot,
$patch$,
$patch$          v_exercise.rest_min_seconds_snapshot, v_exercise.rest_max_seconds_snapshot,
          v_exercise.target_reps_min_snapshot, v_exercise.target_reps_max_snapshot,
$patch$,
  'public.finish_workout_session · addition values');
  execute d;
end
$do$;

do $do$
declare d text := pg_get_functiondef('ownlevel_private.duplicate_training_routine(uuid,text,text,text,timestamptz,bigint)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$      next_adjustment_note, rest_min_seconds, rest_max_seconds, notes)
$patch$,
$patch$      next_adjustment_note, rest_min_seconds, rest_max_seconds, target_reps_min, target_reps_max, notes)
$patch$,
  'ownlevel_private.duplicate_training_routine · columns');
  d := pg_temp.ownlevel_patch(d,
$patch$v_relation.rest_min_seconds, v_relation.rest_max_seconds, v_relation.notes)
$patch$,
$patch$v_relation.rest_min_seconds, v_relation.rest_max_seconds, v_relation.target_reps_min, v_relation.target_reps_max, v_relation.notes)
$patch$,
  'ownlevel_private.duplicate_training_routine · values');
  execute d;
end
$do$;

do $do$
declare d text := pg_get_functiondef('public.mobile_replace_training_routine_template(uuid,bigint,jsonb)'::regprocedure);
begin
  d := pg_temp.ownlevel_patch(d,
$patch$        'nextAdjustment','nextAdjustmentNote','restMinSeconds','restMaxSeconds','notes','sets'
      ]::text[]))$patch$,
$patch$        'nextAdjustment','nextAdjustmentNote','restMinSeconds','restMaxSeconds','notes','sets','repsRange'
      ]::text[]))$patch$,
  'public.mobile_replace_training_routine_template · allowed keys');
  d := pg_temp.ownlevel_patch(d,
$patch$    v_set_index := 0;
    for v_set in select$patch$,
$patch$    -- repsRange: absent keeps the stored one, null clears it, an object replaces it whole.
    if v_targets ? 'repsRange' and pg_catalog.jsonb_typeof(v_targets -> 'repsRange') <> 'null' then
      if pg_catalog.jsonb_typeof(v_targets -> 'repsRange') <> 'object' then
        raise exception using errcode = '22023', message = 'El rango de repeticiones no es válido.';
      end if;
      if (select count(*) from pg_catalog.jsonb_object_keys(v_targets -> 'repsRange')) <> 2
        or pg_catalog.jsonb_typeof(v_targets #> '{repsRange,min}') is distinct from 'number'
        or pg_catalog.jsonb_typeof(v_targets #> '{repsRange,max}') is distinct from 'number' then
        raise exception using errcode = '22023', message = 'El rango de repeticiones no es válido.';
      end if;
      if (v_targets #>> '{repsRange,min}')::numeric <> trunc((v_targets #>> '{repsRange,min}')::numeric)
        or (v_targets #>> '{repsRange,max}')::numeric <> trunc((v_targets #>> '{repsRange,max}')::numeric)
        or (v_targets #>> '{repsRange,min}')::numeric < 1
        or (v_targets #>> '{repsRange,max}')::numeric > 1000
        or (v_targets #>> '{repsRange,min}')::numeric > (v_targets #>> '{repsRange,max}')::numeric then
        raise exception using errcode = '22023', message = 'El rango de repeticiones no es válido.';
      end if;
    end if;

    v_set_index := 0;
    for v_set in select$patch$,
  'public.mobile_replace_training_routine_template · range check');
  d := pg_temp.ownlevel_patch(d,
$patch$    rest_max_seconds = (item.value #>> '{targets,restMaxSeconds}')::integer,
    notes =$patch$,
$patch$    rest_max_seconds = (item.value #>> '{targets,restMaxSeconds}')::integer,
    target_reps_min = case when item.value -> 'targets' ? 'repsRange'
      then (item.value #>> '{targets,repsRange,min}')::numeric::integer else re.target_reps_min end,
    target_reps_max = case when item.value -> 'targets' ? 'repsRange'
      then (item.value #>> '{targets,repsRange,max}')::numeric::integer else re.target_reps_max end,
    notes =$patch$,
  'public.mobile_replace_training_routine_template · update');
  d := pg_temp.ownlevel_patch(d,
$patch$    next_adjustment_note, rest_min_seconds, rest_max_seconds, notes
  )$patch$,
$patch$    next_adjustment_note, rest_min_seconds, rest_max_seconds, target_reps_min, target_reps_max, notes
  )$patch$,
  'public.mobile_replace_training_routine_template · insert columns');
  d := pg_temp.ownlevel_patch(d,
$patch$    (item.value #>> '{targets,restMaxSeconds}')::integer,
    item.value #>>$patch$,
$patch$    (item.value #>> '{targets,restMaxSeconds}')::integer,
    (item.value #>> '{targets,repsRange,min}')::numeric::integer,
    (item.value #>> '{targets,repsRange,max}')::numeric::integer,
    item.value #>>$patch$,
  'public.mobile_replace_training_routine_template · insert values');
  execute d;
end
$do$;

drop function pg_temp.ownlevel_patch(text, text, text, text);
