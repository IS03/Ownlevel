// Disposable local Supabase ONLY (F1.1a #774): loopback API and a disposable `ownlevel-receipt-*` database container.
// Skipped without both variables. Synthetic users and data only; never points at a remote project.
// OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS=<status.json> OWNLEVEL_SUPPLEMENTS_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/supplements.local.test.ts
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS, container = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_DB;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- recibos JSON sintéticos inspeccionados en profundidad por las aserciones.
type Receipt = { status: number; body: Record<string, any>; replayed: boolean };
type Schedule = { frequency: string; weekdays: number | null; unit: string; customUnitLabel: string | null; equivalence: null | { quantity: number; unit: string }; slots: { slotKey: string | null; moment: string; localTime: string | null; dose: number }[] };

const daily = (doses = [1, 1], unit = "capsule"): Schedule => ({ frequency: "daily", weekdays: null, unit, customUnitLabel: null, equivalence: null,
  slots: doses.map((dose, i) => ({ slotKey: null, moment: i === 0 ? "midday" : "dinner", localTime: null, dose })) });
const conditional = (frequency: "training" | "rest", dose = 5): Schedule => ({ frequency, weekdays: null, unit: "g", customUnitLabel: null, equivalence: null,
  slots: [{ slotKey: null, moment: "post_workout", localTime: null, dose }] });

