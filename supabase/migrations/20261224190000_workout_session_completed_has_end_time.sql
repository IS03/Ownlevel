-- #923 · Una sesión terminada siempre tiene hora de cierre.
-- Rollback: supabase/rollbacks/workout_session_completed_has_end_time.sql.
-- Aditivo: no cambia filas, columnas, funciones, permisos ni respuestas. `finish_workout_session`, el único camino que
-- termina una sesión, ya fija `ended_at` en el mismo UPDATE; la restricción impide cualquier otra escritura directa sin ella.
-- Las sesiones en curso y las descartadas no cambian: siguen pudiendo no tener hora de cierre.
-- Si existiera una fila que la viole, VALIDATE falla y la transacción entera se deshace.

begin;

set local lock_timeout = '5s';

alter table public.workout_sessions
  add constraint workout_sessions_completed_has_end_time
  check (status <> 'completed' or ended_at is not null) not valid;

alter table public.workout_sessions
  validate constraint workout_sessions_completed_has_end_time;

commit;
