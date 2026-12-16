// Postgres local descartable ÚNICAMENTE (F1.3a #787): API de loopback y contenedor `ownlevel-receipt-*`. Se omite sin ambas variables.
// Datos y usuarios sintéticos; nunca apunta a un proyecto remoto.
// OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS=<status.json> OWNLEVEL_SUPPLEMENTS_LOCAL_DB=<contenedor> npx vitest run --no-file-parallelism src/lib/mobile-api/supplements-history.local.test.ts
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS, container = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_DB;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- JSON sintético inspeccionado por las aserciones.

describe.runIf(!!statusFile && !!container)("Historial de Suplementos F1.3a contra Postgres local descartable", () => {
  let owner: SupabaseClient, stranger: SupabaseClient, anonymous: SupabaseClient;
  let ownerId: string, strangerId: string, ownerToken: string, strangerToken: string, today: string;
  let sql: (input: string) => string;
  const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

  const historyRoute = async () => (await import("@/app/api/mobile/v1/supplements/[id]/history/route")).GET as unknown as
    (r: Request, c: { params: Promise<{ id: string }> }) => Promise<Response>;
  const history = async (id: string, query: string, token = ownerToken) => {
    const started = performance.now();
    const response = await (await historyRoute())(new NextRequest(`http://127.0.0.1/api/mobile/v1/supplements/${id}/history?${query}`, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id }) });
    return { status: response.status, body: await response.json() as Json, ms: performance.now() - started };
  };
  const explore = async (query: string, token = ownerToken) => {
    const route = (await import("@/app/api/mobile/v1/progress/explore/route")).GET as unknown as (r: Request) => Promise<Response>;
    const response = await route(new NextRequest(`http://127.0.0.1/api/mobile/v1/progress/explore?${query}`, { headers: { authorization: `Bearer ${token}` } }));
    return { status: response.status, body: await response.json() as Json };
  };
  const mutate = async (client: SupabaseClient, intent: Json) => {
    const { data, error } = await client.rpc("mobile_mutate_supplement", { p_intent: { idempotencyKey: randomUUID(), ...intent } });
    if (error) throw error;
    return { status: data[0].response_status as number, body: data[0].response_body as Json };
  };
  const create = async (client: SupabaseClient, name: string, unit = "capsule", doses = [1, 1]) => {
    const r = await mutate(client, { operation: "create", name, iconKey: "capsule", effectiveFrom: today, schedule: { frequency: "daily", weekdays: null, unit, customUnitLabel: null, equivalence: null,
      slots: doses.map((dose, i) => ({ slotKey: null, moment: i === 0 ? "midday" : "dinner", localTime: null, dose })) } });
    expect(r.status).toBe(201);
    return r.body.supplement as { id: string; updatedAt: string; versions: { id: string; slots: { slotKey: string }[] }[] };
  };
  const backdate = (versionId: string, days: number) => sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -days)}' where id='${versionId}';`);
  const insertEvent = (user: string, supp: string, version: string, slot: string | null, date: string, kind = "consume", qty: number | null = 1) =>
    sql(`insert into public.supplement_events(user_id,supplement_id,log_date,kind,slot_key,schedule_version_id,quantity,unit,time_source,operation_id,operation_size)
      values('${user}','${supp}','${date}','${kind}',${slot ? `'${slot}'` : "null"},${version ? `'${version}'` : "null"},${qty ?? "null"},'capsule','unknown',gen_random_uuid(),1);`);

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    sql = (input: string) => {
      const run = spawnSync("docker", ["exec", "-i", container!, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"], { input, encoding: "utf8" });
      if (run.status !== 0) throw Error(run.stderr || run.stdout);
      return run.stdout.trim();
    };
    const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `supplements-history-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (made.error) throw made.error;
      const signed = await client.auth.signInWithPassword({ email, password });
      if (signed.error) throw signed.error;
      sql(`insert into public.profiles(user_id) values('${made.data.user.id}') on conflict do nothing;`);
      return { client, id: made.data.user.id, token: signed.data.session.access_token };
    };
    ({ client: owner, id: ownerId, token: ownerToken } = await signIn());
    ({ client: stranger, id: strangerId, token: strangerToken } = await signIn());
    anonymous = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
    today = sql("select ownlevel_private.supp_today();");
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
  }, 60_000);

  it("ACL: anon sin EXECUTE, authenticated con EXECUTE, SECURITY DEFINER con search_path vacío; sin Bearer → 401", async () => {
    const id = randomUUID();
    expect((await anonymous.rpc("mobile_read_supplement_history", { p_supplement: id, p_from: today, p_to: today })).error).toBeTruthy();
    expect(sql(`select has_function_privilege('anon','public.mobile_read_supplement_history(uuid,date,date)','execute'),
      has_function_privilege('authenticated','public.mobile_read_supplement_history(uuid,date,date)','execute');`)).toBe("f|t");
    expect(sql(`select prosecdef and proconfig @> array['search_path=""'] and provolatile='s' from pg_proc where proname='mobile_read_supplement_history';`)).toBe("t");
    expect((await history(id, `from=${today}&to=${today}`, "")).status).toBe(401);
  });

  it("rango: 366 días inclusive sí, 367 no; solo from y to, fechas reales y from ≤ to; identidad solo del Bearer", async () => {
    const s = await create(owner, "Rango");
    expect((await history(s.id, `from=${shift(today, -365)}&to=${today}`)).status).toBe(200);
    for (const q of [`from=${shift(today, -366)}&to=${today}`, `from=${today}&to=${shift(today, -1)}`, `from=${today}`, `to=${today}`, "", `from=2026-02-30&to=${today}`,
      `from=${today}&to=${today}&userId=${strangerId}`, `from=${today}&from=${today}&to=${today}`, `from=1999-12-31&to=${today}`]) {
      const r = await history(s.id, q);
      expect(r.status, q).toBe(400); expect(r.body.error).toBe("VALIDATION_ERROR");
    }
    expect((await history("no-es-uuid", `from=${today}&to=${today}`)).status).toBe(400);
    // El RPC también valida por su cuenta (defensa en profundidad si se llama directo).
    const direct = await owner.rpc("mobile_read_supplement_history", { p_supplement: s.id, p_from: shift(today, -366), p_to: today });
    expect(direct.error?.message).toBe("RANGE_TOO_LONG");
    expect((await owner.rpc("mobile_read_supplement_history", { p_supplement: s.id, p_from: today, p_to: shift(today, -1) })).error?.message).toBe("INVALID_RANGE");
  });

  it("aislamiento: ajeno, inexistente y eliminado dan el mismo 404; el ajeno nunca devuelve filas del dueño", async () => {
    const mine = await create(owner, "Solo mío"), theirs = await create(stranger, "Solo suyo");
    backdate(mine.versions[0].id, 5);
    insertEvent(ownerId, mine.id, mine.versions[0].id, mine.versions[0].slots[0].slotKey, shift(today, -2));
    const q = `from=${shift(today, -5)}&to=${today}`;
    const cross = await history(mine.id, q, strangerToken), missing = await history(randomUUID(), q, strangerToken);
    expect(cross.status).toBe(404); expect(cross.body).toEqual(missing.body);
    expect(JSON.stringify(cross.body)).not.toContain("Solo mío");
    expect((await history(theirs.id, q)).status).toBe(404);
    expect((await history(theirs.id, q, strangerToken)).status).toBe(200);
    // Con RLS el dueño no puede leer las filas ajenas ni siquiera por lectura directa.
    expect((await stranger.from("supplement_events").select("id").eq("supplement_id", mine.id)).data).toEqual([]);
    // Eliminado (borrado lógico/duro según F1.1a): ya no es accesible.
    const deleted = await mutate(owner, { operation: "delete", supplementId: mine.id, expectedUpdatedAt: mine.updatedAt, confirmation: "Solo mío" });
    expect(deleted.status).toBe(200);
    expect((await history(mine.id, q)).status).toBe(404);
  });

  it("carga de 366 días: una sola lectura, resultado idéntico al oráculo SQL de eventos activos, sin futuros ni ceros inventados", async () => {
    const s = await create(owner, "Carga 366");
    const [a, b] = s.versions[0].slots.map(x => x.slotKey);
    backdate(s.versions[0].id, 400);
    sql(`insert into public.supplement_events(user_id,supplement_id,log_date,kind,slot_key,schedule_version_id,quantity,unit,time_source,operation_id,operation_size)
      select '${ownerId}','${s.id}', d, 'consume', case when i%5=0 then '${b}'::uuid else '${a}'::uuid end, '${s.versions[0].id}', 1, 'capsule','unknown', gen_random_uuid(), 1
      from (select (ownlevel_private.supp_today() - i) as d, i from generate_series(0,364) i) g
      where i%3<>0 or i%5=0;`);
    // Un evento anulado (Deshacer) no cuenta.
    sql(`insert into public.supplement_events(user_id,supplement_id,log_date,kind,slot_key,schedule_version_id,quantity,unit,time_source,operation_id,operation_size,voided_at,voided_by_operation)
      values('${ownerId}','${s.id}','${shift(today, -3)}','consume','${a}','${s.versions[0].id}',9,'capsule','unknown',gen_random_uuid(),1,now(),gen_random_uuid());`);
    const from = shift(today, -365);
    const oracle = sql(`select concat_ws('|', coalesce(sum(quantity),0), count(distinct log_date), count(*)) from public.supplement_events
      where supplement_id='${s.id}' and voided_at is null and kind='consume' and log_date between '${from}' and '${today}';`).split("|").map(Number);
    const r = await history(s.id, `from=${from}&to=${today}`);
    expect(r.status).toBe(200);
    const m = r.body.metrics;
    expect(r.body.days).toHaveLength(366);
    expect(m.units).toEqual([{ unit: "capsule", customUnitLabel: null, quantity: oracle[0], days: expect.any(Number), partialDays: expect.any(Number), zeroDays: 0 }]);
    expect(m.consumptionDays).toBe(oracle[1]);
    expect(m.occurrences.registered).toBe(oracle[2]);
    expect(m.scheduledDays).toBe(366);
    expect(m.constancy).toEqual({ numerator: oracle[1], denominator: 366, ratio: oracle[1] / 366 });
    expect(m.occurrences).toMatchObject({ eligible: 732, partialOpen: 0, skipped: 0 });
    // No se inventan ceros: los días sin ningún hecho son «unknown» sin cantidad.
    const unknown = r.body.days.filter((d: Json) => d.status === "unknown");
    expect(unknown.every((d: Json) => d.amounts.length === 0)).toBe(true);
    // Un solo viaje al servidor y derivación en lote: el rendimiento se informa medido, no supuesto.
    console.info(`F1.3a 366 días: ${r.ms.toFixed(0)} ms (ruta completa, loopback, ${r.body.days.length} días, ${oracle[2]} eventos)`);
    expect(r.ms).toBeLessThan(8000);
  });

  it("fechas futuras: nunca se exponen; un rango futuro devuelve vacío sin obligaciones", async () => {
    const s = await create(owner, "Futuro");
    insertEvent(ownerId, s.id, s.versions[0].id, null, shift(today, 2), "consume", 1); // dato sintético imposible vía API; no debe filtrarse
    const r = await history(s.id, `from=${today}&to=${shift(today, 7)}`);
    expect(r.body).toMatchObject({ through: today, includesToday: true });
    expect(r.body.days.map((d: Json) => d.date)).toEqual([today]);
    const future = await history(s.id, `from=${shift(today, 1)}&to=${shift(today, 7)}`);
    expect(future.status).toBe(200);
    expect(future.body).toMatchObject({ through: null, days: [], metrics: { daysRead: 0, constancy: { ratio: null } } });
  });

  it("archivar y restaurar conservan el historial; las versiones y omisiones se leen con su pauta de la fecha", async () => {
    const s = await create(owner, "Archivo", "mg", [100]);
    const slot = s.versions[0].slots[0].slotKey, version = s.versions[0].id;
    backdate(version, 10);
    for (const i of [1, 2, 3]) sql(`insert into public.supplement_events(user_id,supplement_id,log_date,kind,slot_key,schedule_version_id,quantity,unit,time_source,operation_id,operation_size)
      values('${ownerId}','${s.id}','${shift(today, -i)}','consume','${slot}','${version}',100,'mg','unknown',gen_random_uuid(),1);`);
    insertEvent(ownerId, s.id, version, slot, shift(today, -4), "skip_slot", null);
    const q = `from=${shift(today, -6)}&to=${today}`;
    const before = (await history(s.id, q)).body;
    const archived = await mutate(owner, { operation: "archive", supplementId: s.id, expectedUpdatedAt: s.updatedAt });
    expect(archived.status).toBe(200);
    const during = (await history(s.id, q)).body;
    expect(during.supplement.archivedAt).not.toBeNull();
    expect(during.days.slice(0, 6)).toEqual(before.days.slice(0, 6)); // hasta ayer, igual
    const restored = await mutate(owner, { operation: "restore", supplementId: s.id, expectedUpdatedAt: archived.body.supplement.updatedAt });
    expect(restored.status).toBe(200);
    const after = (await history(s.id, q)).body;
    expect(after.supplement.archivedAt).toBeNull();
    expect(after.days.slice(0, 6)).toEqual(before.days.slice(0, 6));
    expect(after.metrics.units).toEqual([{ unit: "mg", customUnitLabel: null, quantity: 300, days: 4, partialDays: 0, zeroDays: 1 }]);
    expect(after.days.find((d: Json) => d.date === shift(today, -4))).toMatchObject({ status: "skipped", amounts: [{ quantity: 0, state: "zero" }] });
    expect(after.metrics.occurrences).toMatchObject({ eligible: 7, registered: 3, skipped: 1, unregistered: 3 });
    // Archivar cierra la pauta y restaurar abre otra: el historial las conserva, y los días previos se leen con la pauta de su fecha.
    expect(after.versions.map((v: Json) => v.unit)).toEqual(["mg", "mg"]);
  });

  it("pauta futura archivada sin hechos: el rango vacío no se lee (ni 503, ni obligaciones, ni cambio de pauta ficticio), tampoco tras restaurar", async () => {
    const made = await mutate(owner, { operation: "create", name: "Pauta futura", iconKey: "capsule", effectiveFrom: shift(today, 5),
      schedule: { frequency: "daily", weekdays: null, unit: "capsule", customUnitLabel: null, equivalence: null,
        slots: [{ slotKey: null, moment: "midday", localTime: null, dose: 1 }] } });
    expect(made.status).toBe(201);
    const s = made.body.supplement as { id: string; updatedAt: string };
    const archived = await mutate(owner, { operation: "archive", supplementId: s.id, expectedUpdatedAt: s.updatedAt });
    expect(archived.status).toBe(200);
    const versions = () => sql(`select count(*) filter (where effective_to = effective_from), count(*) from public.supplement_schedule_versions where supplement_id='${s.id}';`);
    expect(versions()).toBe("1|1");
    // El reloj no se puede adelantar: se desplaza el rango vacío al pasado, como queda cuando esa fecha ya pasó.
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -5)}', effective_to='${shift(today, -5)}' where supplement_id='${s.id}';`);
    expect(versions()).toBe("1|1");

    const q = `from=${shift(today, -10)}&to=${today}`;
    const noObligations = { scheduledDays: 0, consumptionDays: 0, pendingContext: 0, occurrences: { eligible: 0 }, units: [],
      constancy: { ratio: null }, resolution: { ratio: null }, observation: { ratio: null } };
    const during = await history(s.id, q);
    expect(during.status, JSON.stringify(during.body)).toBe(200);
    expect(during.body.versions).toEqual([]);
    expect(during.body.days).toHaveLength(11);
    expect(during.body.days.every((d: Json) => d.versionId === null && d.status === "none")).toBe(true);
    expect(during.body.metrics).toMatchObject(noObligations);
    const compared = await explore(`period=custom&from=${shift(today, -7)}&to=${shift(today, -1)}&compareFrom=${shift(today, -14)}&compareTo=${shift(today, -8)}&measure=supplement.${s.id}.days`);
    expect(compared.status, JSON.stringify(compared.body)).toBe(200);
    expect(compared.body.current.supplement.comparison.scheduleChanged).toBe(false);

    const restored = await mutate(owner, { operation: "restore", supplementId: s.id, expectedUpdatedAt: archived.body.supplement.updatedAt });
    expect(restored.status).toBe(200);
    const after = await history(s.id, q);
    expect(after.status, JSON.stringify(after.body)).toBe(200);
    expect(after.body.versions).toHaveLength(1);
    expect(after.body.versions[0]).toMatchObject({ effectiveFrom: today, effectiveTo: null });
    expect(after.body.days.slice(0, 10).every((d: Json) => d.versionId === null && d.status === "none")).toBe(true);
    expect(after.body.metrics).toMatchObject({ scheduledDays: 1, occurrences: { eligible: 1, unregistered: 1 } });
    const afterCompared = await explore(`period=custom&from=${shift(today, -6)}&to=${today}&compareFrom=${shift(today, -13)}&compareTo=${shift(today, -7)}&measure=supplement.${s.id}.days`);
    expect(afterCompared.status, JSON.stringify(afterCompared.body)).toBe(200);
    expect(afterCompared.body.current.supplement.comparison.scheduleChanged).toBe(false);
  });

  it("Explorar de suplemento extremo a extremo: A/B, desglose y serie; ajeno 404; medidas existentes intactas", async () => {
    const s = await create(owner, "Explorar");
    const slot = s.versions[0].slots[0].slotKey, version = s.versions[0].id;
    backdate(version, 40);
    for (const i of [1, 2, 3, 4, 20, 21]) insertEvent(ownerId, s.id, version, slot, shift(today, -i));
    const q = (stat: string, extra = "") => `period=custom&from=${shift(today, -6)}&to=${shift(today, -1)}&compareFrom=${shift(today, -22)}&compareTo=${shift(today, -17)}&measure=supplement.${s.id}.${stat}${extra}`;
    const days = await explore(q("days", "&breakdown=weekday"));
    expect(days.status, JSON.stringify(days.body)).toBe(200);
    const timeline = await explore(q("days", "&series=1"));
    expect(timeline.body.current.series).toHaveLength(6);
    expect(timeline.body.current.series.filter((b: Json) => b.value === 1)).toHaveLength(4);
    expect(timeline.body.current.series.filter((b: Json) => b.value === null)).toHaveLength(2); // sin registro = null, nunca 0
    expect(days.body.current.value).toBe(4);
    expect(days.body.reference.value).toBe(2);
    expect(days.body.current.supplement.comparison).toMatchObject({ unitsCompatible: true, samples: { current: 4, reference: 2 } });
    expect(days.body.current.groups).toHaveLength(7);
    const constancy = await explore(q("constancy"));
    expect(constancy.body.measure).toMatchObject({ aggregation: "ratio", unit: "%" });
    expect(constancy.body.current.supplement.metrics.constancy).toEqual({ numerator: 4, denominator: 6, ratio: 4 / 6 });
    // Otra cuenta no puede pedir la medida (misma respuesta que inexistente).
    expect((await explore(q("days"), strangerToken)).status).toBe(404);
    expect((await explore(`period=custom&from=${shift(today, -6)}&to=${shift(today, -1)}&measure=supplement.${s.id}.adherence`)).status).toBe(400);
    expect((await explore(`period=custom&from=${shift(today, -6)}&to=${shift(today, -1)}&measure=training.sessions`)).status).toBe(200);
  });
});

