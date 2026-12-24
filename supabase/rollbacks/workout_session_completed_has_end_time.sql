-- Rollback of 20261224190000_workout_session_completed_has_end_time.sql (#923). No data is touched.
begin;

set local lock_timeout = '5s';

alter table public.workout_sessions
  drop constraint workout_sessions_completed_has_end_time;

commit;
