-- Rollback-only: v4 is v3 plus the older history whose variant was never recorded (PO decision 1b, 24/12/2026).
-- Two synthetic users; invented exercises, loads and reps.
begin;
insert into auth.users(id,email) values
  ('80500000-0000-4000-8000-000000000001','records-owner@example.invalid'), ('80500000-0000-4000-8000-000000000002','records-other@example.invalid');
create temporary table fixture(
  who int, ex text, day date, mode text, implement text, kind text, label text, load numeric, reps int, set_kind text default 'work', done boolean default true, status text default 'completed');
insert into fixture(who,ex,day,mode,implement,kind,label,load,reps) values
  -- Never recorded; with a variant; both; another implement; plates; bodyweight; time (both shapes); implement unknown.
  (1,'PRESS','2026-09-01','Peso total','Barra',null,null,60,8), (1,'PRESS','2026-09-03','Peso total','Barra',null,null,60,10), (1,'PRESS','2026-09-05','Peso total','Barra','recorded','Agarre cerrado',70,5),
  (1,'PRESS','2026-09-07','Peso total','Mancuernas',null,null,80,6), (1,'PRESS','2026-09-09','Peso total',null,null,null,90,3),
  (1,'REMO','2026-09-02','Peso total','Polea','not_applicable',null,50,10), (1,'REMO','2026-09-04','Peso total','Polea','recorded','Neutro',55,10),
  (1,'JALON','2026-09-02','Lingotes (no kg)','Máquina',null,null,8,12), (1,'DOMINADAS','2026-09-02','Peso corporal','Barra fija',null,null,null,12), (1,'DOMINADAS','2026-09-04','Peso corporal','Barra fija',null,null,0,13),
  (1,'PLANCHA','2026-09-02','Tiempo (segundos)','Piso',null,null,null,60), (1,'PLANCHA','2026-09-04','Tiempo (segundos)','Piso',null,null,45,1),
  -- The window.
  (1,'PRESS','2026-10-05','Peso total','Barra',null,null,62.5,8), (1,'REMO','2026-10-05','Peso total','Polea','recorded','Neutro',57.5,8),
  -- Someone else's.
  (2,'PRESS','2026-09-01','Peso total','Barra',null,null,500,1), (2,'PRESS','2026-10-05','Peso total','Barra',null,null,510,1);
-- Never in the history: a warm-up, an unfinished set, a discarded session, a set without reps.
insert into fixture(who,ex,day,mode,implement,load,reps,set_kind,done,status) values
  (1,'PRESS','2026-09-11','Peso total','Barra',200,1,'warmup',true,'completed'), (1,'PRESS','2026-09-12','Peso total','Barra',210,1,'work',false,'completed'),
  (1,'PRESS','2026-09-13','Peso total','Barra',220,1,'work',true,'discarded'), (1,'PRESS','2026-09-14','Peso total','Barra',230,0,'work',true,'completed');
do $$
declare f record; u uuid; d uuid; e uuid; s uuid; x uuid;
begin
  for f in select * from fixture order by who, day, ex loop
    u := ('80500000-0000-4000-8000-00000000000' || f.who)::uuid;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
    insert into public.day_logs(user_id,log_date) values(u,f.day) on conflict do nothing;
    select id into d from public.day_logs where user_id=u and log_date=f.day;
    select id into e from public.exercises where user_id=u and nombre=f.ex;
    if e is null then insert into public.exercises(user_id,nombre) values(u,f.ex) returning id into e; end if;
    insert into public.workout_sessions(user_id,day_log_id,status,started_at,ended_at) values(u,d,f.status::public.workout_session_status,f.day+time '12:00',f.day+time '13:00') returning id into s;
    insert into public.workout_session_exercises(user_id,workout_session_id,exercise_id,exercise_order,nombre_snapshot,weight_mode_snapshot,implement_snapshot,is_completed)
      values(u,s,e,1,f.ex,f.mode,f.implement,true) returning id into x;
    insert into public.workout_sets(user_id,workout_session_exercise_id,set_number,actual_reps,actual_weight_kg,is_completed,set_kind) values(u,x,1,f.reps,f.load,f.done,f.set_kind)
      on conflict (workout_session_exercise_id,set_number) do update set actual_reps=excluded.actual_reps,actual_weight_kg=excluded.actual_weight_kg,is_completed=excluded.is_completed,set_kind=excluded.set_kind;
    if f.kind is not null then
      insert into public.workout_session_exercise_configurations(session_exercise_id,user_id,revision,kind,label,source,recorded_phase,updated_at) values(x,u,1,f.kind,f.label,'entered','during_session',now());
    end if;
  end loop;
end $$;
select set_config('request.jwt.claims','{"sub":"80500000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$
declare old json; new json; extra jsonb; expected jsonb;
begin
  old := public.mobile_read_training_records_v3('2026-10-01'); new := public.mobile_read_training_records_v4('2026-10-01');
  if json_array_length(old->'sessions') <> 2 or (old->'sessions')::text <> (new->'sessions')::text or (old->'exercises')::text <> (new->'exercises')::text
    or (old->'sets')::text <> (new->'sets')::text then raise exception 'the window rows changed'; end if;
  -- Every v3 aggregate is still there, untouched.
  if (select count(*) from jsonb_array_elements((old->'history')::jsonb)) <> 3
    or exists (select 1 from jsonb_array_elements((old->'history')::jsonb) o where not (new->'history')::jsonb @> jsonb_build_array(o)) then raise exception 'v3 history is missing in v4: %', old->'history'; end if;
  -- What v4 adds: only the unrecorded ones, with the best reps per load, and nothing that cannot be a record.
  select jsonb_agg(jsonb_build_array(e.nombre,n->>'weight_mode_snapshot',n->>'implement_snapshot',n->'load',n->'reps') order by e.nombre,(n->>'load')::numeric) into extra
    from jsonb_array_elements((new->'history')::jsonb) n join public.exercises e on e.id=(n->>'exercise_id')::uuid
    where not (old->'history')::jsonb @> jsonb_build_array(n) and n->'configuration_kind'='null' and n->'configuration_label'='null';
  expected := '[["JALON","Lingotes (no kg)","Máquina",8,12],["PLANCHA","Tiempo (segundos)","Piso",45,1],["PRESS","Peso total","Barra",60,10],["PRESS","Peso total","Mancuernas",80,6]]';
  if extra is distinct from expected or json_array_length(new->'history') <> 3 + jsonb_array_length(expected) then raise exception 'v4 adds %, expected %', extra, expected; end if;
  if new::text like '%500%' or new::text like '%510%' then raise exception 'another user''s rows leaked'; end if;
  begin perform public.mobile_read_training_records_v4('infinity'); raise exception 'an infinite date was accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.mobile_read_training_records_v4(null); raise exception 'a null date was accepted'; exception when sqlstate '22023' then null; end;
end $$;
select set_config('request.jwt.claims','{}',true);
do $$ begin perform public.mobile_read_training_records_v4('2026-10-01'); raise exception 'read without a user'; exception when sqlstate 'PT401' then null; end $$;
set local role anon;
do $$ begin perform public.mobile_read_training_records_v4('2026-10-01'); raise exception 'anon can execute v4'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin
  if exists (select 1 from pg_proc where proname in ('mobile_read_training_records_v3','mobile_read_training_records_v4') and (prosecdef or provolatile <> 's' or not proconfig @> array['search_path=""'])) then raise exception 'wrong function attributes'; end if;
end $$;
rollback;