describe.runIf(!!statusFile && !!container)("Suplementos F1.1a contra Postgres local descartable", () => {
  let admin: SupabaseClient, owner: SupabaseClient, stranger: SupabaseClient, anonymous: SupabaseClient;
  let ownerId: string, strangerId: string, sql: (input: string) => string, today: string, yesterday: string, tomorrow: string;
  const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

  const call = async (client: SupabaseClient, fn: string, intent: Record<string, unknown>): Promise<Receipt & { error?: { code: string; message: string } }> => {
    const { data, error } = await client.rpc(fn, { p_intent: intent });
    if (error) { return { status: 0, body: {}, replayed: false, error: { code: error.code, message: error.message } }; }
    const row = data[0];
    return { status: row.response_status, body: row.response_body, replayed: row.replayed };
  };
  const mutate = (intent: Record<string, unknown>, client = owner) => call(client, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), ...intent });
  const register = (date: string, items: Record<string, unknown>[], key: string = randomUUID(), client = owner) =>
    call(client, "mobile_register_supplement_events", { idempotencyKey: key, date, items });
  const day = async (date: string, client = owner) => {
    const { data, error } = await client.rpc("mobile_read_supplements_day", { p_date: date });
    if (error) throw error;
    return data as { context: { value: string | null; source: string | null; manual: { updatedAt: string } | null; revision: string };
      supplements: { id: string; updatedAt: string; scheduleRevision: string; version: { id: string; slots: { slotKey: string; dose: number }[] } | null; slotRevisions: Record<string, string>; events: { id: string; kind: string; quantity: number | null; slotKey: string | null; updatedAt: string; operationId: string; context: { value: string | null; source: string | null } }[] }[] };
  };
  const supp = async (date: string, id: string, client = owner) => (await day(date, client)).supplements.find(item => item.id === id)!;
  const create = async (name: string, schedule: Schedule = daily(), effectiveFrom = today) => {
    const r = await mutate({ operation: "create", name, iconKey: "capsule", effectiveFrom, schedule });
    expect(r.status).toBe(201);
    return r.body.supplement as { id: string; updatedAt: string; versions: { id: string; slots: { slotKey: string }[] }[] };
  };
  const consume = async (date: string, id: string, slotKey: string | null, quantity: number, unit = "capsule") => {
    const s = await supp(date, id);
    return { supplementId: id, kind: "consume", slotKey, quantity, unit, customUnitLabel: null, declaredTime: null,
      revision: slotKey ? s.slotRevisions[slotKey] : s.scheduleRevision };
  };
  const skip = async (date: string, id: string, slotKey: string, kind: "skip_slot" | "skip_remainder") => ({
    supplementId: id, kind, slotKey, quantity: null, unit: null, customUnitLabel: null, declaredTime: null,
    revision: (await supp(date, id)).slotRevisions[slotKey] });
  const count = (table: string, where = `user_id='${ownerId}'`) => Number(sql(`select count(*) from public.${table} where ${where};`));

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    sql = (input: string) => {
      const run = spawnSync("docker", ["exec", "-i", container!, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"], { input, encoding: "utf8" });
      if (run.status !== 0) throw Error(run.stderr || run.stdout);
      return run.stdout.trim();
    };
    admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `supplements-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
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
    today = sql("select ownlevel_private.supp_today();"); yesterday = shift(today, -1); tomorrow = shift(today, 1);
    // Las rutas HTTP reales usan la configuración pública del proyecto: acá, el Supabase local de loopback.
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
  }, 60_000);

  it("ACL: sin anon, sin DML directo, RPC con search_path vacío y helpers privados", async () => {
    expect((await anonymous.rpc("mobile_read_supplements")).error).toBeTruthy();
    expect((await call(anonymous, "mobile_mutate_supplement", { idempotencyKey: "x" })).error).toBeTruthy();
    expect((await owner.from("supplements").insert({ user_id: ownerId, name: "X", icon_key: "pill", sort_order: 0 })).error?.code).toBe("42501");
    expect((await owner.from("supplement_day_contexts").insert({ user_id: ownerId, log_date: today, context: "rest" })).error?.code).toBe("42501");
    expect((await owner.from("supplement_operation_resources").select("*")).error?.code).toBe("42501");
    expect(sql(`select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc where proname in
      ('mobile_read_supplements','mobile_read_supplements_day','mobile_mutate_supplement','mobile_register_supplement_events',
       'mobile_correct_supplement_event','mobile_undo_supplement_operation','mobile_set_supplement_day_context');`)).toBe("t");
    expect(sql(`select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='ownlevel_private' and p.proname like 'supp%';`)).toBe("f");
    expect(sql(`select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p where p.proname like 'mobile%supplement%';`)).toBe("f");
  });

  it("C3: alta solo desde hoy; replay, clave reutilizada y CAS del catálogo", async () => {
    const past = await mutate({ operation: "create", name: "Creatina", iconKey: "powder", effectiveFrom: yesterday, schedule: daily([5], "g") });
    expect(past.error?.message).toBe("EFFECTIVE_FROM_IN_PAST");
    const intent = { operation: "create", name: "  Omega   3 ", iconKey: "capsule", effectiveFrom: today, schedule: daily(), idempotencyKey: randomUUID() };
    const first = await call(owner, "mobile_mutate_supplement", intent);
    expect(first.status).toBe(201); expect(first.body.supplement.name).toBe("Omega 3");
    expect(first.body.supplement.versions[0].slots).toHaveLength(2);
    const replay = await call(owner, "mobile_mutate_supplement", intent);
    expect(replay).toEqual({ ...first, replayed: true });
    expect((await call(owner, "mobile_mutate_supplement", { ...intent, name: "Otro" })).body.error).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(count("supplements", `user_id='${ownerId}' and name='Omega 3'`)).toBe(1);
    const stale = await mutate({ operation: "edit", supplementId: first.body.supplement.id, expectedUpdatedAt: "2020-01-01T00:00:00Z", name: "X", iconKey: "pill" });
    expect(stale.status).toBe(409); expect(stale.body.error).toBe("SUPPLEMENT_CHANGED");
    // Separación de cuentas: ni lectura ni escritura cruzada.
    expect((await stranger.from("supplements").select("id")).data).toEqual([]);
    expect((await mutate({ operation: "archive", supplementId: first.body.supplement.id, expectedUpdatedAt: first.body.supplement.updatedAt }, stranger)).status).toBe(404);
    expect(() => sql(`insert into public.supplement_events(user_id,supplement_id,log_date,kind,quantity,unit,time_source,operation_id,operation_size)
      values('${strangerId}','${first.body.supplement.id}','${today}','consume',1,'capsule','unknown',gen_random_uuid(),1);`)).toThrow(/foreign key/);
  });

  it("C4: dos parciales concurrentes con la misma revisión; grupo todo o nada; replay sin reevaluar", async () => {
    const s = await create("Magnesio", daily([2, 2]));
    const [a, b] = s.versions[0].slots.map(slot => slot.slotKey);
    const item = await consume(today, s.id, a, 1);
    const results = await Promise.all([register(today, [item]), register(today, [item])]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    expect(results.find(r => r.status === 409)!.body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    expect(sql(`select trim_scale(sum(quantity)) from public.supplement_events where supplement_id='${s.id}' and voided_at is null;`)).toBe("1");
    // Grupo: el slot b está fresco, el a quedó viejo → nada se escribe.
    const before = count("supplement_events");
    const stale = await register(today, [await consume(today, s.id, b, 2), item]);
    expect(stale.status).toBe(409); expect(stale.body.date).toBe(today);
    expect(count("supplement_events")).toBe(before);
    // Replay idéntico tras cambios del día: recibo original, ninguna fila nueva.
    const key = randomUUID(), fresh = [await consume(today, s.id, b, 2)];
    const done = await register(today, fresh, key);
    expect(done.status).toBe(201);
    await register(today, [await consume(today, s.id, a, 1)]);
    const again = await register(today, fresh, key);
    expect(again).toEqual({ ...done, replayed: true });
    expect(count("supplement_events", `supplement_id='${s.id}'`)).toBe(3);
    expect((await register(tomorrow, [await consume(today, s.id, null, 1)])).error?.message).toBe("FUTURE_DATE");
  });

  it("Hoy no, restante omitido, corrección con CAS y Deshacer exacto", async () => {
    const s = await create("Vitamina D", daily([4]));
    const slot = s.versions[0].slots[0].slotKey;
    const partial = await register(today, [await consume(today, s.id, slot, 1)]);
    const skipSlot = await register(today, [await skip(today, s.id, slot, "skip_slot")]);
    expect(skipSlot.body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    const remainder = await register(today, [await skip(today, s.id, slot, "skip_remainder")]);
    expect(remainder.status).toBe(201);
    // Deshacer el consumo dejaría un restante omitido sin consumo positivo.
    const ev = partial.body.events[0];
    const blocked = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: partial.body.operationId, events: [{ id: ev.id, updatedAt: ev.updatedAt }] });
    expect(blocked.body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    // Corrección: CAS por updated_at.
    const correct = (expectedUpdatedAt: string, key = randomUUID()) => call(owner, "mobile_correct_supplement_event",
      { idempotencyKey: key, eventId: ev.id, expectedUpdatedAt, quantity: 1.5, declaredTime: "08:30" });
    expect((await correct("2020-01-01T00:00:00Z")).body.error).toBe("SUPPLEMENT_EVENT_CHANGED");
    const fixed = await correct(ev.updatedAt);
    expect(fixed.status).toBe(200); expect(fixed.body.event).toMatchObject({ quantity: 1.5, declaredTime: "08:30", timeSource: "declared" });
    // Deshacer con el updated_at del recibo original: el evento fue corregido → conflicto, nada anulado.
    const undoRemainder = remainder.body.events[0];
    const conflict = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: partial.body.operationId, events: [{ id: ev.id, updatedAt: ev.updatedAt }] });
    expect(conflict.body.error).toBe("SUPPLEMENT_EVENT_CHANGED");
    const undoKey = randomUUID(), undoIntent = { idempotencyKey: undoKey, operationId: remainder.body.operationId, events: [{ id: undoRemainder.id, updatedAt: undoRemainder.updatedAt }] };
    const undone = await call(owner, "mobile_undo_supplement_operation", undoIntent);
    expect(undone.status).toBe(200);
    expect(await call(owner, "mobile_undo_supplement_operation", undoIntent)).toEqual({ ...undone, replayed: true });
    expect((await call(owner, "mobile_undo_supplement_operation", { ...undoIntent, idempotencyKey: randomUUID() })).body.error).toBe("SUPPLEMENT_EVENT_CHANGED");
    expect(count("supplement_events", `supplement_id='${s.id}' and voided_at is null`)).toBe(1);
    expect(count("supplement_events", `supplement_id='${s.id}'`)).toBe(2);
  });

  it("C2: vigencia hoy con eventos → mañana; futuras se reemplazan; sin solapamiento; slot retirado conserva historia", async () => {
    const s = await create("Zinc", daily([1, 1]));
    const [a, b] = s.versions[0].slots.map(slot => slot.slotKey);
    // Historia simulada: la pauta empezó hace 3 días (fixture), con un consumo ayer en b.
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -3)}' where id='${s.versions[0].id}';`);
    const yesterdayEvent = (await register(yesterday, [await consume(yesterday, s.id, b, 1)])).body.events[0];
    await register(today, [await consume(today, s.id, a, 1)]);
    let current = (await supp(today, s.id)).updatedAt;
    const schedule = (effectiveFrom: string, sched: Schedule) => mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: current, effectiveFrom, schedule: sched });
    const keepA: Schedule = { ...daily([2]), slots: [{ slotKey: a, moment: "midday", localTime: "13:00", dose: 2 }] };
    const observed = await schedule(today, keepA);
    expect(observed.status).toBe(409); expect(observed.body).toMatchObject({ error: "SUPPLEMENT_SCHEDULE_DAY_OBSERVED", suggestedEffectiveFrom: tomorrow });
    const ok = await schedule(tomorrow, keepA);
    expect(ok.status).toBe(200); current = ok.body.supplement.updatedAt;
    const later = await schedule(shift(today, 5), { ...keepA, slots: [{ ...keepA.slots[0], dose: 3 }] });
    expect(later.status).toBe(200); current = later.body.supplement.updatedAt;
    const replaced = await schedule(shift(today, 3), { ...keepA, slots: [{ ...keepA.slots[0], dose: 4 }] });
    expect(replaced.status).toBe(200);
    expect(sql(`select string_agg(effective_from||'..'||coalesce(effective_to::text,''), ',' order by effective_from) from public.supplement_schedule_versions where supplement_id='${s.id}';`))
      .toBe(`${shift(today, -3)}..${tomorrow},${tomorrow}..${shift(today, 3)},${shift(today, 3)}..`);
    // Hoy y ayer conservan versión, dosis y slots; el slot b retirado sigue existiendo en su historia.
    expect((await supp(today, s.id)).version!.id).toBe(s.versions[0].id);
    expect((await supp(yesterday, s.id)).version!.slots.map(slot => slot.slotKey)).toEqual([a, b]);
    expect((await supp(tomorrow, s.id)).version!.slots.map(slot => slot.slotKey)).toEqual([a]);
    const corrected = await call(owner, "mobile_correct_supplement_event", { idempotencyKey: randomUUID(), eventId: yesterdayEvent.id, expectedUpdatedAt: yesterdayEvent.updatedAt, quantity: 0.5, declaredTime: null });
    expect(corrected.body.event).toMatchObject({ date: yesterday, slotKey: b, scheduleVersionId: s.versions[0].id, quantity: 0.5 });
    expect(() => sql(`insert into public.supplement_schedule_versions(user_id,supplement_id,effective_from,frequency,unit) values('${ownerId}','${s.id}','${tomorrow}','daily','capsule');`)).toThrow(/OVERLAP/);
    // Sin eventos hoy, la vigencia hoy se acepta.
    const quiet = await create("Hierro", daily([1]));
    const now = await mutate({ operation: "schedule", supplementId: quiet.id, expectedUpdatedAt: quiet.updatedAt, effectiveFrom: today, schedule: daily([2]) });
    expect(now.status).toBe(200); expect((await supp(today, quiet.id)).version!.slots[0].dose).toBe(2);
    // C3: consumo anterior a la pauta = fuera de pauta explícito, sin crear versiones.
    const before = await register(shift(today, -10), [await consume(shift(today, -10), quiet.id, null, 1)]);
    expect(before.status).toBe(201); expect(before.body.events[0].slotKey).toBeNull();
    expect((await supp(shift(today, -10), quiet.id)).version).toBeNull();
  });

  it("C1: prioridad sesión > manual > gym_override, sin escribir Entrenar ni day_logs; revisión de contexto", async () => {
    const s = await create("Creatina", conditional("training"));
    const slot = s.versions[0].slots[0].slotKey;
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -6)}' where id='${s.versions[0].id}';`);
    const d1 = shift(today, -1), d2 = shift(today, -2), d3 = shift(today, -3);
    // gym_override solo admite null o true (CHECK existente): «false» no existe como evidencia de descanso.
    sql(`insert into public.day_logs(user_id,log_date,gym_override,gym_override_source,gym_override_reason)
      values('${ownerId}','${d1}',null,null,null),('${ownerId}','${d2}',true,'manual_web','sintético'),('${ownerId}','${d3}',null,null,null)
      on conflict (user_id,log_date) do update set gym_override=excluded.gym_override,gym_override_source=excluded.gym_override_source,gym_override_reason=excluded.gym_override_reason;`);
    const dayLogs = () => sql(`select string_agg(id||updated_at::text||coalesce(gym_override::text,'-'), ',' order by log_date) from public.day_logs where user_id='${ownerId}';`);
    const sessions = () => sql(`select count(*)||max(updated_at)::text from public.workout_sessions where user_id='${ownerId}';`);
    const untouched = [dayLogs(), sessions()];
    expect((await day(d3)).context).toMatchObject({ value: null, source: null });
    expect((await day(d2)).context).toMatchObject({ value: "training", source: "nutrition" });
    const setContext = async (date: string, context: string | null) => call(owner, "mobile_set_supplement_day_context",
      { idempotencyKey: randomUUID(), date, context, expectedUpdatedAt: (await day(date)).context.manual?.updatedAt ?? null });
    expect((await setContext(d2, "rest")).body.context).toMatchObject({ value: "rest", source: "manual" });
    // Desconocido → registro disponible; luego descanso manual: la revisión del slot condicional cambia.
    const unknownItem = await consume(d1, s.id, slot, 5, "g");
    expect((await setContext(d1, "rest")).status).toBe(200);
    expect((await register(d1, [unknownItem])).body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    const consumed = await register(d1, [await consume(d1, s.id, slot, 5, "g")]);
    expect(consumed.body.events[0].context).toEqual({ value: "rest", source: "manual" });
    expect([dayLogs(), sessions()]).toEqual(untouched);
    // Sesión real gana sobre el descanso manual; descartarla devuelve el manual. El snapshot no cambia.
    const session = randomUUID();
    sql(`select set_config('request.jwt.claims','{"sub":"${ownerId}","role":"authenticated"}',false);
      insert into public.workout_sessions(id,user_id,day_log_id,status,ended_at) select '${session}','${ownerId}',id,'completed',now() from public.day_logs where user_id='${ownerId}' and log_date='${d1}';`);
    expect((await day(d1)).context).toMatchObject({ value: "training", source: "session", manual: { } });
    sql(`select set_config('request.jwt.claims','{"sub":"${ownerId}","role":"authenticated"}',false); update public.workout_sessions set status='discarded' where id='${session}';`);
    expect((await day(d1)).context).toMatchObject({ value: "rest", source: "manual" });
    expect((await supp(d1, s.id)).events[0].context).toEqual({ value: "rest", source: "manual" });
    // CAS del contexto manual (las fixtures de Entrenar de arriba no cuentan como escrituras de Suplementos).
    const afterFixtures = [dayLogs(), sessions()];
    const staleContext = await call(owner, "mobile_set_supplement_day_context", { idempotencyKey: randomUUID(), date: d1, context: null, expectedUpdatedAt: null });
    expect(staleContext.body.error).toBe("SUPPLEMENT_CONTEXT_CHANGED");
    expect((await setContext(d1, null)).status).toBe(200);
    expect((await day(d1)).context.value).toBeNull();
    expect([dayLogs(), sessions()]).toEqual(afterFixtures);
  });

  it("C4: gym_override cambiado desde Web durante un registro queda serializado por la fila del día", async () => {
    const s = await create("Beta alanina", conditional("training", 3));
    const slot = s.versions[0].slots[0].slotKey;
    sql(`insert into public.day_logs(user_id,log_date) values('${ownerId}','${today}') on conflict do nothing;`);
    const item = await consume(today, s.id, slot, 3, "g");
    // Escritura directa como la de Web (sin 412), retenida 2 s dentro de su transacción.
    const web = spawn("docker", ["exec", "-i", container!, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c",
      `begin; select set_config('request.jwt.claims','{"sub":"${ownerId}","role":"authenticated"}',true); update public.day_logs set gym_override=true,gym_override_source='manual_web',gym_override_reason='sintético' where user_id='${ownerId}' and log_date='${today}'; select pg_sleep(2); commit;`]);
    let webOutput = "";
    web.stdout.on("data", chunk => { webOutput += chunk; }); web.stderr.on("data", chunk => { webOutput += chunk; });
    const webDone = new Promise<number | null>(resolve => web.on("exit", resolve));
    for (let i = 0; i < 100 && sql("select count(*) from pg_stat_activity where state='active' and query like '%pg_sleep(2)%' and pid<>pg_backend_pid();") === "0"; i++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const result = await register(today, [item]);
    expect([await webDone, webOutput]).toEqual([0, expect.stringContaining("COMMIT")]);
    expect(result.status).toBe(409); expect(result.body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    expect(count("supplement_events", `supplement_id='${s.id}'`)).toBe(0);
    sql(`select set_config('request.jwt.claims','{"sub":"${ownerId}","role":"authenticated"}',false); update public.day_logs set gym_override=null,gym_override_source=null,gym_override_reason=null where user_id='${ownerId}' and log_date='${today}';`);
  }, 20_000);

  it("archivo y restauración sin rellenar huecos; archivados visibles en su historia", async () => {
    const withEvents = await create("Colágeno", daily([10], "g"));
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -2)}' where id='${withEvents.versions[0].id}';`);
    await register(today, [await consume(today, withEvents.id, withEvents.versions[0].slots[0].slotKey, 10, "g")]);
    const archived = await mutate({ operation: "archive", supplementId: withEvents.id, expectedUpdatedAt: (await supp(today, withEvents.id)).updatedAt });
    expect(archived.status).toBe(200);
    expect(sql(`select effective_to from public.supplement_schedule_versions where id='${withEvents.versions[0].id}';`)).toBe(tomorrow);
    expect((await supp(today, withEvents.id)).events).toHaveLength(1);
    expect((await supp(tomorrow, withEvents.id)).version).toBeNull();
    const restored = await mutate({ operation: "restore", supplementId: withEvents.id, expectedUpdatedAt: archived.body.supplement.updatedAt });
    expect(restored.body.supplement.versions.at(-1)).toMatchObject({ effectiveFrom: tomorrow, effectiveTo: null });
    // Creado y archivado hoy sin eventos: la configuración se conserva inactiva y se restaura con los mismos slot_key.
    const fresh = await create("Ashwagandha", daily([1]));
    const arch = await mutate({ operation: "archive", supplementId: fresh.id, expectedUpdatedAt: fresh.updatedAt });
    expect((await supp(today, fresh.id)).version).toBeNull();
    const back = await mutate({ operation: "restore", supplementId: fresh.id, expectedUpdatedAt: arch.body.supplement.updatedAt });
    expect(back.body.supplement.versions).toHaveLength(1);
    expect(back.body.supplement.versions[0]).toMatchObject({ effectiveFrom: today, effectiveTo: null, slots: [{ slotKey: fresh.versions[0].slots[0].slotKey }] });
    expect(count("supplement_schedule_versions", `supplement_id='${fresh.id}' and effective_to=effective_from`)).toBe(0);
  });

  it("C5/E2: eliminación redacta recibos, bloquea replay y Deshacer parcial, conserva comidas y totales", async () => {
    const a = await create("Proteína whey", daily([30], "g"), today), b = await create("Cafeína", daily([100], "mg"));
    const createKey = sql(`select idempotency_key from public.mobile_idempotency_keys k join public.supplement_operation_resources r using (user_id,operation,idempotency_key)
      where r.supplement_id='${a.id}' and k.operation='supplements.definition.create.v1';`);
    const groupKey = randomUUID();
    const groupItems = [await consume(today, a.id, a.versions[0].slots[0].slotKey, 30, "g"), await consume(today, b.id, b.versions[0].slots[0].slotKey, 100, "mg")];
    const group = await register(today, groupItems, groupKey);
    expect(group.status).toBe(201);
    const meal = await owner.rpc("mobile_mutate_manual_meal", { p_intent: { operation: "create", sourceDate: today, mealId: null, expectedUpdatedAt: null, forceDuplicate: true,
      idempotencyKey: randomUUID(), fields: { date: today, title: "Batido", description: null, calories: 120, proteinG: 24, carbsG: 3, fatG: 2 } } });
    expect(meal.data[0].response_status).toBe(201);
    const meals = () => sql(`select count(*)||'|'||coalesce(sum(final_calories),0)||'|'||(select total_calories_consumed from public.day_logs where user_id='${ownerId}' and log_date='${today}')
      from public.meal_entries where user_id='${ownerId}' and deleted_at is null;`);
    const mealsBefore = meals();
    const current = (await supp(today, a.id)).updatedAt;
    expect((await mutate({ operation: "delete", supplementId: a.id, expectedUpdatedAt: current, confirmation: "otro" })).error?.message).toBe("CONFIRMATION_MISMATCH");
    expect((await mutate({ operation: "delete", supplementId: a.id, expectedUpdatedAt: "2020-01-01T00:00:00Z", confirmation: "Proteína whey" })).body.error).toBe("SUPPLEMENT_CHANGED");
    const deleteKey = randomUUID(), deleteIntent = { operation: "delete", supplementId: a.id, expectedUpdatedAt: current, confirmation: "proteína WHEY", idempotencyKey: deleteKey };
    const deleted = await call(owner, "mobile_mutate_supplement", deleteIntent);
    expect(deleted).toMatchObject({ status: 200, body: { status: "deleted", supplementId: a.id } });
    expect(await call(owner, "mobile_mutate_supplement", deleteIntent)).toEqual({ ...deleted, replayed: true });
    expect((await mutate({ operation: "delete", supplementId: a.id, expectedUpdatedAt: current, confirmation: "Proteína whey" })).status).toBe(404);
    // Replays de creación y del grupo multi-suplemento: terminales, sin resurrección.
    const createReplay = await call(owner, "mobile_mutate_supplement", { operation: "create", name: "Proteína whey", iconKey: "capsule", effectiveFrom: today, schedule: daily([30], "g"), idempotencyKey: createKey });
    expect(createReplay).toMatchObject({ status: 409, replayed: true, body: { error: "SUPPLEMENT_DELETED" } });
    expect(await register(today, groupItems, groupKey)).toMatchObject({ status: 409, replayed: true, body: { error: "SUPPLEMENT_DELETED" } });
    expect(count("supplements", `id='${a.id}'`)).toBe(0);
    // Sin nombre ni cantidades en ningún recibo restante.
    expect(sql(`select count(*) from public.mobile_idempotency_keys where user_id='${ownerId}' and operation like 'supplements.%'
      and (response_body::text ilike '%whey%' or response_body::text like '%${a.id}%' and response_body->>'status' is distinct from 'deleted');`)).toBe("0");
    expect(count("supplement_operation_resources", `supplement_id='${a.id}'`)).toBe(0);
    // Deshacer del grupo, aun listando solo lo que sobrevive: nunca a medias.
    const survivor = group.body.events.find((e: { supplementId: string }) => e.supplementId === b.id);
    const partialUndo = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: group.body.operationId, events: [{ id: survivor.id, updatedAt: survivor.updatedAt }] });
    expect(partialUndo.body.error).toBe("SUPPLEMENT_DELETED");
    expect(count("supplement_events", `supplement_id='${b.id}' and voided_at is null`)).toBe(1);
    // E2: comidas y totales idénticos.
    expect(meals()).toBe(mealsBefore);
    expect(sql(`select count(*) from public.mobile_idempotency_keys where user_id='${ownerId}' and operation like 'supplements.%' and state<>'completed';`)).toBe("0");
  });

  it("locks: registros y comidas en paralelo se serializan sin deadlock", async () => {
    const s = await create("Electrolitos", daily([1]));
    const writes = Array.from({ length: 12 }, async (_, i) => i % 2
      ? register(today, [await consume(today, s.id, null, 1)])
      : owner.rpc("mobile_mutate_manual_meal", { p_intent: { operation: "create", sourceDate: today, mealId: null, expectedUpdatedAt: null, forceDuplicate: true,
          idempotencyKey: randomUUID(), fields: { date: today, title: `P${i}`, description: null, calories: 100 + i, proteinG: null, carbsG: null, fatG: null } } }));
    const results = await Promise.all(writes);
    for (const r of results) {
      const status = "status" in r && typeof r.status === "number" && "replayed" in r ? (r as Receipt).status : (r as { data: { response_status: number }[] }).data?.[0]?.response_status;
      expect([201, 409]).toContain(status);
    }
    expect(sql(`select count(*) from pg_stat_database where datname='postgres' and deadlocks>0;`)).toBe("0");
  });

  it("revisión #1: un slotKey de la versión reemplazada (hoy sin eventos o futura) sigue siendo válido", async () => {
    const s = await create("Taurina", daily([1]));
    const slot = s.versions[0].slots[0].slotKey;
    const same = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: s.updatedAt, effectiveFrom: today,
      schedule: { ...daily([2]), slots: [{ slotKey: slot, moment: "morning", localTime: null, dose: 2 }] } });
    expect(same.status).toBe(200);
    expect(same.body.supplement.versions).toHaveLength(1);
    expect(same.body.supplement.versions[0].slots).toEqual([expect.objectContaining({ slotKey: slot, dose: 2 })]);
    // Toma nueva que existe solo en una versión futura; un reemplazo posterior la conserva.
    const future = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: same.body.supplement.updatedAt, effectiveFrom: shift(today, 3),
      schedule: { ...daily([2, 1]), slots: [{ slotKey: slot, moment: "morning", localTime: null, dose: 2 }, { slotKey: null, moment: "night", localTime: null, dose: 1 }] } });
    expect(future.status).toBe(200);
    const futureKey = future.body.supplement.versions.at(-1).slots[1].slotKey;
    const replace = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: future.body.supplement.updatedAt, effectiveFrom: shift(today, 2),
      schedule: { ...daily([1]), slots: [{ slotKey: futureKey, moment: "night", localTime: null, dose: 1 }] } });
    expect(replace.status).toBe(200);
    expect(replace.body.supplement.versions.at(-1)).toMatchObject({ effectiveFrom: shift(today, 2), slots: [{ slotKey: futureKey }] });
    // Una clave ajena sigue rechazada.
    const foreign = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: replace.body.supplement.updatedAt, effectiveFrom: shift(today, 4),
      schedule: { ...daily([1]), slots: [{ slotKey: randomUUID(), moment: "night", localTime: null, dose: 1 }] } });
    expect(foreign.error?.message).toBe("INVALID_SLOT_KEY");
  });

  it("revisión #2: registro → Deshacer → cambio/archivo/restauración responden con dominio y conservan lo anulado", async () => {
    const s = await create("Melatonina", daily([1]));
    const slot = s.versions[0].slots[0].slotKey;
    const done = await register(today, [await consume(today, s.id, slot, 1)]);
    const undo = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: done.body.operationId,
      events: done.body.events.map((e: { id: string; updatedAt: string }) => ({ id: e.id, updatedAt: e.updatedAt })) });
    expect(undo.status).toBe(200);
    let current = (await supp(today, s.id)).updatedAt;
    const keep = { ...daily([2]), slots: [{ slotKey: slot, moment: "night", localTime: null, dose: 2 }] };
    const observed = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: current, effectiveFrom: today, schedule: keep });
    expect(observed.body).toMatchObject({ error: "SUPPLEMENT_SCHEDULE_DAY_OBSERVED", suggestedEffectiveFrom: tomorrow });
    const moved = await mutate({ operation: "schedule", supplementId: s.id, expectedUpdatedAt: current, effectiveFrom: tomorrow, schedule: keep });
    expect(moved.status).toBe(200); current = moved.body.supplement.updatedAt;
    const archived = await mutate({ operation: "archive", supplementId: s.id, expectedUpdatedAt: current });
    expect(archived.status).toBe(200);
    expect((await supp(today, s.id)).version!.id).toBe(s.versions[0].id);
    const restored = await mutate({ operation: "restore", supplementId: s.id, expectedUpdatedAt: archived.body.supplement.updatedAt });
    expect(restored.status).toBe(200);
    expect(restored.body.supplement.versions.at(-1)).toMatchObject({ effectiveFrom: tomorrow, slots: [{ slotKey: slot, dose: 2 }] });
    expect(count("supplement_events", `supplement_id='${s.id}' and voided_at is not null and schedule_version_id='${s.versions[0].id}'`)).toBe(1);
  });

  it("revisión #3: orden con precondición; concurrente sin pisarse; replay tras eliminar es terminal", async () => {
    const catalog = async () => (await owner.rpc("mobile_read_supplements")).data as { orderRevision: string; supplements: { id: string; updatedAt: string; name: string }[] };
    const before = await catalog();
    const ids = before.supplements.map(x => x.id);
    const reversed = [...ids].reverse(), rotated = [...ids.slice(1), ids[0]];
    const [a, b] = await Promise.all([
      mutate({ operation: "reorder", order: reversed, expectedOrderRevision: before.orderRevision }),
      mutate({ operation: "reorder", order: rotated, expectedOrderRevision: before.orderRevision })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body).toMatchObject({ error: "SUPPLEMENT_CHANGED", orderRevision: (await catalog()).orderRevision });
    const winner = a.status === 200 ? a : b, winnerOrder = a.status === 200 ? reversed : rotated;
    expect((await catalog()).supplements.map(x => x.id)).toEqual(winnerOrder);
    const key = randomUUID(), fresh = await catalog();
    const intent = { operation: "reorder", order: ids, expectedOrderRevision: fresh.orderRevision, idempotencyKey: key };
    expect((await call(owner, "mobile_mutate_supplement", intent)).status).toBe(200);
    expect(winner.body.orderRevision).toMatch(/^[0-9a-f]{64}$/);
    const victim = (await catalog()).supplements[0];
    expect((await mutate({ operation: "delete", supplementId: victim.id, expectedUpdatedAt: victim.updatedAt, confirmation: victim.name })).status).toBe(200);
    expect(await call(owner, "mobile_mutate_supplement", intent)).toMatchObject({ status: 409, replayed: true, body: { error: "SUPPLEMENT_DELETED" } });
    expect(sql(`select count(*) from public.mobile_idempotency_keys where user_id='${ownerId}' and response_body::text like '%${victim.id}%';`)).toBe("1");
  });

  it("revisión #4: un día creado durante el registro no se serializa; el hecho conserva su snapshot y la elegibilidad se recalcula", async () => {
    const s = await create("Cafeína pre", conditional("training", 2));
    const slot = s.versions[0].slots[0].slotKey;
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -20)}' where id='${s.versions[0].id}';`);
    const date = shift(today, -15);
    expect(count("day_logs", `user_id='${ownerId}' and log_date='${date}'`)).toBe(0);
    const item = await consume(date, s.id, slot, 2, "g");
    // Peor caso sintético: otra transacción crea el día ya con gym_override (Web solo actualiza días existentes).
    const creator = spawn("docker", ["exec", "-i", container!, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c",
      `begin; insert into public.day_logs(user_id,log_date,gym_override,gym_override_source,gym_override_reason) values('${ownerId}','${date}',true,'manual_web','sintético'); select pg_sleep(2); commit;`]);
    const created = new Promise<number | null>(resolve => creator.on("exit", resolve));
    for (let i = 0; i < 100 && sql("select count(*) from pg_stat_activity where state='active' and query like '%pg_sleep(2)%' and pid<>pg_backend_pid();") === "0"; i++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const started = Date.now();
    const result = await register(date, [item]);
    expect(Date.now() - started).toBeLessThan(1500);
    expect(await created).toBe(0);
    expect(result.status).toBe(201);
    expect(result.body.events[0].context).toEqual({ value: null, source: null });
    const after = await supp(date, s.id);
    expect((await day(date)).context).toMatchObject({ value: "training", source: "nutrition" });
    expect(after.events[0].context).toEqual({ value: null, source: null });
    expect(after.slotRevisions[slot]).not.toBe(item.revision);
  }, 20_000);

  it("API HTTP v1: rutas reales con bearer, recibos, replay, conflicto, Deshacer y eliminación", async () => {
    const token = (await owner.auth.getSession()).data.session!.access_token, strangerToken = (await stranger.auth.getSession()).data.session!.access_token;
    const send = async (module: Promise<Record<string, unknown>>, method: string, path: string, body?: unknown, params: Record<string, string> = {}, bearer: string | null = token) => {
      const handler = (await module)[method] as (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
      const response = await handler(new Request(`http://127.0.0.1/api/mobile/v1/supplements${path}`, { method,
        headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }),
        { params: Promise.resolve(params) });
      return { status: response.status, body: await response.json() };
    };
    const root = import("@/app/api/mobile/v1/supplements/route"), dayRoute = import("@/app/api/mobile/v1/supplements/days/[date]/route");
    const eventsRoute = import("@/app/api/mobile/v1/supplements/days/[date]/events/route"), undoRoute = import("@/app/api/mobile/v1/supplements/operations/[operationId]/undo/route");
    const itemRoute = import("@/app/api/mobile/v1/supplements/[id]/route");
    expect((await send(root, "GET", "", undefined, {}, null)).status).toBe(401);
    const created = await send(root, "POST", "", { idempotencyKey: randomUUID(), name: "HTTP", iconKey: "drop", effectiveFrom: today, schedule: daily([1]) });
    expect(created.status).toBe(201);
    const sid = created.body.supplement.id, slot = created.body.supplement.versions[0].slots[0].slotKey;
    expect((await send(root, "POST", "", { idempotencyKey: randomUUID(), userId: strangerId, name: "X", iconKey: "drop", effectiveFrom: today, schedule: daily([1]) })).status).toBe(400);
    const read = await send(dayRoute, "GET", `/days/${today}`, undefined, { date: today });
    const derived = read.body.supplements.find((x: { id: string }) => x.id === sid);
    expect(derived.occurrences[0]).toMatchObject({ slotKey: slot, eligible: true, state: "unregistered" });
    const body = { idempotencyKey: randomUUID(), items: [{ supplementId: sid, kind: "consume", slotKey: slot, quantity: 1, unit: "capsule", customUnitLabel: null, declaredTime: null, revision: derived.occurrences[0].revision }] };
    const first = await send(eventsRoute, "POST", `/days/${today}/events`, body, { date: today });
    expect(first.status).toBe(201);
    expect(await send(eventsRoute, "POST", `/days/${today}/events`, body, { date: today })).toEqual({ status: 201, body: { ...first.body, replayed: true } });
    expect((await send(eventsRoute, "POST", `/days/${today}/events`, { ...body, idempotencyKey: randomUUID() }, { date: today })).body.error).toBe("SUPPLEMENT_DAY_CHANGED");
    expect((await send(eventsRoute, "POST", `/days/${tomorrow}/events`, { ...body, idempotencyKey: randomUUID() }, { date: tomorrow })).body).toMatchObject({ error: "VALIDATION_ERROR", reason: "FUTURE_DATE" });
    expect((await send(dayRoute, "GET", `/days/${today}`, undefined, { date: today })).body.supplements.find((x: { id: string }) => x.id === sid).occurrences[0].state).toBe("registered");
    const strangerUndo = await send(undoRoute, "POST", `/operations/${first.body.operationId}/undo`,
      { idempotencyKey: randomUUID(), events: first.body.events.map((e: { id: string; updatedAt: string }) => ({ id: e.id, updatedAt: e.updatedAt })) }, { operationId: first.body.operationId }, strangerToken);
    expect(strangerUndo.status).toBe(404);
    const undo = await send(undoRoute, "POST", `/operations/${first.body.operationId}/undo`,
      { idempotencyKey: randomUUID(), events: first.body.events.map((e: { id: string; updatedAt: string }) => ({ id: e.id, updatedAt: e.updatedAt })) }, { operationId: first.body.operationId });
    expect(undo).toMatchObject({ status: 200, body: { status: "undone" } });
    const current = (await supp(today, sid)).updatedAt;
    expect((await send(itemRoute, "DELETE", `/${sid}`, { idempotencyKey: randomUUID(), expectedUpdatedAt: current, confirmation: "HTTP" }, { id: sid }, strangerToken)).status).toBe(404);
    expect((await send(itemRoute, "DELETE", `/${sid}`, { idempotencyKey: randomUUID(), expectedUpdatedAt: current, confirmation: "HTTP" }, { id: sid })).body).toEqual({ status: "deleted", supplementId: sid });
    expect((await send(eventsRoute, "POST", `/days/${today}/events`, body, { date: today })).body).toMatchObject({ error: "SUPPLEMENT_DELETED", replayed: true });
  }, 30_000);

  it("borrado de cuenta limpia Suplementos, contextos y recibos; la otra cuenta queda intacta", async () => {
    const other = await create("Otro", daily([1]));
    expect(other.id).toBeTruthy();
    const strangerSupplement = (await mutate({ operation: "create", name: "Ajeno", iconKey: "leaf", effectiveFrom: today, schedule: daily([1]) }, stranger)).body.supplement;
    expect(count("supplements")).toBeGreaterThan(0);
    const [deleted, racing] = await Promise.all([owner.rpc("mobile_delete_account", { p_confirmation: "ELIMINAR" }), register(today, [await consume(today, other.id, null, 1)])]);
    expect(deleted.error).toBeNull();
    expect([201, 0, 404]).toContain(racing.status);
    for (const table of ["supplements", "supplement_schedule_versions", "supplement_slots", "supplement_events", "supplement_day_contexts", "supplement_operation_resources", "mobile_idempotency_keys"]) {
      expect(count(table)).toBe(0);
    }
    expect(count("supplements", `id='${strangerSupplement.id}'`)).toBe(1);
  });
});
