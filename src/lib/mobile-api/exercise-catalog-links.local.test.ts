// Disposable local Supabase ONLY (F4.1 EXPAND): loopback API and a disposable `ownlevel-receipt-*` database container.
// Skipped without both variables. Synthetic users and data only; never points at a remote project.
// Fija las invariantes de supabase/migrations/20261217120000_exercise_catalog_links_expand.sql (contrato:
// docs/product/specs/f4-1-catalog-contract.md §1 y §4).
// OWNLEVEL_CATALOG_LINKS_LOCAL_STATUS=<status.json> OWNLEVEL_CATALOG_LINKS_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/exercise-catalog-links.local.test.ts --no-file-parallelism
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_CATALOG_LINKS_LOCAL_STATUS, container = process.env.OWNLEVEL_CATALOG_LINKS_LOCAL_DB;

type Link = { exerciseId: string; catalogRef: string; catalogVersion: number; linkVersion: number; linkedAt: string };
type LinkState = { link: Link | null; linkVersion: number | null };
type Outcome<T> = { data: T | null; error: PostgrestError | null };
type Created = { status: number; body: { exercise: { id: string; name: string; updatedAt: string }; catalogLink: Link }; replayed: boolean };

const RPCS = ["mobile_set_training_exercise_catalog_link", "mobile_clear_training_exercise_catalog_link", "mobile_create_training_exercise_linked"];
const identity = (name: string) => ({ name, muscleGroup: "pecho", muscleGroupLabel: null, implement: "Barra", weightMode: null, notes: null });
const details = (error: PostgrestError | null | undefined) => JSON.parse(error?.details ?? "null") as LinkState & { existingExerciseId?: string };

