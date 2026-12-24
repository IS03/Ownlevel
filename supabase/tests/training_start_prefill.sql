-- Rollback-only (PO 24/12/2026, D-C): a session starts with exactly what the routine holds, and only «Próxima vez» changes it.
-- Synthetic user, routine and exercises only.
begin;
insert into auth.users(id,email) values ('95900000-0000-4000-8000-000000000001','training-prefill@example.invalid');
select set_config('request.jwt.claims','{"sub":"95900000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$
declare
  v_day uuid; v_ex uuid; v_routine uuid; v_re uuid; v_session uuid; v_se public.workout_session_exercises;
  v_loaded jsonb; v_sets jsonb; v_step integer; v_metadata jsonb := '{"energy_level":null,"performance_level":null,"pain_level":null,"notes":null}';
  -- What each session does with «Próxima vez»: nothing, only a reminder, take today's result.
  v_decision text[] := array['maintain','increase_weight','maintain']; v_apply boolean[] := array[false,false,true];
begin
  insert into public.day_logs(user_id, log_date) values (auth.uid(), '2026-12-24') returning id into v_day;
  -- The exercise has its own suggestion: the routine's numbers win.
  insert into public.exercises(user_id, nombre, weight_mode, series_sugeridas, reps_sugeridas, peso_sugerido)
  values (auth.uid(), 'PRESS PRECARGA', 'Peso total', 5, 15, 99) returning id into v_ex;
  insert into public.routines(user_id, nombre) values (auth.uid(), 'RUTINA PRECARGA') returning id into v_routine;
  insert into public.routine_exercises(routine_id, exercise_id, exercise_order) values (v_routine, v_ex, 1) returning id into v_re;
  delete from public.routine_exercise_sets where routine_exercise_id = v_re;
  insert into public.routine_exercise_sets(user_id, routine_exercise_id, set_number, target_reps, target_weight_kg)
  values (auth.uid(), v_re, 1, 10, 60), (auth.uid(), v_re, 2, 8, 62.5);
  v_loaded := '[[1,10,60],[2,8,62.5]]';

  for v_step in 1..4 loop
    v_session := public.mobile_start_workout_from_template(v_day, v_routine);
    select * into v_se from public.workout_session_exercises where workout_session_id = v_session;
    select jsonb_agg(jsonb_build_array(set_number, actual_reps, actual_weight_kg) order by set_number) into v_sets from public.workout_sets where workout_session_exercise_id = v_se.id;
    if v_sets is distinct from v_loaded then raise exception 'start % preloads %, the routine holds %', v_step, v_sets, v_loaded; end if;
    if exists (select 1 from public.workout_sets where workout_session_exercise_id = v_se.id
      and (is_completed or target_reps is distinct from actual_reps or target_weight_kg is distinct from actual_weight_kg)) then raise exception 'start %: the plan and the preload differ, or a set starts done', v_step; end if;
    exit when v_step = 4;

    -- Every session beats the plan. That alone never touches the routine.
    perform public.mobile_save_workout_exercise_v2(v_session, v_se.id, v_se.updated_at, jsonb_build_object('is_completed', true, 'decision', v_decision[v_step], 'decision_note', '',
      'apply_to_routine', v_apply[v_step], 'notes', '', 'sets', jsonb_build_array(
        jsonb_build_object('set_number', 1, 'target_reps', 10, 'target_weight_kg', 60, 'target_rir', null, 'actual_reps', 12, 'actual_weight_kg', 65, 'is_completed', true, 'notes', null),
        jsonb_build_object('set_number', 2, 'target_reps', 8, 'target_weight_kg', 62.5, 'target_rir', null, 'actual_reps', 9, 'actual_weight_kg', 67.5, 'is_completed', true, 'notes', null))));
    perform public.mobile_finish_training_session_v2(v_session, v_metadata, 'prefill-' || v_step);
    if v_apply[v_step] then v_loaded := '[[1,12,65],[2,9,67.5]]'; end if;
    select jsonb_agg(jsonb_build_array(set_number, target_reps, target_weight_kg) order by set_number) into v_sets from public.routine_exercise_sets where routine_exercise_id = v_re;
    if v_sets is distinct from v_loaded then raise exception 'after session % the routine holds %, expected %', v_step, v_sets, v_loaded; end if;
  end loop;
end $$;
reset role;
rollback;
