// Disposable local Supabase ONLY (F4.2b EXPAND): loopback API and a disposable `ownlevel-receipt-*` database container.
// Skipped without both variables. Synthetic users and data only; never points at a remote project.
// Fija las invariantes de supabase/migrations/20261222120000_exercise_favorites_expand.sql (contrato:
// docs/product/specs/f4-2b-favorites-contract.md, Paso 3).
// OWNLEVEL_FAVORITES_LOCAL_STATUS=<status.json> OWNLEVEL_FAVORITES_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/exercise-favorites.local.test.ts --no-file-parallelism
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_FAVORITES_LOCAL_STATUS, container = process.env.OWNLEVEL_FAVORITES_LOCAL_DB;

type Favorite = { kind: string; id: string; favorite: boolean };
type Outcome = { data: Favorite | null; error: PostgrestError | null };
type Exercise = { id: string; name: string; updatedAt: string };

const MARK = "mobile_mark_training_exercise_favorite", UNMARK = "mobile_unmark_training_exercise_favorite";
const RPCS = [MARK, UNMARK], rpcList = RPCS.map(f => `'${f}'`).join(",");
const identity = (name: string) => ({ name, muscleGroup: "pecho", muscleGroupLabel: null, implement: "Barra", weightMode: null, notes: null });