describe.runIf(!!statusFile && !!container)("Vínculo ejercicio propio ↔ catálogo (F4.1 EXPAND) contra Postgres local descartable", () => {
  let admin: SupabaseClient, owner: SupabaseClient, stranger: SupabaseClient, anonymous: SupabaseClient;
  let ownerId: string, strangerId: string;
  let psql: (input: string) => { status: number | null; stdout: string; stderr: string };
  let sql: (input: string) => string, sqlFails: (input: string) => string;
  let signIn: () => Promise<{ client: SupabaseClient; id: string }>;

  const setLink = (exerciseId: string, ref: string | null, version: number | null, expected: number | null, client = owner) =>
    client.rpc("mobile_set_training_exercise_catalog_link", { p_exercise_id: exerciseId, p_catalog_ref: ref, p_catalog_version: version,
      p_expected_link_version: expected }) as unknown as Promise<Outcome<LinkState>>;
  const clearLink = (exerciseId: string, expected: number | null, client = owner) =>
    client.rpc("mobile_clear_training_exercise_catalog_link", { p_exercise_id: exerciseId, p_expected_link_version: expected }) as unknown as Promise<Outcome<LinkState>>;
  const ok = async (pending: Promise<Outcome<LinkState>>) => {
    const { data, error } = await pending;
    expect(error).toBeNull();
    return data!;
  };
  const createLinked = async (key: string, exercise: Record<string, unknown>, catalogLink: unknown, client = owner) => {
    const { data, error } = await client.rpc("mobile_create_training_exercise_linked",
      { p_idempotency_key: key, p_exercise: exercise, p_routine_ids: [], p_catalog_link: catalogLink });
    if (error) return { error };
    const row = (data as { response_status: number; response_body: Created["body"]; replayed: boolean }[])[0];
    return { created: { status: row.response_status, body: row.response_body, replayed: row.replayed } as Created };
  };
  const createExercise = async (name: string, client = owner) => {
    const { data, error } = await client.rpc("mobile_create_training_exercise",
      { p_idempotency_key: randomUUID(), p_exercise: { ...identity(name), suggestedSets: null, suggestedReps: null, suggestedWeight: null }, p_routine_ids: [] });
    expect(error).toBeNull();
    return (data as { response_body: Created["body"] }[])[0].response_body.exercise;
  };
  const linkRow = (exerciseId: string) => sql(`select coalesce((select row_to_json(l)::text from public.exercise_catalog_links l where l.exercise_id='${exerciseId}'), 'none');`);
  const count = (table: string, where: string) => Number(sql(`select count(*) from public.${table} where ${where};`));
  const ledger = (userId: string, key: string) => count("mobile_idempotency_keys",
    `user_id='${userId}' and idempotency_key in ('${key}', 'catalog-link:${key}')`);

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    psql = (input: string) => spawnSync("docker", ["exec", "-i", container!, "psql", "-X", "-q", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"],
      { input, encoding: "utf8", maxBuffer: 1 << 24 });
    sql = (input: string) => {
      const run = psql(input);
      if (run.status !== 0) throw Error(run.stderr || run.stdout);
      return run.stdout.trim();
    };
    // Devuelve el error con su SQLSTATE («ERROR:  42501: …»); falla si la sentencia pasó.
    sqlFails = (input: string) => {
      const run = psql(`\\set VERBOSITY verbose\n${input}`);
      if (run.status === 0) throw Error(`Se esperaba un error y pasó: ${input}`);
      return run.stderr;
    };
    admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `catalog-links-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (made.error) throw made.error;
      const signed = await client.auth.signInWithPassword({ email, password });
      if (signed.error) throw signed.error;
      sql(`insert into public.profiles(user_id) values('${made.data.user.id}') on conflict do nothing;`);
      return { client, id: made.data.user.id };
    };
    ({ client: owner, id: ownerId } = await signIn());
    ({ client: stranger, id: strangerId } = await signIn());
    anonymous = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
  }, 60_000);

  it("ACL: sin anon, sin DML directo, RPC definer con search_path vacío, helpers privados y RLS activa", async () => {
    const exercise = await createExercise("Press ACL");
    for (const fn of RPCS) expect((await anonymous.rpc(fn, {})).error).toBeTruthy();
    expect((await setLink(exercise.id, "ol:press", 1, null, anonymous)).error).toBeTruthy();
    expect((await anonymous.from("exercise_catalog_links").select("*")).error?.code).toBe("42501");
    expect((await owner.from("exercise_catalog_links").insert({ exercise_id: exercise.id, user_id: ownerId, catalog_ref: "ol:press",
      catalog_version: 1, linked_at: new Date().toISOString() })).error?.code).toBe("42501");
    await ok(setLink(exercise.id, "ol:press", 1, null));
    expect((await owner.from("exercise_catalog_links").update({ catalog_ref: "ol:otro" }).eq("exercise_id", exercise.id)).error?.code).toBe("42501");
    expect((await owner.from("exercise_catalog_links").delete().eq("exercise_id", exercise.id)).error?.code).toBe("42501");
    expect(JSON.parse(linkRow(exercise.id)).catalog_ref).toBe("ol:press");
    expect(sql(`select count(*), bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in (${RPCS.map(f => `'${f}'`).join(",")});`)).toBe("3|t");
    expect(sql(`select bool_or(has_function_privilege('anon', p.oid, 'execute')), bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in (${RPCS.map(f => `'${f}'`).join(",")});`)).toBe("f|t");
    expect(sql(`select count(*), bool_or(has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='ownlevel_private' and p.proname in ('exercise_catalog_link_json','exercise_catalog_link_state'))
         or (n.nspname='public' and p.proname='exercise_catalog_links_enforce_owner');`)).toBe("3|f");
    expect(sql(`select relrowsecurity from pg_class where oid='public.exercise_catalog_links'::regclass;`)).toBe("t");
    expect(sql(`select has_table_privilege('authenticated','public.exercise_catalog_links','select'),
      has_table_privilege('authenticated','public.exercise_catalog_links','insert,update,delete'),
      has_table_privilege('anon','public.exercise_catalog_links','select');`)).toBe("t|f|f");
  }, 30_000);

  it("RLS entre usuarios: no lee, no vincula ni desvincula lo ajeno, y el disparador frena el UUID ajeno", async () => {
    const exercise = await createExercise("Press RLS");
    const linked = await ok(setLink(exercise.id, "ol:press-banca-barra", 3, null));
    expect(linked.link).toMatchObject({ exerciseId: exercise.id, catalogRef: "ol:press-banca-barra", catalogVersion: 3, linkVersion: 1 });
    const before = linkRow(exercise.id);
    expect((await owner.from("exercise_catalog_links").select("exercise_id").eq("exercise_id", exercise.id)).data).toHaveLength(1);
    expect((await stranger.from("exercise_catalog_links").select("exercise_id").eq("exercise_id", exercise.id)).data).toEqual([]);
    expect((await stranger.from("exercise_catalog_links").select("user_id")).data?.filter(row => row.user_id === ownerId)).toEqual([]);
    for (const attempt of [setLink(exercise.id, "ol:otro", 1, 1, stranger), setLink(exercise.id, "ol:otro", 1, null, stranger), clearLink(exercise.id, 1, stranger)]) {
      const { data, error } = await attempt;
      expect(data).toBeNull();
      expect(error?.code).toBe("P0002");
      expect(error?.message).toContain("TRAINING_EXERCISE_NOT_FOUND");
    }
    expect(linkRow(exercise.id)).toBe(before);
    // Ni siquiera con service: una fila de otro usuario no puede apuntar a este ejercicio.
    const other = await createExercise("Press RLS sin vínculo");
    expect(sqlFails(`insert into public.exercise_catalog_links(exercise_id,user_id,catalog_ref,catalog_version,linked_at)
      values('${other.id}','${strangerId}','ol:press',1,now());`)).toMatch(/42501/);
    expect(sqlFails(`update public.exercise_catalog_links set user_id='${strangerId}' where exercise_id='${exercise.id}';`)).toMatch(/42501/);
    expect(linkRow(other.id)).toBe("none");
    expect(linkRow(exercise.id)).toBe(before);
  }, 30_000);

  it("identidad: vincular, cambiar, desvincular y revincular no tocan exercises, rutinas, sesiones, series ni récords", async () => {
    const exercise = await createExercise("Press identidad");
    const [dayLog, routine, routineExercise, session, sessionExercise] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    sql(`do $$ begin
      perform set_config('request.jwt.claims', '{"sub":"${ownerId}","role":"authenticated"}', true);
      insert into public.day_logs(id,user_id,log_date) values('${dayLog}','${ownerId}','2026-12-10');
      insert into public.routines(id,user_id,nombre) values('${routine}','${ownerId}','PUSH identidad');
      insert into public.routine_exercises(id,routine_id,exercise_id) values('${routineExercise}','${routine}','${exercise.id}');
      insert into public.routine_exercise_sets(user_id,routine_exercise_id,set_number,target_reps,target_weight_kg) values('${ownerId}','${routineExercise}',2,8,60);
      insert into public.workout_sessions(id,user_id,day_log_id,routine_id,routine_name_snapshot,status,started_at,ended_at)
        values('${session}','${ownerId}','${dayLog}','${routine}','PUSH identidad','completed','2026-12-10T10:00Z','2026-12-10T11:00Z');
      insert into public.workout_session_exercises(id,workout_session_id,exercise_id,nombre_snapshot,grupo_muscular_snapshot,implement_snapshot,
        user_id,routine_exercise_id,source_type,is_completed)
        values('${sessionExercise}','${session}','${exercise.id}','Press identidad','pecho','Barra','${ownerId}','${routineExercise}','routine',true);
      insert into public.workout_sets(user_id,workout_session_exercise_id,set_number,actual_reps,actual_weight_kg,is_completed)
        values('${ownerId}','${sessionExercise}',2,8,60,true);
    end $$;`);
    const id = exercise.id;
    const snapshot = async () => {
      const records = await owner.rpc("mobile_read_training_records_v3", { p_from: "2000-01-01" });
      expect(records.error).toBeNull();
      return {
        rows: JSON.parse(sql(`select json_build_object(
          'exercise', (select row_to_json(e) from public.exercises e where e.id='${id}'),
          'routine', (select row_to_json(r) from public.routines r where r.id='${routine}'),
          'routineExercises', (select json_agg(r order by r.id) from public.routine_exercises r where r.exercise_id='${id}'),
          'routineSets', (select json_agg(s order by s.id) from public.routine_exercise_sets s
            where s.routine_exercise_id in (select r.id from public.routine_exercises r where r.exercise_id='${id}')),
          'session', (select row_to_json(s) from public.workout_sessions s where s.id='${session}'),
          'sessionExercises', (select json_agg(x order by x.id) from public.workout_session_exercises x where x.exercise_id='${id}'),
          'sets', (select json_agg(t order by t.id) from public.workout_sets t
            where t.workout_session_exercise_id in (select x.id from public.workout_session_exercises x where x.exercise_id='${id}')))::text;`)),
        records: records.data,
      };
    };
    const before = await snapshot();
    expect(before.rows.exercise.updated_at).toBeTruthy();
    expect(before.rows.routineSets).toHaveLength(2);
    expect(before.rows.sets).toHaveLength(2);
    expect(JSON.stringify(before.records)).toContain(sessionExercise);

    expect((await ok(setLink(id, "ol:press-banca-barra", 1, null))).linkVersion).toBe(1);
    expect((await ok(setLink(id, "ol:press-banca-mancuernas", 2, 1))).linkVersion).toBe(2);
    expect(await ok(clearLink(id, 2))).toEqual({ link: null, linkVersion: 3 });
    expect((await ok(setLink(id, "ol:press-banca-barra", 2, 3))).linkVersion).toBe(4);

    const after = await snapshot();
    expect(after.rows.exercise.id).toBe(id);
    expect(after.rows.exercise.updated_at).toBe(before.rows.exercise.updated_at);
    expect(after.rows.sessionExercises.map((x: { id: string }) => x.id)).toEqual([sessionExercise]);
    expect(after).toEqual(before);
  }, 30_000);

  it("el CAS de identidad sigue valiendo: editar con el updated_at leído antes de vincular", async () => {
    const exercise = await createExercise("Press CAS");
    const read = await owner.from("exercises").select("updated_at").eq("id", exercise.id).single();
    expect(read.error).toBeNull();
    await ok(setLink(exercise.id, "ol:press-banca-barra", 1, null));
    await ok(setLink(exercise.id, "ol:press-inclinado-barra", 1, 1));
    const { data, error } = await owner.rpc("mobile_update_training_exercise_identity",
      { p_exercise_id: exercise.id, p_exercise: identity("Press CAS renombrado"), p_expected_updated_at: read.data!.updated_at });
    expect(error).toBeNull();
    expect((data as { exercise: { name: string } }).exercise.name).toBe("PRESS CAS RENOMBRADO");
    // El vínculo no se movió con la edición de identidad.
    expect(JSON.parse(linkRow(exercise.id))).toMatchObject({ catalog_ref: "ol:press-inclinado-barra", link_version: 2 });
  });

  it("CAS del vínculo: conflicto con la verdad del servidor, reintento idempotente y versión monótona", async () => {
    const exercise = await createExercise("Press versión");
    const neverLinked = await createExercise("Press nunca vinculado");

    const noRow = await setLink(exercise.id, "ol:a", 1, 5);
    expect(noRow.error?.code).toBe("PT409");
    expect(noRow.error?.message).toBe("CATALOG_LINK_CHANGED");
    expect(details(noRow.error)).toEqual({ link: null, linkVersion: null });
    expect(linkRow(exercise.id)).toBe("none");

    const first = await ok(setLink(exercise.id, "ol:a", 1, null));
    expect(first).toMatchObject({ linkVersion: 1, link: { exerciseId: exercise.id, catalogRef: "ol:a", catalogVersion: 1, linkVersion: 1 } });
    expect(first.link!.linkedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);

    const stale = await setLink(exercise.id, "ol:b", 1, null);
    expect(stale.error?.code).toBe("PT409");
    expect(stale.error?.message).toBe("CATALOG_LINK_CHANGED");
    expect(details(stale.error)).toEqual(first);
    // Reintento de un estado ya aplicado con versión esperada vieja: éxito con el mismo estado, sin subir versión.
    expect(await ok(setLink(exercise.id, "ol:a", 1, null))).toEqual(first);
    expect(await ok(setLink(exercise.id, "ol:a", 1, 7))).toEqual(first);

    const versions = [first.linkVersion];
    const cleared = await ok(clearLink(exercise.id, 1));
    expect(cleared).toEqual({ link: null, linkVersion: 2 });
    versions.push(cleared.linkVersion);
    // Ya desvinculado: el reintento con versión vieja es éxito idempotente.
    expect(await ok(clearLink(exercise.id, 1))).toEqual(cleared);
    expect(await ok(clearLink(exercise.id, null))).toEqual(cleared);
    expect(JSON.parse(linkRow(exercise.id))).toMatchObject({ catalog_ref: null, catalog_version: null, linked_at: null, link_version: 2 });

    const staleAfterClear = await setLink(exercise.id, "ol:a", 1, 1);
    expect(staleAfterClear.error?.message).toBe("CATALOG_LINK_CHANGED");
    expect(details(staleAfterClear.error)).toEqual(cleared);
    const relinked = await ok(setLink(exercise.id, "ol:a", 1, 2));
    versions.push(relinked.linkVersion);
    expect(versions).toEqual([1, 2, 3]);
    expect(relinked.link).toMatchObject({ catalogRef: "ol:a", linkVersion: 3 });

    // Cambiar solo la versión del catálogo también es un cambio y sube la versión del vínculo.
    expect((await ok(setLink(exercise.id, "ol:a", 2, 3))).linkVersion).toBe(4);
    const clearStale = await clearLink(exercise.id, 3);
    expect(clearStale.error?.code).toBe("PT409");
    expect(details(clearStale.error)).toMatchObject({ linkVersion: 4, link: { catalogRef: "ol:a", catalogVersion: 2 } });

    expect(await ok(clearLink(neverLinked.id, null))).toEqual({ link: null, linkVersion: null });
    expect(await ok(clearLink(neverLinked.id, 3))).toEqual({ link: null, linkVersion: null });
    expect(linkRow(neverLinked.id)).toBe("none");
  }, 30_000);

  it("archivado: no vincula ni cambia, sí desvincula, y el vínculo sobrevive a archivar y restaurar", async () => {
    const kept = await createExercise("Press archivado conserva");
    const toClear = await createExercise("Press archivado desvincula");
    const bare = await createExercise("Press archivado sin vínculo");
    const state = await ok(setLink(kept.id, "ol:press-banca-barra", 1, null));
    await ok(setLink(toClear.id, "ol:press-banca-barra", 1, null));
    const before = linkRow(kept.id);

    sql(`update public.exercises set is_active=false where id in ('${kept.id}','${toClear.id}','${bare.id}');`);
    expect(linkRow(kept.id)).toBe(before);
    for (const attempt of [setLink(kept.id, "ol:press-inclinado-barra", 1, 1), setLink(kept.id, "ol:press-banca-barra", 2, 1), setLink(bare.id, "ol:press", 1, null)]) {
      const { error } = await attempt;
      expect(error?.code).toBe("PT409");
      expect(error?.message).toBe("EXERCISE_ARCHIVED");
    }
    // Ya en el estado pedido: el reintento responde igual aunque esté archivado.
    expect(await ok(setLink(kept.id, "ol:press-banca-barra", 1, 1))).toEqual(state);
    expect(linkRow(kept.id)).toBe(before);
    expect(linkRow(bare.id)).toBe("none");
    expect(await ok(clearLink(toClear.id, 1))).toEqual({ link: null, linkVersion: 2 });

    sql(`update public.exercises set is_active=true where id='${kept.id}';`);
    expect(linkRow(kept.id)).toBe(before);
    expect((await owner.from("exercise_catalog_links").select("catalog_ref").eq("exercise_id", kept.id).single()).data).toEqual({ catalog_ref: "ol:press-banca-barra" });
  }, 30_000);

  it("entrada inválida: referencia o versión mal formadas → 22023 INVALID_CATALOG_REF y nada escrito", async () => {
    const exercise = await createExercise("Press inválido");
    const bad: [string | null, number | null, number | null][] = [
      ["press", 1, null], ["OL:x", 1, null], ["ol:", 1, null], ["ol:-x", 1, null], ["ol:Press", 1, null], ["ol:a_b", 1, null],
      [`ol:${"a".repeat(81)}`, 1, null], [null, 1, null], ["ol:press", 0, null], ["ol:press", -1, null], ["ol:press", null, null], ["ol:press", 1, 0],
    ];
    for (const [ref, version, expected] of bad) {
      const { data, error } = await setLink(exercise.id, ref, version, expected);
      expect(data).toBeNull();
      expect(error?.code).toBe("22023");
      expect(error?.message).toContain("INVALID_CATALOG_REF");
    }
    expect(linkRow(exercise.id)).toBe("none");
    expect((await clearLink(exercise.id, 0)).error?.code).toBe("22023");
    // Borde superior válido: slug de 80 caracteres.
    expect((await ok(setLink(exercise.id, `ol:${"a".repeat(80)}`, 1, null))).linkVersion).toBe(1);
  }, 30_000);

  it("crear vinculado: atómico, idempotente, clave reutilizada y nombre ocupado con el id existente", async () => {
    const before = count("exercises", `user_id='${ownerId}'`);
    for (const catalogLink of [{ catalogRef: "press", catalogVersion: 1 }, { catalogRef: "ol:x" }, { catalogRef: "ol:x", catalogVersion: 1.5 },
      { catalogRef: "ol:x", catalogVersion: 0 }, { catalogRef: "ol:x", catalogVersion: "1" }, { catalogRef: "ol:x", catalogVersion: 1, extra: true }, null, []]) {
      const key = randomUUID();
      const result = await createLinked(key, identity("Sentadilla atómica"), catalogLink);
      expect(result.error?.code).toBe("22023");
      expect(result.error?.message).toContain("INVALID_CATALOG_REF");
      expect(ledger(ownerId, key)).toBe(0);
    }
    expect(count("exercises", `user_id='${ownerId}'`)).toBe(before);

    const key = randomUUID(), exercise = identity("Sentadilla con barra"), link = { catalogRef: "ol:sentadilla-barra", catalogVersion: 3 };
    const first = (await createLinked(key, exercise, link)).created!;
    expect(first.status).toBe(201);
    expect(first.replayed).toBe(false);
    expect(first.body.exercise).toMatchObject({ name: "SENTADILLA CON BARRA" });
    expect(first.body.catalogLink).toMatchObject({ exerciseId: first.body.exercise.id, catalogRef: "ol:sentadilla-barra", catalogVersion: 3, linkVersion: 1 });
    const replay = (await createLinked(key, exercise, link)).created!;
    expect(replay).toEqual({ ...first, replayed: true });
    expect(count("exercises", `user_id='${ownerId}' and lower(nombre)='sentadilla con barra'`)).toBe(1);
    expect(count("exercise_catalog_links", `exercise_id='${first.body.exercise.id}'`)).toBe(1);
    expect(JSON.parse(linkRow(first.body.exercise.id))).toMatchObject({ user_id: ownerId, catalog_ref: "ol:sentadilla-barra", catalog_version: 3, link_version: 1 });

    for (const [otherExercise, otherLink] of [[exercise, { ...link, catalogRef: "ol:otra" }], [identity("Otra sentadilla"), link]] as const) {
      const reused = await createLinked(key, otherExercise, otherLink);
      expect(reused.error?.message).toBe("IDEMPOTENCY_KEY_REUSED");
    }
    expect(count("exercises", `user_id='${ownerId}' and lower(nombre) in ('sentadilla con barra','otra sentadilla')`)).toBe(1);

    const existing = await createExercise("Remo con barra");
    const takenKey = randomUUID();
    const taken = await createLinked(takenKey, identity("  remo   CON barra "), { catalogRef: "ol:remo-barra", catalogVersion: 1 });
    expect(taken.error?.code).toBe("PT409");
    expect(taken.error?.message).toBe("EXERCISE_NAME_TAKEN");
    expect(details(taken.error)).toEqual({ existingExerciseId: existing.id });
    expect(count("exercises", `user_id='${ownerId}' and lower(nombre)='remo con barra'`)).toBe(1);
    expect(linkRow(existing.id)).toBe("none");
    expect(ledger(ownerId, takenKey)).toBe(0);
  }, 30_000);

  it("borrar el ejercicio (fila física) arrastra su vínculo en cascada", async () => {
    const exercise = await createExercise("Press borrado");
    await ok(setLink(exercise.id, "ol:press-banca-barra", 1, null));
    expect(count("exercise_catalog_links", `exercise_id='${exercise.id}'`)).toBe(1);
    sql(`delete from public.exercises where id='${exercise.id}';`);
    expect(count("exercises", `id='${exercise.id}'`)).toBe(0);
    expect(count("exercise_catalog_links", `exercise_id='${exercise.id}'`)).toBe(0);
  });

  it("baja de cuenta: borra vínculos antes que ejercicios y no deja filas; la otra cuenta queda intacta", async () => {
    const definition = sql(`select pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);`);
    const links = definition.indexOf("delete from public.exercise_catalog_links where user_id=u;");
    const exercises = definition.indexOf("delete from public.exercises where user_id=u;");
    expect(links).toBeGreaterThan(-1);
    expect(exercises).toBeGreaterThan(links);

    const { client: leaving, id: leavingId } = await signIn();
    const a = await createExercise("Press baja", leaving), b = await createExercise("Remo baja", leaving);
    await ok(setLink(a.id, "ol:press-banca-barra", 1, null, leaving));
    await ok(setLink(b.id, "ol:remo-barra", 1, null, leaving));
    await ok(clearLink(b.id, 1, leaving));
    const c = await createExercise("Sentadilla baja", leaving);
    await ok(setLink(c.id, "ol:sentadilla-barra", 1, null, leaving));
    expect(count("exercise_catalog_links", `user_id='${leavingId}'`)).toBe(3);
    const ownerLinks = count("exercise_catalog_links", `user_id='${ownerId}'`);
    expect(ownerLinks).toBeGreaterThan(0);

    const deleted = await leaving.rpc("mobile_delete_account", { p_confirmation: "ELIMINAR" });
    expect(deleted.error).toBeNull();
    expect(deleted.data).toEqual({ status: "deleted" });
    expect(count("exercise_catalog_links", `user_id='${leavingId}'`)).toBe(0);
    expect(count("exercises", `user_id='${leavingId}'`)).toBe(0);
    expect(Number(sql(`select count(*) from auth.users where id='${leavingId}';`))).toBe(0);
    expect(count("exercise_catalog_links", `user_id='${ownerId}'`)).toBe(ownerLinks);
  }, 30_000);

  it("concurrencia: dos escrituras con la misma versión esperada, una gana y la otra ve la verdad o es idempotente", async () => {
    const exercise = await createExercise("Press concurrente");
    const [a, b] = await Promise.all([setLink(exercise.id, "ol:a", 1, null), setLink(exercise.id, "ol:b", 1, null)]);
    const winners = [a, b].filter(result => !result.error), losers = [a, b].filter(result => result.error);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0].error?.code).toBe("PT409");
    expect(losers[0].error?.message).toBe("CATALOG_LINK_CHANGED");
    expect(details(losers[0].error)).toEqual(winners[0].data);
    expect(winners[0].data!.linkVersion).toBe(1);
    expect(JSON.parse(linkRow(exercise.id))).toMatchObject({ catalog_ref: winners[0].data!.link!.catalogRef, link_version: 1 });

    // Mismo destino en paralelo: uno aplica y el otro es el reintento idempotente; la versión sube una sola vez.
    const [c, d] = await Promise.all([setLink(exercise.id, "ol:c", 1, 1), setLink(exercise.id, "ol:c", 1, 1)]);
    expect(c.error).toBeNull();
    expect(d.error).toBeNull();
    expect(c.data).toEqual(d.data);
    expect(c.data!.linkVersion).toBe(2);
    const [e, f] = await Promise.all([clearLink(exercise.id, 2), clearLink(exercise.id, 2)]);
    expect(e.data).toEqual({ link: null, linkVersion: 3 });
    expect(f.data).toEqual({ link: null, linkVersion: 3 });
    expect(JSON.parse(linkRow(exercise.id))).toMatchObject({ catalog_ref: null, link_version: 3 });
  }, 30_000);
});
