// Disposable local Supabase ONLY (F1.1b #776): loopback API and a disposable `ownlevel-receipt-*` database container.
// Skipped without both variables. Synthetic users, foods and meals only; never points at a remote project.
// OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS=<status.json> OWNLEVEL_SUPPLEMENTS_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/supplements-nutrition.local.test.ts
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { parseMobileNutritionDayResponse } from "./nutrition-day-contract";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_STATUS, container = process.env.OWNLEVEL_SUPPLEMENTS_LOCAL_DB;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- recibos JSON sintéticos inspeccionados en profundidad por las aserciones.
type Receipt = { status: number; body: Record<string, any>; replayed: boolean; error?: { code: string; message: string } };
type Nutrition = { foodId: string; foodVersion: string; quantityPerUnit: number } | null;

describe.runIf(!!statusFile && !!container)("Suplementos F1.1b: integración nutricional contra Postgres local descartable", () => {
  let owner: SupabaseClient, stranger: SupabaseClient, ownerId: string, strangerId: string;
  let sql: (input: string) => string, today: string, yesterday: string, token: string;
  const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

  const call = async (client: SupabaseClient, fn: string, intent: Record<string, unknown>): Promise<Receipt> => {
    const { data, error } = await client.rpc(fn, { p_intent: intent });
    if (error) return { status: 0, body: {}, replayed: false, error: { code: error.code, message: error.message } };
    return { status: data[0].response_status, body: data[0].response_body, replayed: data[0].replayed };
  };
  const schedule = (nutrition: Nutrition, unit = "scoop", dose = 1) => ({ frequency: "daily", weekdays: null, unit, customUnitLabel: null,
    equivalence: null, slots: [{ slotKey: null, moment: "morning", localTime: null, dose }], ...(nutrition ? { nutrition } : {}) });
  const food = (userId: string, name: string, calories: number, serving = 30) => {
    const id = sql(`insert into public.foods(user_id,name,serving_quantity,serving_unit,calories,protein_g,carbs_g,fat_g,precision_level)
      values('${userId}','${name}',${serving},'g',${calories},24,3,2,'label') returning id;`);
    return { id, version: sql(`select public.mobile_quick_source_version(to_jsonb(f)) from public.foods f where id='${id}';`) };
  };
  const create = async (name: string, nutrition: Nutrition, client = owner) => {
    const r = await call(client, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), operation: "create", name, iconKey: "powder", effectiveFrom: today, schedule: schedule(nutrition) });
    expect(r.status, JSON.stringify(r)).toBe(201);
    return r.body.supplement as { id: string; updatedAt: string; versions: { id: string; nutrition: Record<string, unknown> | null; slots: { slotKey: string }[] }[] };
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- lectura del día sintética.
  const supp = async (date: string, id: string): Promise<any> => {
    const { data, error } = await owner.rpc("mobile_read_supplements_day", { p_date: date });
    if (error) throw error;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return data.supplements.find((s: any) => s.id === id);
  };
  const item = async (date: string, id: string, slotKey: string | null, quantity: number, nutrition?: Record<string, unknown>) => {
    const s = await supp(date, id);
    return { supplementId: id, kind: "consume", slotKey, quantity, unit: "scoop", customUnitLabel: null, declaredTime: null,
      revision: slotKey ? s.slotRevisions[slotKey] : s.scheduleRevision, ...(nutrition ? { nutrition } : {}) };
  };
  // La pauta rige desde hoy (C3): para probar días anteriores se corre su inicio en la base descartable.
  const backdate = (s: { versions: { id: string }[] }, days = 10) =>
    sql(`update public.supplement_schedule_versions set effective_from='${shift(today, -days)}' where id='${s.versions[0].id}';`);
  const register = (date: string, items: Record<string, unknown>[], key: string = randomUUID()) =>
    call(owner, "mobile_register_supplement_events", { idempotencyKey: key, date, items });
  const meal = (date: string, calories: number, title = "ALMUERZO", client = owner) => call(client, "mobile_mutate_manual_meal", {
    operation: "create", sourceDate: date, mealId: null, expectedUpdatedAt: null, idempotencyKey: randomUUID(), forceDuplicate: true,
    fields: { date, title, description: null, calories, proteinG: 10, carbsG: 10, fatG: 10 } });
  const editMeal = (date: string, id: string, updatedAt: string, calories: number) => call(owner, "mobile_mutate_manual_meal", {
    operation: "edit", sourceDate: date, mealId: id, expectedUpdatedAt: updatedAt, idempotencyKey: randomUUID(), forceDuplicate: false,
    fields: { date, title: "EDITADA", description: null, calories, proteinG: 1, carbsG: 1, fatG: 1 } });
  const deleteMeal = (date: string, id: string, updatedAt: string) => call(owner, "mobile_mutate_manual_meal", {
    operation: "delete", sourceDate: date, mealId: id, expectedUpdatedAt: updatedAt, idempotencyKey: randomUUID(), forceDuplicate: false, fields: null });
  const mealRow = (id: string) => JSON.parse(sql(`select to_jsonb(m) from public.meal_entries m where id='${id}';`));
  const totals = (date: string) => sql(`select coalesce(d.total_calories_consumed::text,'null') || '|' ||
    coalesce((select sum(final_calories) from public.meal_entries m where m.day_log_id=d.id and m.deleted_at is null)::text,'0')
    from public.day_logs d where d.user_id='${ownerId}' and d.log_date='${date}';`);
  const mealsOf = (where: string) => Number(sql(`select count(*) from public.meal_entries where user_id='${ownerId}' and ${where};`));

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    sql = (input: string) => {
      const run = spawnSync("docker", ["exec", "-i", container!, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-q"], { input, encoding: "utf8" });
      if (run.status !== 0) throw Error(run.stderr || run.stdout);
      return run.stdout.trim();
    };
    const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `supplements-nutrition-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (made.error) throw made.error;
      const signed = await client.auth.signInWithPassword({ email, password });
      if (signed.error) throw signed.error;
      sql(`insert into public.profiles(user_id) values('${made.data.user.id}') on conflict do nothing;`);
      return { client, id: made.data.user.id };
    };
    ({ client: owner, id: ownerId } = await signIn());
    ({ client: stranger, id: strangerId } = await signIn());
    token = (await owner.auth.getSession()).data.session!.access_token;
    today = sql("select ownlevel_private.supp_today();"); yesterday = shift(today, -1);
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
  }, 60_000);

  it("configuración versionada: snapshot congelado, versión del alimento, 0 kcal, cuentas y ACL", async () => {
    const whey = food(ownerId, "Whey sintético", 120);
    const stale = await call(owner, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), operation: "create", name: "W", iconKey: "powder",
      effectiveFrom: today, schedule: schedule({ foodId: whey.id, foodVersion: "0".repeat(64), quantityPerUnit: 30 }) });
    expect(stale.error?.message).toBe("FOOD_CHANGED");
    const zero = food(ownerId, "Agua sintética", 0);
    expect((await call(owner, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), operation: "create", name: "Z", iconKey: "drop",
      effectiveFrom: today, schedule: schedule({ foodId: zero.id, foodVersion: zero.version, quantityPerUnit: 1 }) })).error?.message).toBe("FOOD_WITHOUT_CALORIES");
    const foreign = food(strangerId, "Ajeno", 100);
    expect((await call(owner, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), operation: "create", name: "A", iconKey: "drop",
      effectiveFrom: today, schedule: schedule({ foodId: foreign.id, foodVersion: foreign.version, quantityPerUnit: 1 }) })).error?.message).toBe("FOOD_UNAVAILABLE");
    const s = await create("Whey", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    expect(s.versions[0].nutrition).toMatchObject({ quantityPerUnit: 30, food: { foodId: whey.id, name: "WHEY SINTÉTICO", calories: 120, servingQuantity: 30 } });
    sql(`update public.foods set calories=999 where id='${whey.id}';`);
    expect((await supp(today, s.id)).version.nutrition.food.calories).toBe(120);
    // Sin nutrición: el contrato F1.1a sigue igual (campo ausente → null).
    expect((await create("Sin vínculo", null)).versions[0].nutrition).toBeNull();
    expect((await stranger.from("supplement_nutrition_effects").insert({ user_id: strangerId, event_id: randomUUID(), operation_id: randomUUID(), mode: "linked" })).error?.code).toBe("42501");
    expect(sql(`select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='ownlevel_private' and (p.proname like 'supp%' or p.proname like 'supplement%');`)).toBe("f");
  });

  it("crear comida: atómica, escalada, una sola vez con respuesta perdida; totales y lectores Nutrición/Mobile", async () => {
    const whey = food(ownerId, "Whey crear", 120);
    const s = await create("Whey crear", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    const slot = s.versions[0].slots[0].slotKey, key = randomUUID();
    const body = [await item(today, s.id, slot, 1.5, { mode: "create" })];
    const first = await register(today, body, key);
    expect(first.status, JSON.stringify(first)).toBe(201);
    const effect = first.body.events[0].nutrition;
    expect(effect).toMatchObject({ mode: "created", mealAvailable: true, mealChangedElsewhere: false,
      values: { foodQuantity: 45, foodUnit: "g", calories: 180, proteinG: 36, carbsG: 4.5, fatG: 3 } });
    const row = mealRow(effect.mealId);
    expect(row).toMatchObject({ source_type: "manual", source_note: "supplement", entry_kind: "meal", final_calories: 180, title: "WHEY CREAR",
      description: "45 G", meal_label: "breakfast", consumed_at_source: "registration_now", precision_level: "label", idempotency_key: `supp:${first.body.operationId}:1` });
    // Respuesta perdida: reenviar la misma intención devuelve el recibo, sin otra comida.
    expect(await register(today, body, key)).toEqual({ ...first, replayed: true });
    expect(mealsOf(`idempotency_key like 'supp:${first.body.operationId}:%'`)).toBe(1);
    // Segunda barrera: el índice único existente de meal_entries rechaza la misma clave.
    expect(() => sql(`insert into public.meal_entries(user_id,day_log_id,final_calories,source_type,entry_kind,idempotency_key)
      select user_id,day_log_id,1,'manual','meal',idempotency_key from public.meal_entries where id='${effect.mealId}';`)).toThrow(/meal_entries_idempotency_key_unique/);
    const [total, sum] = totals(today).split("|");
    expect(Number(total)).toBe(Number(sum));
    // Lectores: API Mobile de Nutrición con su contrato estricto y la lectura de Suplementos.
    const route = await import("@/app/api/mobile/v1/nutrition/days/[date]/route");
    const res = await (route.GET as unknown as (r: Request, c: { params: Promise<{ date: string }> }) => Promise<Response>)(
      new Request(`http://127.0.0.1/api/mobile/v1/nutrition/days/${today}`, { headers: { authorization: `Bearer ${token}` } }),
      { params: Promise.resolve({ date: today }) });
    const parsed = parseMobileNutritionDayResponse(await res.json());
    expect(res.status).toBe(200); expect(parsed).toBeDefined();
    expect(JSON.stringify(parsed)).toContain(effect.mealId);
    expect((await supp(today, s.id)).events[0].nutrition.mealId).toBe(effect.mealId);
  });

  it("validación: grupos solo suplemento, Hoy no, sin configurar, unidad, 0 kcal y día con resumen histórico → nada escrito", async () => {
    const whey = food(ownerId, "Whey valida", 120);
    const s = await create("Whey valida", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    const plain = await create("Plain", null);
    backdate(s);
    const slot = s.versions[0].slots[0].slotKey, before = mealsOf("true"), events = sql(`select count(*) from public.supplement_events where user_id='${ownerId}';`);
    expect((await register(today, [await item(today, s.id, slot, 1, { mode: "create" }), await item(today, plain.id, plain.versions[0].slots[0].slotKey, 1)])).error?.message).toBe("NUTRITION_GROUP_NOT_ALLOWED");
    expect((await register(today, [{ supplementId: s.id, kind: "skip_slot", slotKey: slot, quantity: null, unit: null, customUnitLabel: null, declaredTime: null,
      revision: (await supp(today, s.id)).slotRevisions[slot], nutrition: { mode: "create" } }])).error?.message).toBe("INVALID_NUTRITION");
    expect((await register(today, [await item(today, plain.id, plain.versions[0].slots[0].slotKey, 1, { mode: "create" })])).error?.message).toBe("NUTRITION_NOT_CONFIGURED");
    expect((await register(today, [{ ...(await item(today, s.id, slot, 1, { mode: "create" })), unit: "g" }])).error?.message).toBe("INVALID_UNIT");
    expect((await register(today, [await item(today, s.id, slot, 0.0001, { mode: "create" })])).error?.message).toBe("NUTRITION_WITHOUT_CALORIES");
    expect((await register(today, [await item(today, s.id, slot, 1, { mode: "link", mealId: "nope" })])).error?.message).toBe("INVALID_ID");
    // Día con resumen histórico (importación sintética): 409 y nada escrito.
    const old = shift(today, -3);
    sql(`select set_config('request.jwt.claims', '{"sub":"${ownerId}","role":"authenticated"}', false);
      insert into public.day_logs(user_id,log_date) values('${ownerId}','${old}') on conflict do nothing;
      insert into public.meal_entries(user_id,day_log_id,final_calories,source_type,entry_kind,legacy_import_source,legacy_import_id,precision_level)
      select '${ownerId}',id,2000,'sheet_import','legacy_daily_summary','test','${randomUUID()}','historical' from public.day_logs where user_id='${ownerId}' and log_date='${old}';`);
    const historical = await register(old, [await item(old, s.id, null, 1, { mode: "create" })]);
    expect(historical.body.error).toBe("DAY_HAS_HISTORICAL_SUMMARY");
    expect(mealsOf("true")).toBe(before + 1);
    expect(sql(`select count(*) from public.supplement_events where user_id='${ownerId}';`)).toBe(events);
  });

  it("vincular: solo comida propia, activa y del día; nunca se modifica; corrección y Deshacer no la tocan", async () => {
    const s = await create("Creatina vínculo", null);
    const slot = s.versions[0].slots[0].slotKey;
    const lunch = await meal(today, 650);
    const id = lunch.body.mealId, before = mealRow(id), totalBefore = totals(today);
    const foreignMeal = await meal(today, 300, "AJENA", stranger);
    const yesterdayMeal = await meal(yesterday, 300);
    for (const target of [foreignMeal.body.mealId, yesterdayMeal.body.mealId, randomUUID()]) {
      const r = await register(today, [await item(today, s.id, slot, 1, { mode: "link", mealId: target })]);
      expect(r.body.error).toBe("SUPPLEMENT_NUTRITION_CHANGED");
    }
    const linked = await register(today, [await item(today, s.id, slot, 1, { mode: "link", mealId: id })]);
    expect(linked.status).toBe(201);
    expect(linked.body.events[0].nutrition).toMatchObject({ mode: "linked", mealId: id, mealAvailable: true, values: null });
    const ev = linked.body.events[0];
    const fixed = await call(owner, "mobile_correct_supplement_event", { idempotencyKey: randomUUID(), eventId: ev.id, expectedUpdatedAt: ev.updatedAt, quantity: 2, declaredTime: "13:00" });
    expect(fixed.status).toBe(200);
    const undo = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: linked.body.operationId,
      events: [{ id: ev.id, updatedAt: fixed.body.event.updatedAt }] });
    expect(undo.status).toBe(200); expect(undo.body.removedMealIds).toEqual([]);
    expect(mealRow(id)).toEqual(before); expect(totals(today)).toBe(totalBefore);
    // Una comida vinculada borrada en Nutrición queda como no disponible; nada se recrea.
    const second = await register(today, [await item(today, s.id, null, 1, { mode: "link", mealId: id })]);
    await deleteMeal(today, id, before.updated_at);
    expect((await supp(today, s.id)).events.find((e: { id: string }) => e.id === second.body.events[0].id).nutrition).toMatchObject({ mealAvailable: false });
    expect(mealsOf(`id='${id}' and deleted_at is null`)).toBe(0);
  });

  it("corrección y Deshacer de la comida propia: CAS contra edición ajena, borrado sin recrear, totales coherentes", async () => {
    const whey = food(ownerId, "Whey corrige", 120);
    const s = await create("Whey corrige", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    backdate(s);
    const slot = s.versions[0].slots[0].slotKey;
    // Corrección con comida intacta: reescala con el snapshot congelado (aunque el alimento cambie después).
    const a = await register(yesterday, [await item(yesterday, s.id, slot, 1, { mode: "create" })]);
    const mealA = a.body.events[0].nutrition.mealId;
    expect(mealRow(mealA)).toMatchObject({ consumed_at_source: "default_clock", final_calories: 120 });
    sql(`update public.foods set calories=1 where id='${whey.id}';`);
    const fix = await call(owner, "mobile_correct_supplement_event", { idempotencyKey: randomUUID(), eventId: a.body.events[0].id,
      expectedUpdatedAt: a.body.events[0].updatedAt, quantity: 2, declaredTime: "08:30" });
    expect(fix.status, JSON.stringify(fix)).toBe(200);
    expect(fix.body.event.nutrition).toMatchObject({ mode: "created", mealChangedElsewhere: false, values: { calories: 240, foodQuantity: 60 } });
    expect(mealRow(mealA)).toMatchObject({ final_calories: 240, description: "60 G", consumed_at_source: "user_declared" });
    let [total, sum] = totals(yesterday).split("|"); expect(Number(total)).toBe(Number(sum));
    // Edición ajena en Nutrición: corrección y Deshacer devuelven 409 y no tocan nada.
    const edited = await editMeal(yesterday, mealA, mealRow(mealA).updated_at, 500);
    expect(edited.status).toBe(200);
    const eventNow = (await supp(yesterday, s.id)).events[0];
    expect(eventNow.nutrition.mealChangedElsewhere).toBe(true);
    const blocked = await call(owner, "mobile_correct_supplement_event", { idempotencyKey: randomUUID(), eventId: eventNow.id, expectedUpdatedAt: eventNow.updatedAt, quantity: 3, declaredTime: null });
    expect(blocked.body.error).toBe("SUPPLEMENT_NUTRITION_CHANGED");
    const blockedUndo = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: a.body.operationId, events: [{ id: eventNow.id, updatedAt: eventNow.updatedAt }] });
    expect(blockedUndo.body.error).toBe("SUPPLEMENT_NUTRITION_CHANGED");
    expect(mealRow(mealA)).toMatchObject({ final_calories: 500, deleted_at: null });
    expect((await supp(yesterday, s.id)).events[0]).toMatchObject({ quantity: 2, updatedAt: eventNow.updatedAt });
    // Deshacer con comida intacta: borrado lógico de la comida propia, totales recalculados por el trigger existente.
    const b = await register(today, [await item(today, s.id, slot, 1, { mode: "create" })]);
    const mealB = b.body.events[0].nutrition.mealId;
    const undo = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: b.body.operationId,
      events: [{ id: b.body.events[0].id, updatedAt: b.body.events[0].updatedAt }] });
    expect(undo.status).toBe(200); expect(undo.body.removedMealIds).toEqual([mealB]);
    expect(mealRow(mealB).deleted_at).not.toBeNull();
    [total, sum] = totals(today).split("|"); expect(Number(total)).toBe(Number(sum));
    // Comida propia borrada en Nutrición: Deshacer anula el evento y no recrea la comida.
    const c = await register(today, [await item(today, s.id, null, 1, { mode: "create" })]);
    const mealC = c.body.events[0].nutrition.mealId;
    await deleteMeal(today, mealC, mealRow(mealC).updated_at);
    const undoC = await call(owner, "mobile_undo_supplement_operation", { idempotencyKey: randomUUID(), operationId: c.body.operationId,
      events: [{ id: c.body.events[0].id, updatedAt: c.body.events[0].updatedAt }] });
    expect(undoC.status).toBe(200); expect(undoC.body.removedMealIds).toEqual([]);
    expect(mealsOf(`idempotency_key='supp:${c.body.operationId}:1'`)).toBe(1);
    expect(mealsOf(`idempotency_key='supp:${c.body.operationId}:1' and deleted_at is null`)).toBe(0);
  });

  it("eliminar suplemento (E2): conserva comidas creadas y vinculadas, totales idénticos, replay sin efecto nuevo", async () => {
    const whey = food(ownerId, "Whey elimina", 120);
    const s = await create("Whey elimina", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    const slot = s.versions[0].slots[0].slotKey, key = randomUUID();
    const body = [await item(today, s.id, slot, 1, { mode: "create" })];
    const made = await register(today, body, key);
    const lunch = (await meal(today, 400)).body.mealId;
    await register(today, [await item(today, s.id, null, 1, { mode: "link", mealId: lunch })]);
    const snapshot = sql(`select jsonb_agg(to_jsonb(m) order by id)::text from public.meal_entries m where user_id='${ownerId}';`), totalBefore = totals(today);
    const current = await supp(today, s.id);
    const deleted = await call(owner, "mobile_mutate_supplement", { idempotencyKey: randomUUID(), operation: "delete", supplementId: s.id,
      expectedUpdatedAt: current.updatedAt, confirmation: "whey ELIMINA" });
    expect(deleted.status).toBe(200);
    expect(sql(`select jsonb_agg(to_jsonb(m) order by id)::text from public.meal_entries m where user_id='${ownerId}';`)).toBe(snapshot);
    expect(totals(today)).toBe(totalBefore);
    expect(Number(sql(`select count(*) from public.supplement_nutrition_effects where user_id='${ownerId}' and meal_entry_id in ('${made.body.events[0].nutrition.mealId}','${lunch}');`))).toBe(0);
    const replay = await register(today, body, key);
    expect(replay).toMatchObject({ status: 409, replayed: true, body: { error: "SUPPLEMENT_DELETED" } });
    expect(JSON.stringify(replay.body)).not.toMatch(/WHEY|calories/i);
    expect(mealsOf(`idempotency_key like 'supp:${made.body.operationId}:%'`)).toBe(1);
  });

  it("concurrencia: registros con comida en paralelo a comidas de Nutrición, sin deadlock ni totales rotos; cuentas separadas", async () => {
    const whey = food(ownerId, "Whey paralelo", 120);
    const s = await create("Whey paralelo", { foodId: whey.id, foodVersion: whey.version, quantityPerUnit: 30 });
    backdate(s);
    const date = shift(today, -5);
    const jobs = [] as Promise<Receipt>[];
    for (let i = 0; i < 6; i++) {
      jobs.push(meal(date, 100 + i));
      jobs.push(item(date, s.id, null, 1, { mode: "create" }).then(x => register(date, [x])));
    }
    const results = await Promise.all(jobs);
    expect(results.every(r => !r.error), JSON.stringify(results.filter(r => r.error))).toBe(true);
    // Los adicionales comparten scheduleRevision: los que leyeron antes de otro registro reciben conflicto; nunca deadlock.
    expect(results.every(r => [200, 201, 409].includes(r.status))).toBe(true);
    const created = results.filter(r => r.body.status === "registered").length;
    expect(created).toBeGreaterThan(0);
    expect(Number(sql(`select count(*) from public.supplement_nutrition_effects ef join public.supplement_events e on e.id=ef.event_id
      where e.user_id='${ownerId}' and e.log_date='${date}';`))).toBe(created);
    const [total, sum] = totals(date).split("|"); expect(Number(total)).toBe(Number(sum));
    expect((await stranger.from("supplement_nutrition_effects").select("id")).data).toEqual([]);
    expect(Number(sql(`select count(*) from public.supplement_nutrition_effects where user_id='${ownerId}';`))).toBeGreaterThan(0);
  }, 30_000);

  it("borrado de cuenta: limpia efectos, eventos y comidas propias sin tocar otra cuenta", async () => {
    const foreignMeal = (await meal(today, 250, "AJENA", stranger)).body.mealId;
    const deleted = await owner.rpc("mobile_delete_account", { p_confirmation: "ELIMINAR" });
    expect(deleted.error).toBeNull();
    for (const table of ["supplement_nutrition_effects", "supplement_events", "supplements", "meal_entries"]) {
      expect(Number(sql(`select count(*) from public.${table} where user_id='${ownerId}';`))).toBe(0);
    }
    expect(Number(sql(`select count(*) from public.meal_entries where id='${foreignMeal}' and deleted_at is null;`))).toBe(1);
  });
});
