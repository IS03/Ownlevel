-- Rollback-only (#923): a completed session always has an end time. Finishing works as before; writing «completed» without one fails.
-- Synthetic user and session only.
begin;
insert into auth.users(id,email) values ('92300000-0000-4000-8000-000000000001','session-end-time@example.invalid');
select set_config('request.jwt.claims','{"sub":"92300000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$
declare
  v_day uuid; v_exercise uuid; v_session uuid; v_block uuid; v_constraint text; v_ended timestamptz;
  v_metadata jsonb := '{"energy_level":null,"performance_level":null,"pain_level":null,"notes":null}';
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.workout_sessions'::regclass
    and conname = 'workout_sessions_completed_has_end_time' and convalidated) then raise exception 'the constraint is missing or not validated'; end if;
  insert into public.day_logs(user_id, log_date) values (auth.uid(), '2026-12-24') returning id into v_day;

  -- An open session needs no end time, and the owner's direct write (RLS allows it) cannot close it without one.
  insert into public.workout_sessions(user_id, day_log_id) values (auth.uid(), v_day) returning id into v_session;
  begin
    update public.workout_sessions set status = 'completed' where id = v_session;
    raise exception 'completed without an end time was accepted';
  exception when check_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint <> 'workout_sessions_completed_has_end_time' then raise; end if;
  end;
  begin
    insert into public.workout_sessions(user_id, day_log_id, status) values (auth.uid(), v_day, 'completed');
    raise exception 'a new completed session without an end time was accepted';
  exception when check_violation then null; end;

  -- The path the apps use: one completed set, then finish.
  insert into public.exercises(user_id, nombre, weight_mode) values (auth.uid(), 'PRESS CIERRE', 'Peso total') returning id into v_exercise;
  v_block := public.append_workout_exercise(v_session, v_exercise, 'extra');
  update public.workout_sets set actual_reps = 8, actual_weight_kg = 60, is_completed = true where workout_session_exercise_id = v_block;
  update public.workout_session_exercises set is_completed = true where id = v_block;
  perform public.mobile_finish_training_session_v2(v_session, v_metadata, 'end-time-1');
  select ended_at into v_ended from public.workout_sessions where id = v_session and status = 'completed';
  if v_ended is null then raise exception 'a normal finish did not close the session'; end if;
  begin
    update public.workout_sessions set ended_at = null where id = v_session;
    raise exception 'the end time of a completed session was removed';
  exception when check_violation then null; end;

  -- Discarded sessions keep their freedom.
  perform public.discard_completed_workout_session(v_session);
  update public.workout_sessions set ended_at = null where id = v_session;
end $$;
reset role;
rollback;
