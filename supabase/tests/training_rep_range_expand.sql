-- Rollback-only regression for #994 training_rep_range_expand. Synthetic users, routine and exercises only.
begin;
insert into auth.users(id,email) values ('99400000-0000-4000-8000-000000000001','rep-range@example.invalid'),('99400000-0000-4000-8000-000000000002','rep-range-other@example.invalid');
select set_config('request.jwt.claims','{"sub":"99400000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
create function pg_temp.range_of(p_routine uuid) returns text language sql as $$
  select string_agg(coalesce(target_reps_min::text,'-') || '/' || coalesce(target_reps_max::text,'-'), ' ' order by exercise_order) from public.routine_exercises where routine_id = p_routine $$;
create function pg_temp.save(p_routine uuid, p_items jsonb) returns jsonb language sql as $$
  select public.mobile_replace_training_routine_template(p_routine, (select template_version from public.routines where id = p_routine), p_items) $$;
do $$
declare
  v_day uuid; v_ex uuid; v_ex2 uuid; v_routine uuid; v_re uuid; v_session uuid; v_se public.workout_session_exercises; v_copy uuid;
  v_plain jsonb; v_ranged jsonb; v_bad jsonb; v_detail jsonb; v_text text; v_sets text;
begin
  insert into public.day_logs(user_id, log_date) values (auth.uid(), '2026-12-29') returning id into v_day;
  insert into public.exercises(user_id, nombre, weight_mode) values (auth.uid(), 'PRESS TEST', 'Peso total') returning id into v_ex;
  insert into public.exercises(user_id, nombre, weight_mode) values (auth.uid(), 'REMO TEST', 'Peso total') returning id into v_ex2;
  insert into public.routines(user_id, nombre) values (auth.uid(), 'RUTINA TEST') returning id into v_routine;
  insert into public.routine_exercises(routine_id, exercise_id, exercise_order) values (v_routine, v_ex, 1) returning id into v_re;
  if pg_temp.range_of(v_routine) <> '-/-' then raise exception 'a new relation has no range'; end if;

  v_plain := jsonb_build_array(jsonb_build_object('routineExerciseId', v_re, 'exerciseId', v_ex, 'targets', jsonb_build_object(
    'nextAdjustment', 'maintain', 'nextAdjustmentNote', null, 'restMinSeconds', 60, 'restMaxSeconds', 90, 'notes', null,
    'sets', jsonb_build_array(jsonb_build_object('setNumber', 1, 'targetReps', 9, 'targetWeightKg', 60, 'targetRir', null, 'notes', null)))));
  v_ranged := jsonb_set(v_plain, '{0,targets,repsRange}', '{"min":8,"max":12}');

  -- With a range it is stored; the detail function keeps the exact output installed parsers validate.
  v_detail := pg_temp.save(v_routine, v_ranged);
  if pg_temp.range_of(v_routine) <> '8/12' then raise exception 'stores: %', pg_temp.range_of(v_routine); end if;
  if v_detail::text like '%repsRange%' then raise exception 'the detail output changed'; end if;

  -- An installed app saves without it, twice, and the Web editor saves the exercise: the range stays.
  perform pg_temp.save(v_routine, v_plain); perform pg_temp.save(v_routine, v_plain);
  perform public.save_routine_exercise(v_re, jsonb_build_object('next_adjustment', 'maintain', 'sets', jsonb_build_array(
    jsonb_build_object('set_number', 1, 'target_reps', 9, 'target_weight_kg', 60, 'target_rir', null, 'notes', null))));
  if pg_temp.range_of(v_routine) <> '8/12' then raise exception 'old clients keep it: %', pg_temp.range_of(v_routine); end if;

  -- Invalid ranges are rejected and nothing is written.
  foreach v_bad in array array['{"min":12,"max":8}','{"min":0,"max":8}','{"min":8,"max":1001}','{"min":8.5,"max":12}','{"min":8}','{"min":null,"max":12}','{"min":8,"max":12,"x":1}','"8-12"','[8,12]','{"min":"8","max":12}']::jsonb[]
  loop
    begin
      perform pg_temp.save(v_routine, jsonb_set(v_plain, '{0,targets,repsRange}', v_bad));
      raise exception 'accepted %', v_bad;
    exception when sqlstate '22023' then null;
    end;
  end loop;
  begin
    update public.routine_exercises set target_reps_max = null where id = v_re; raise exception 'half a range';
  exception when check_violation then null;
  end;
  if pg_temp.range_of(v_routine) <> '8/12' then raise exception 'a rejected range wrote something'; end if;

  -- Both ways of starting take the snapshot and still load the single target, never an end of the range.
  for v_text in select unnest(array['web','mobile']) loop
    if v_text = 'web' then v_session := public.start_workout_session(v_day, v_routine);
    else v_session := public.mobile_start_workout_from_template(v_day, v_routine); end if;
    select * into v_se from public.workout_session_exercises where workout_session_id = v_session;
    if (v_se.target_reps_min_snapshot, v_se.target_reps_max_snapshot) is distinct from (8, 12) then raise exception '% start snapshot', v_text; end if;
    select string_agg(target_reps || '/' || actual_reps || '/' || actual_weight_kg::numeric(6,0), ' ') into v_sets from public.workout_sets where workout_session_exercise_id = v_se.id;
    if v_sets <> '9/9/60' then raise exception '% start values: %', v_text, v_sets; end if;
    -- Editing the routine does not touch a session already started; clearing is an explicit null.
    perform pg_temp.save(v_routine, jsonb_set(v_plain, '{0,targets,repsRange}', 'null'));
    if pg_temp.range_of(v_routine) <> '-/-' then raise exception 'null clears'; end if;
    select * into v_se from public.workout_session_exercises where id = v_se.id;
    if v_se.target_reps_max_snapshot is distinct from 12 then raise exception 'the snapshot moved'; end if;
    perform pg_temp.save(v_routine, v_ranged);
    -- «Tomar resultado de hoy» with 14 reps, outside the range: the target follows the result and the range stays.
    perform public.save_workout_exercise(v_se.id, v_se.updated_at, jsonb_build_object('is_completed', true, 'decision', 'increase_weight', 'decision_note', '', 'apply_to_routine', true, 'notes', '',
      'sets', jsonb_build_array(jsonb_build_object('set_number', 1, 'target_reps', 9, 'target_weight_kg', 60, 'target_rir', null, 'actual_reps', 14, 'actual_weight_kg', 60, 'is_completed', true, 'notes', null))));
    perform public.finish_workout_session(v_session, '{}'::jsonb);
    if pg_temp.range_of(v_routine) <> '8/12' then raise exception '% finish keeps the range', v_text; end if;
    if (select target_reps from public.routine_exercise_sets where routine_exercise_id = v_re) <> 14 then raise exception '% finish: result not applied', v_text; end if;
    if (select next_adjustment from public.routine_exercises where id = v_re) <> 'increase_weight' then raise exception '% finish: next time', v_text; end if;
    perform pg_temp.save(v_routine, v_ranged);
  end loop;

  -- Duplicating copies it; a new exercise can arrive with one or without it.
  perform public.mobile_duplicate_training_routine(v_routine, 'RUTINA TEST COPIA', null, 'rep-range-copy',
    (select updated_at from public.routines where id = v_routine), (select template_version from public.routines where id = v_routine));
  select id into v_copy from public.routines where nombre = 'RUTINA TEST COPIA';
  if pg_temp.range_of(v_copy) <> '8/12' then raise exception 'duplicate: %', pg_temp.range_of(v_copy); end if;
  perform pg_temp.save(v_routine, v_ranged || jsonb_build_array(jsonb_build_object('routineExerciseId', null, 'exerciseId', v_ex2, 'targets', (v_plain #> '{0,targets}') || '{"repsRange":{"min":5,"max":5}}')));
  if pg_temp.range_of(v_routine) <> '8/12 5/5' then raise exception 'new exercise with range: %', pg_temp.range_of(v_routine); end if;
  perform pg_temp.save(v_copy, (select jsonb_agg(jsonb_build_object('routineExerciseId', id, 'exerciseId', exercise_id, 'targets', v_plain #> '{0,targets}')) from public.routine_exercises where routine_id = v_copy)
    || jsonb_build_array(jsonb_build_object('routineExerciseId', null, 'exerciseId', v_ex2, 'targets', v_plain #> '{0,targets}')));
  if pg_temp.range_of(v_copy) <> '8/12 -/-' then raise exception 'new exercise without range: %', pg_temp.range_of(v_copy); end if;

  -- An exercise added during a session has none, and goes into the routine without one; the one already there keeps its own.
  perform pg_temp.save(v_routine, v_ranged);
  v_session := public.mobile_start_workout_from_template(v_day, v_routine);
  perform public.append_workout_exercise(v_session, v_ex2, 'extra');
  select * into v_se from public.workout_session_exercises where workout_session_id = v_session and exercise_id = v_ex2;
  if v_se.target_reps_min_snapshot is not null then raise exception 'extra with range'; end if;
  perform public.mobile_save_workout_exercise_v2(v_session, v_se.id, v_se.updated_at, jsonb_build_object('is_completed', true, 'decision', 'maintain', 'decision_note', '', 'apply_to_routine', true, 'notes', '',
    'sets', jsonb_build_array(jsonb_build_object('set_number', 1, 'target_reps', null, 'target_weight_kg', null, 'target_rir', null, 'actual_reps', 10, 'actual_weight_kg', 40, 'is_completed', true, 'notes', null))));
  perform public.finish_workout_session(v_session, '{}'::jsonb);
  if pg_temp.range_of(v_routine) <> '8/12 -/-' then raise exception 'added at finish: %', pg_temp.range_of(v_routine); end if;

  -- Another account neither reads nor writes it.
  perform set_config('request.jwt.claims','{"sub":"99400000-0000-4000-8000-000000000002","role":"authenticated"}',true);
  if exists (select 1 from public.routine_exercises) then raise exception 'other account reads'; end if;
  update public.routine_exercises set target_reps_min = 1, target_reps_max = 2;
  if found then raise exception 'other account writes'; end if;
end $$;
rollback;