describe.runIf(!!statusFile && !!container)("Favoritos de ejercicios (F4.2b EXPAND) contra Postgres local descartable", () => {
  let admin: SupabaseClient, owner: SupabaseClient, stranger: SupabaseClient, anonymous: SupabaseClient;
  let ownerId: string, strangerId: string;
  let psql: (input: string) => { status: number | null; stdout: string; stderr: string };
  let sql: (input: string) => string, sqlFails: (input: string) => string;
  let signIn: () => Promise<{ client: SupabaseClient; id: string }>;

  const call = (fn: string, kind: string | null, id: string | null, client = owner) =>
    client.rpc(fn, { p_kind: kind, p_id: id }) as unknown as Promise<Outcome>;
  const mark = (kind: string | null, id: string | null, client = owner) => call(MARK, kind, id, client);
  const unmark = (kind: string | null, id: string | null, client = owner) => call(UNMARK, kind, id, client);
  const ok = async (pending: Promise<Outcome>) => {
    const { data, error } = await pending;
    expect(error).toBeNull();
    return data!;
  };
  const createExercise = async (name: string, client = owner) => {
    const { data, error } = await client.rpc("mobile_create_training_exercise",
      { p_idempotency_key: randomUUID(), p_exercise: { ...identity(name), suggestedSets: null, suggestedReps: null, suggestedWeight: null }, p_routine_ids: [] });
    expect(error).toBeNull();
    return (data as { response_body: { exercise: Exercise } }[])[0].response_body.exercise;
  };
  // Mismo camino que la app: escritura del dueño autenticado sobre su ejercicio.
  const setActive = async (exerciseId: string, active: boolean) => {
    const { data, error } = await owner.from("exercises").update({ is_active: active }).eq("id", exerciseId).select("is_active");
    expect(error).toBeNull();
    expect(data).toEqual([{ is_active: active }]);
  };
  const count = (table: string, where: string) => Number(sql(`select count(*) from public.${table} where ${where};`));
  // Filas completas (id y created_at incluidos), para comparar antes y después.
  const favorites = (where: string) => JSON.parse(sql(`select coalesce(json_agg(f order by f.id), '[]')::text
    from public.exercise_favorites f where ${where};`)) as Record<string, string | null>[];
  const exerciseRow = (id: string) => sql(`select row_to_json(e)::text from public.exercises e where e.id='${id}';`);
  const linkRow = (id: string) => sql(`select coalesce((select row_to_json(l)::text from public.exercise_catalog_links l where l.exercise_id='${id}'), 'none');`);
  const insertRow = (userId: string, kind: string, exerciseId: string | null, ref: string | null) =>
    `insert into public.exercise_favorites(user_id,target_kind,exercise_id,catalog_ref)
      values('${userId}','${kind}',${exerciseId ? `'${exerciseId}'` : "null"},${ref === null ? "null" : `'${ref}'`});`;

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
      const email = `favorites-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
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

  it("ACL: sin anon, sin DML directo, RPC definer con search_path vacío, helpers no ejecutables y RLS activa", async () => {
    const exercise = await createExercise("Press ACL");
    for (const fn of RPCS) expect((await call(fn, "personal", exercise.id, anonymous)).error?.code).toBe("42501");
    expect((await anonymous.from("exercise_favorites").select("*")).error?.code).toBe("42501");
    expect((await owner.from("exercise_favorites").insert({ user_id: ownerId, target_kind: "personal", exercise_id: exercise.id })).error?.code).toBe("42501");
    expect(favorites(`exercise_id='${exercise.id}'`)).toEqual([]);
    await ok(mark("personal", exercise.id));
    const before = favorites(`exercise_id='${exercise.id}'`);
    expect(before).toHaveLength(1);
    expect((await owner.from("exercise_favorites").update({ created_at: "2020-01-01T00:00:00Z" }).eq("exercise_id", exercise.id)).error?.code).toBe("42501");
    expect((await owner.from("exercise_favorites").delete().eq("exercise_id", exercise.id)).error?.code).toBe("42501");
    expect(favorites(`exercise_id='${exercise.id}'`)).toEqual(before);

    expect(sql(`select count(*), bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in (${rpcList});`)).toBe("2|t");
    expect(sql(`select bool_or(has_function_privilege('anon', p.oid, 'execute')), bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in (${rpcList});`)).toBe("f|t");
    expect(sql(`select count(*), bool_and(proconfig @> array['search_path=""']),
      bool_or(has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='ownlevel_private' and p.proname='exercise_favorite_target')
         or (n.nspname='public' and p.proname='exercise_favorites_enforce_owner');`)).toBe("2|t|f");
    expect(sql(`select relrowsecurity from pg_class where oid='public.exercise_favorites'::regclass;`)).toBe("t");
    expect(sql(`select string_agg(polname || ':' || polcmd::text, ',') from pg_policy where polrelid='public.exercise_favorites'::regclass;`)).toBe("exercise_favorites_select_own:r");
    expect(sql(`select has_table_privilege('authenticated','public.exercise_favorites','select'),
      has_table_privilege('authenticated','public.exercise_favorites','insert,update,delete,truncate'),
      has_table_privilege('anon','public.exercise_favorites','select,insert,update,delete,truncate');`)).toBe("t|f|f");
  }, 30_000);

  it("RLS entre usuarios: no lee, no marca ni desmarca lo ajeno, y el disparador frena el UUID ajeno", async () => {
    const exercise = await createExercise("Press RLS"), other = await createExercise("Press RLS sin marcar");
    const ref = "ol:press-rls";
    expect(await ok(mark("personal", exercise.id))).toEqual({ kind: "personal", id: exercise.id, favorite: true });
    await ok(mark("catalog", ref));
    const before = favorites(`user_id='${ownerId}'`);
    expect((await owner.from("exercise_favorites").select("id").eq("exercise_id", exercise.id)).data).toHaveLength(1);
    expect((await stranger.from("exercise_favorites").select("*")).data).toEqual([]);
    for (const id of [exercise.id, other.id]) for (const attempt of [mark("personal", id, stranger), unmark("personal", id, stranger)]) {
      const { data, error } = await attempt;
      expect(data).toBeNull();
      expect(error?.code).toBe("P0002");
      expect(error?.message).toBe("TRAINING_EXERCISE_NOT_FOUND");
    }
    // Inexistente y ajeno responden igual: no se filtra la existencia.
    expect((await mark("personal", randomUUID(), stranger)).error).toMatchObject({ code: "P0002", message: "TRAINING_EXERCISE_NOT_FOUND" });

    // La misma referencia de catálogo es independiente por usuario.
    await ok(mark("catalog", ref, stranger));
    expect((await stranger.from("exercise_favorites").select("user_id,catalog_ref")).data).toEqual([{ user_id: strangerId, catalog_ref: ref }]);
    await ok(unmark("catalog", ref, stranger));
    expect(count("exercise_favorites", `user_id='${strangerId}'`)).toBe(0);
    expect(favorites(`user_id='${ownerId}'`)).toEqual(before);

    // Ni siquiera con postgres: una fila de otro usuario no puede apuntar a este ejercicio.
    expect(sqlFails(insertRow(strangerId, "personal", other.id, null))).toMatch(/ERROR: {2}42501/);
    expect(sqlFails(`update public.exercise_favorites set user_id='${strangerId}' where exercise_id='${exercise.id}';`)).toMatch(/ERROR: {2}42501/);
    const foreign = await createExercise("Press de otra cuenta", stranger);
    expect(sqlFails(`update public.exercise_favorites set exercise_id='${foreign.id}' where exercise_id='${exercise.id}';`)).toMatch(/ERROR: {2}42501/);
    expect(sqlFails(insertRow(ownerId, "personal", randomUUID(), null))).toMatch(/ERROR: {2}23503/);
    expect(favorites(`user_id='${ownerId}'`)).toEqual(before);
    expect(count("exercise_favorites", `user_id='${strangerId}'`)).toBe(0);
  }, 30_000);

  it("CHECK por SQL directo: exclusividad, tipo inventado, formato de la referencia y únicos", async () => {
    const exercise = await createExercise("Press exclusividad");
    const total = count("exercise_favorites", "true");
    const exclusive: [string, string | null, string | null][] = [
      ["personal", exercise.id, "ol:press"], ["catalog", exercise.id, "ol:press"], // ambos
      ["personal", null, null], ["catalog", null, null], // ninguno
      ["personal", null, "ol:press"], ["catalog", exercise.id, null], // cruzado
    ];
    for (const [kind, id, ref] of exclusive) {
      const error = sqlFails(insertRow(ownerId, kind, id, ref));
      expect(error).toMatch(/ERROR: {2}23514/);
      expect(error).toContain("exercise_favorites_target_exclusive");
    }
    for (const kind of ["routine", "", "Personal"]) expect(sqlFails(insertRow(ownerId, kind, exercise.id, null))).toMatch(/ERROR: {2}23514/);
    expect(sqlFails(`insert into public.exercise_favorites(user_id,exercise_id) values('${ownerId}','${exercise.id}');`)).toMatch(/ERROR: {2}23502/);
    for (const ref of ["press", "OL:press", "ol:", "ol:-x", "ol:Press", "ol:a_b", "ol:a b", "ol:press\n", `ol:${"a".repeat(81)}`]) {
      const error = sqlFails(insertRow(ownerId, "catalog", null, ref));
      expect(error).toMatch(/ERROR: {2}23514/);
      expect(error).toContain("exercise_favorites_ref_format");
    }
    expect(count("exercise_favorites", "true")).toBe(total);

    sql(insertRow(ownerId, "personal", exercise.id, null) + insertRow(ownerId, "catalog", null, "ol:press-unico"));
    expect(sqlFails(insertRow(ownerId, "personal", exercise.id, null))).toMatch(/ERROR: {2}23505/);
    expect(sqlFails(insertRow(ownerId, "catalog", null, "ol:press-unico"))).toMatch(/ERROR: {2}23505/);
    expect(count("exercise_favorites", "true")).toBe(total + 2);
  }, 30_000);

  it("entrada inválida: marcar y desmarcar → 22023 INVALID_FAVORITE y nada escrito", async () => {
    const exercise = await createExercise("Press inválido");
    await ok(mark("catalog", "ol:press-invalido"));
    const before = favorites(`user_id='${ownerId}'`);
    const bad: [string | null, string | null][] = [
      [null, null], [null, exercise.id], [null, "ol:press"], ["personal", null], ["catalog", null],
      ["routine", exercise.id], ["", exercise.id], ["Personal", exercise.id], ["CATALOG", "ol:press"],
      ["personal", "ol:press"], ["catalog", exercise.id],
      ["catalog", "press"], ["catalog", "OL:press"], ["catalog", "ol:Press-Invalido"], ["catalog", "ol:"], ["catalog", "ol:-x"], ["catalog", "ol:a_b"],
      ["catalog", " ol:press"], ["catalog", "ol:press\n"], ["catalog", ""], ["catalog", `ol:${"a".repeat(81)}`],
      ["personal", ""], ["personal", "no-es-uuid"], ["personal", exercise.id.slice(1)], ["personal", `${exercise.id}0`], ["personal", exercise.id.replaceAll("-", "")],
      ["personal", `{${exercise.id}}`], ["personal", `${exercise.id}\n`], ["personal", `g${exercise.id.slice(1)}`],
    ];
    for (const [kind, id] of bad) for (const fn of RPCS) {
      const { data, error } = await call(fn, kind, id);
      expect(data, `${fn} ${kind} ${id}`).toBeNull();
      expect(error?.code, `${fn} ${kind} ${id}`).toBe("22023");
      expect(error?.message).toContain("INVALID_FAVORITE");
    }
    expect(favorites(`user_id='${ownerId}'`)).toEqual(before);
    // Bordes válidos: slug de 80 caracteres y uuid en mayúsculas, que se responde y guarda canónico.
    const longest = `ol:${"a".repeat(80)}`;
    expect(await ok(mark("catalog", longest))).toEqual({ kind: "catalog", id: longest, favorite: true });
    expect(await ok(mark("personal", exercise.id.toUpperCase()))).toEqual({ kind: "personal", id: exercise.id, favorite: true });
    expect(await ok(mark("personal", exercise.id))).toEqual({ kind: "personal", id: exercise.id, favorite: true });
    expect(count("exercise_favorites", `exercise_id='${exercise.id}'`)).toBe(1);
  }, 60_000);

  it("idempotencia: repetir y en paralelo da la misma respuesta, una sola fila y la original", async () => {
    const exercise = await createExercise("Press idempotente");
    const targets = [["personal", exercise.id, `exercise_id='${exercise.id}'`],
      ["catalog", "ol:press-idempotente", `user_id='${ownerId}' and catalog_ref='ol:press-idempotente'`]] as const;
    for (const [kind, id, where] of targets) {
      const on = { kind, id, favorite: true }, off = { kind, id, favorite: false };
      // Desmarcar lo que nunca se marcó también es éxito.
      expect(await ok(unmark(kind, id))).toEqual(off);
      expect(await ok(mark(kind, id))).toEqual(on);
      const first = favorites(where);
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({ user_id: ownerId, target_kind: kind,
        exercise_id: kind === "personal" ? id : null, catalog_ref: kind === "catalog" ? id : null });
      expect(await ok(mark(kind, id))).toEqual(on);
      expect(favorites(where)).toEqual(first); // mismo id y mismo created_at
      expect(await ok(unmark(kind, id))).toEqual(off);
      expect(await ok(unmark(kind, id))).toEqual(off);
      expect(favorites(where)).toEqual([]);

      expect(await Promise.all(Array.from({ length: 6 }, () => ok(mark(kind, id))))).toEqual(Array(6).fill(on));
      expect(favorites(where)).toHaveLength(1);
      expect(await Promise.all(Array.from({ length: 6 }, () => ok(unmark(kind, id))))).toEqual(Array(6).fill(off));
      expect(favorites(where)).toEqual([]);
      // Marcar y desmarcar cruzados: sin errores ni duplicados, gane quien gane.
      await Promise.all([ok(mark(kind, id)), ok(unmark(kind, id)), ok(mark(kind, id)), ok(unmark(kind, id))]);
      expect(favorites(where).length).toBeLessThanOrEqual(1);
    }
  }, 60_000);

  it("espacios separados: vincular, cambiar y desvincular no crea ni borra favoritos de ninguno", async () => {
    const ref = "ol:press-espacios", mine = await createExercise("Press espacios marcado"), bare = await createExercise("Press espacios sin marcar");
    const setLink = async (id: string, catalogRef: string, expected: number | null) => expect((await owner.rpc("mobile_set_training_exercise_catalog_link",
      { p_exercise_id: id, p_catalog_ref: catalogRef, p_catalog_version: 1, p_expected_link_version: expected })).error).toBeNull();
    const clearLink = async (id: string, expected: number) => expect((await owner.rpc("mobile_clear_training_exercise_catalog_link",
      { p_exercise_id: id, p_expected_link_version: expected })).error).toBeNull();
    const all = () => favorites(`user_id='${ownerId}'`);

    // Solo el propio marcado: vincular no marca la referencia.
    await ok(mark("personal", mine.id));
    let before = all();
    await setLink(mine.id, ref, null);
    expect(all()).toEqual(before);
    await setLink(mine.id, "ol:press-espacios-dos", 1);
    expect(all()).toEqual(before);
    await clearLink(mine.id, 2);
    expect(all()).toEqual(before);

    // Solo la referencia marcada: vincularla no marca el propio, y desvincular no la borra.
    await ok(mark("catalog", ref));
    before = all();
    await setLink(bare.id, ref, null);
    expect(all()).toEqual(before);
    expect(count("exercise_favorites", `exercise_id='${bare.id}'`)).toBe(0);
    await clearLink(bare.id, 1);
    expect(all()).toEqual(before);

    // Los dos marcados y vinculados entre sí: desmarcar uno deja el otro.
    await setLink(mine.id, ref, 3);
    await ok(unmark("catalog", ref));
    expect(count("exercise_favorites", `exercise_id='${mine.id}'`)).toBe(1);
    await ok(mark("catalog", ref));
    await ok(unmark("personal", mine.id));
    expect(count("exercise_favorites", `user_id='${ownerId}' and catalog_ref='${ref}'`)).toBe(1);
    expect(count("exercise_favorites", `exercise_id='${mine.id}'`)).toBe(0);
  }, 30_000);

  it("identidad: marcar y desmarcar no cambian exercises ni el vínculo, y el CAS de identidad sigue valiendo", async () => {
    const exercise = await createExercise("Press CAS favorito");
    expect((await owner.rpc("mobile_set_training_exercise_catalog_link",
      { p_exercise_id: exercise.id, p_catalog_ref: "ol:press-cas", p_catalog_version: 1, p_expected_link_version: null })).error).toBeNull();
    const read = await owner.from("exercises").select("id,updated_at").eq("id", exercise.id).single();
    expect(read.error).toBeNull();
    expect(read.data!.updated_at).toBeTruthy();
    const row = exerciseRow(exercise.id), link = linkRow(exercise.id);
    expect(link).not.toBe("none");
    for (const step of [() => mark("personal", exercise.id), () => mark("personal", exercise.id), () => unmark("personal", exercise.id),
      () => mark("catalog", "ol:press-cas"), () => unmark("catalog", "ol:press-cas"), () => mark("personal", exercise.id)]) {
      await ok(step());
      expect(exerciseRow(exercise.id)).toBe(row);
      expect(linkRow(exercise.id)).toBe(link);
    }
    const favorite = favorites(`exercise_id='${exercise.id}'`);
    expect(favorite).toHaveLength(1);
    const { data, error } = await owner.rpc("mobile_update_training_exercise_identity",
      { p_exercise_id: exercise.id, p_exercise: identity("Press CAS renombrado"), p_expected_updated_at: read.data!.updated_at });
    expect(error).toBeNull();
    expect((data as { exercise: { id: string; name: string } }).exercise).toMatchObject({ id: exercise.id, name: "PRESS CAS RENOMBRADO" });
    // El favorito tampoco se movió con la edición de identidad.
    expect(favorites(`exercise_id='${exercise.id}'`)).toEqual(favorite);
  }, 30_000);

  it("archivado: conserva el favorito al archivar y restaurar, y se puede marcar y desmarcar", async () => {
    const kept = await createExercise("Press archivado conserva"), other = await createExercise("Press archivado cambia");
    await ok(mark("personal", kept.id));
    const before = favorites(`exercise_id='${kept.id}'`);
    await setActive(kept.id, false);
    await setActive(other.id, false);
    expect(favorites(`exercise_id='${kept.id}'`)).toEqual(before);

    expect(await ok(mark("personal", other.id))).toEqual({ kind: "personal", id: other.id, favorite: true });
    expect(count("exercise_favorites", `exercise_id='${other.id}'`)).toBe(1);
    expect(await ok(unmark("personal", other.id))).toEqual({ kind: "personal", id: other.id, favorite: false });
    expect(count("exercise_favorites", `exercise_id='${other.id}'`)).toBe(0);
    expect(sql(`select is_active from public.exercises where id='${other.id}';`)).toBe("f");

    await setActive(kept.id, true);
    expect(favorites(`exercise_id='${kept.id}'`)).toEqual(before);
  }, 30_000);

  it("borrar el ejercicio (fila física) arrastra su favorito y solo el suyo", async () => {
    const exercise = await createExercise("Press borrado"), other = await createExercise("Press que queda");
    await ok(mark("personal", exercise.id));
    await ok(mark("personal", other.id));
    await ok(mark("catalog", "ol:press-borrado"));
    const rest = favorites(`user_id='${ownerId}' and exercise_id is distinct from '${exercise.id}'`);
    expect(count("exercise_favorites", `exercise_id='${exercise.id}'`)).toBe(1);
    sql(`delete from public.exercises where id='${exercise.id}';`);
    expect(count("exercises", `id='${exercise.id}'`)).toBe(0);
    expect(count("exercise_favorites", `exercise_id='${exercise.id}'`)).toBe(0);
    expect(favorites(`user_id='${ownerId}'`)).toEqual(rest);
  });

  it("baja de cuenta: favoritos, después vínculos, después ejercicios; no quedan filas y la otra cuenta queda intacta", async () => {
    const definition = sql(`select pg_get_functiondef('ownlevel_private.delete_account(text)'::regprocedure);`);
    const order = ["exercise_favorites", "exercise_catalog_links", "exercises"].map(table => definition.indexOf(`delete from public.${table} where user_id=u;`));
    expect(order[0]).toBeGreaterThan(-1);
    expect(order[1]).toBeGreaterThan(order[0]);
    expect(order[2]).toBeGreaterThan(order[1]);
    expect(definition.split("public.exercise_favorites")).toHaveLength(2);

    const { client: leaving, id: leavingId } = await signIn();
    const exercise = await createExercise("Press baja", leaving);
    expect((await leaving.rpc("mobile_set_training_exercise_catalog_link",
      { p_exercise_id: exercise.id, p_catalog_ref: "ol:press-baja", p_catalog_version: 1, p_expected_link_version: null })).error).toBeNull();
    await ok(mark("personal", exercise.id, leaving));
    await ok(mark("catalog", "ol:press-baja", leaving));
    await ok(mark("catalog", "ol:press-baja"));
    expect(count("exercise_favorites", `user_id='${leavingId}'`)).toBe(2);
    const others = favorites(`user_id<>'${leavingId}'`);
    expect(others.some(row => row.user_id === ownerId)).toBe(true);

    const deleted = await leaving.rpc("mobile_delete_account", { p_confirmation: "ELIMINAR" });
    expect(deleted.error).toBeNull();
    expect(deleted.data).toEqual({ status: "deleted" });
    for (const table of ["exercise_favorites", "exercise_catalog_links", "exercises"]) expect(count(table, `user_id='${leavingId}'`)).toBe(0);
    expect(Number(sql(`select count(*) from auth.users where id='${leavingId}';`))).toBe(0);
    expect(favorites("true")).toEqual(others);

    // Con el token todavía vigente tampoco se recrea nada.
    expect((await mark("personal", exercise.id, leaving)).error?.code).toBe("P0002");
    expect((await mark("catalog", "ol:press-baja", leaving)).error).toBeTruthy();
    expect(count("exercise_favorites", `user_id='${leavingId}'`)).toBe(0);
  }, 30_000);
});
