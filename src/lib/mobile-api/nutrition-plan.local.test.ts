// Disposable local Supabase ONLY: loopback API and an `ownlevel-receipt-*` container. Skipped without both variables. Synthetic accounts and meals.
// OWNLEVEL_PLAN_LOCAL_STATUS=<status.json> OWNLEVEL_PLAN_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/nutrition-plan.local.test.ts
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlannedDay, PlannedMeal } from './nutrition-plan-contract';
vi.mock('server-only', () => ({}));

const statusFile = process.env.OWNLEVEL_PLAN_LOCAL_STATUS, container = process.env.OWNLEVEL_PLAN_LOCAL_DB;
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- synthetic receipts inspected by the assertions.
type Answer = { status: number; body: any };

describe.runIf(!!statusFile && !!container)('plan of the day over HTTP against a disposable Postgres', () => {
  let owner: string, stranger: string, ownerId: string, strangerId: string, today: string, food: string, saved: string, composite: string, item: string;
  const sql = (input: string) => {
    const run = spawnSync('docker', ['exec', '-i', container!, 'psql', '-X', '-q', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], { input, encoding: 'utf8' });
    if (run.status !== 0) throw Error(run.stderr || run.stdout);
    return run.stdout.trim();
  };
  const client = (token: string): SupabaseClient => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const server = () => import('./nutrition-plan-server');
  const send = async (token: string | null, call: (request: Request) => Promise<Response>, body?: unknown): Promise<Answer> => {
    const response = await call(new Request('http://127.0.0.1/x', { method: body ? 'POST' : 'GET', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }));
    return { status: response.status, body: await response.json() };
  };
  const read = async (date: string, token: string | null = owner) => send(token, async r => (await server()).plannedDayResponse(r, date));
  const planned = async (date: string, token = owner): Promise<PlannedMeal[]> => { const r = await read(date, token); if (r.status !== 200) throw Error(JSON.stringify(r)); return (r.body as PlannedDay).meals; };
  const create = (date: string, body: object, key: string = randomUUID(), token: string | null = owner) => send(token, async r => (await server()).planCreateResponse(r, date), { idempotencyKey: key, selection: null, copy: null, ...body });
  const change = (m: PlannedMeal, body: object, key: string = randomUUID(), token = owner) => send(token, async r => (await server()).planChangeResponse(r, m.id), { idempotencyKey: key, updatedAt: m.updatedAt, ...body });
  const eat = (m: PlannedMeal, patch: object = {}, key: string = randomUUID(), token = owner) => send(token, async r => (await server()).planEatResponse(r, m.id),
    { idempotencyKey: key, updatedAt: m.updatedAt, quantity: m.quantity, mealLabel: m.mealLabel, time: null, ...patch });
  const undo = (operationId: string, key: string = randomUUID(), token = owner) => send(token, async r => (await server()).planUndoResponse(r, operationId), { idempotencyKey: key });
  const version = async (kind: 'food' | 'saved', id: string): Promise<string> => {
    if (kind === 'food') return sql(`select public.mobile_quick_source_version(to_jsonb(f)) from public.foods f where id='${id}';`);
    const { data, error } = await client(owner).rpc('mobile_read_quick_options'); if (error) throw error;
    return data.saved.rows.find((r: { id: string }) => r.id === id).version;
  };
  const chicken = async (quantity = 200, patch: object = {}) => ({ selection: { source: { kind: 'food', id: food, version: await version('food', food) }, quantities: [{ itemId: food, quantity }], mealLabel: 'lunch', time: '13:00', ...patch } });
  const toast = async (patch: object = {}) => ({ selection: { source: { kind: 'saved', id: saved, version: await version('saved', saved) }, quantities: null, mealLabel: 'breakfast', time: null, ...patch } });
  const dayOf = async (date: string) => {
    const { data, error } = await client(owner).rpc('mobile_read_nutrition_day', { p_log_date: date }); if (error) throw error;
    const day = (await import('./nutrition-day')).buildMobileNutritionDayResponse(date, data);
    if (day.nutrition.status !== 'ok') throw Error('day unavailable');
    return day.nutrition.data;
  };
  const move = (id: string, date: string) => sql(`update public.planned_meals set plan_date='${date}' where id='${id}';`);

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error('Refuse a non-disposable container');
    const status = JSON.parse(readFileSync(statusFile!, 'utf8'));
    if (new URL(status.API_URL).hostname !== '127.0.0.1') throw Error('Loopback API required');
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
    const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const email = `plan-${randomUUID()}@example.invalid`, password = randomBytes(24).toString('hex');
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true }); if (made.error) throw made.error;
      const signed = await createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password }); if (signed.error) throw signed.error;
      sql(`insert into public.profiles(user_id) values('${made.data.user.id}') on conflict do nothing;`);
      return { token: signed.data.session!.access_token, id: made.data.user.id };
    };
    ({ token: owner, id: ownerId } = await signIn()); ({ token: stranger, id: strangerId } = await signIn());
    today = sql("select (now() at time zone 'America/Argentina/Cordoba')::date;");
    food = sql(`insert into public.foods(user_id,name,serving_quantity,serving_unit,calories,protein_g,carbs_g,fat_g) values('${ownerId}','Pollo',100,'g',165,31.05,null,3.6) returning id;`);
    saved = sql(`insert into public.saved_meals(user_id,name,description,template_type,calories,protein_g) values('${ownerId}','Tostadas','2 con queso','manual',301,12.5) returning id;`);
    composite = sql(`insert into public.saved_meals(user_id,name,template_type,calories,protein_g) values('${ownerId}','Guiso','composite',400,20) returning id;`);
    item = sql(`insert into public.saved_meal_items(saved_meal_id,user_id,label,quantity,unit,base_quantity,base_calories,base_protein_g,position) values('${composite}','${ownerId}','Lentejas',200,'g',100,200,10,0) returning id;`);
  }, 60_000);
  beforeEach(() => { sql(`delete from public.planned_meals where user_id='${ownerId}';`); });

  it('plans a food without touching the day, and freezes its values', async () => {
    const date = shift(today, 2), done = await create(date, await chicken());
    expect(done).toMatchObject({ status: 201, body: { status: 'planned', date } });
    const [m] = await planned(date);
    // What is missing stays missing.
    expect(m).toMatchObject({ title: 'POLLO', description: '200 G', calories: 330, proteinG: 62.1, carbsG: null, fatG: 7.2, quantity: 200, unit: 'g', mealLabel: 'lunch', time: '13:00', source: 'same' });
    expect((await dayOf(date)).dayState).toBe('missing');
    expect(sql(`select count(*) from public.day_logs where user_id='${ownerId}' and log_date='${date}';`)).toBe('0');
  });
  it('accepts from today to seven days ahead and nothing else', async () => {
    const option = await toast();
    for (const days of [0, 7]) expect((await create(shift(today, days), option)).status).toBe(201);
    for (const days of [-1, 8]) expect(await create(shift(today, days), option)).toMatchObject({ status: 400, body: { message: 'Se puede prever de hoy a siete días.' } });
    const [m] = await planned(today);
    expect((await change(m, { operation: 'edit', date: shift(today, 8), mealLabel: null, time: null, quantity: 1 })).status).toBe(400);
    expect(await planned(today)).toEqual([m]);
  });
  it('edits quantity, moment, time and day from the frozen values, without piling up rounding', async () => {
    await create(today, await chicken(200));
    let [m] = await planned(today);
    for (const quantity of [33.333, 1000, 150]) { expect((await change(m, { operation: 'edit', date: today, mealLabel: 'dinner', time: null, quantity })).status).toBe(200); [m] = await planned(today); }
    expect(m).toMatchObject({ quantity: 150, calories: 248, proteinG: 46.58, description: '150 G', mealLabel: 'dinner', time: null, base: { quantity: 200, calories: 330 } });
    const stale = { ...m }; expect((await change(m, { operation: 'edit', date: shift(today, 3), mealLabel: 'dinner', time: '21:30', quantity: 150 })).status).toBe(200);
    expect(await planned(today)).toEqual([]); [m] = await planned(shift(today, 3)); expect(m.time).toBe('21:30');
    expect(await change(stale, { operation: 'remove' })).toMatchObject({ status: 409, body: { error: 'PLAN_CHANGED' } });
    const key = randomUUID(); expect((await change(m, { operation: 'remove' }, key)).status).toBe(200); expect((await change(m, { operation: 'remove' }, key)).body.status).toBe('removed');
    expect(await planned(shift(today, 3))).toEqual([]);
  });
  it('another account neither sees nor touches it; without a session there is nothing', async () => {
    await create(today, await toast()); const [m] = await planned(today);
    expect(await planned(today, stranger)).toEqual([]);
    expect((await eat(m, {}, randomUUID(), stranger)).status).toBe(404);
    expect((await change(m, { operation: 'remove' }, randomUUID(), stranger)).status).toBe(404);
    expect(await create(today, await toast(), randomUUID(), stranger)).toMatchObject({ status: 409, body: { error: 'QUICK_SOURCE_UNAVAILABLE' } });
    expect((await read(today, null)).status).toBe(401); expect((await create(today, await toast(), randomUUID(), null)).status).toBe(401);
    expect((await client(stranger).from('planned_meals').select('id')).data).toEqual([]);
    expect((await client(owner).from('planned_meals').select('id')).data).toHaveLength(1);
    for (const write of [client(owner).from('planned_meals').insert({ user_id: ownerId, plan_date: today, base_quantity: 1, quantity: 1, base_calories: 1 }), client(owner).from('planned_meals').delete().eq('id', m.id), client(owner).from('planned_meals').update({ quantity: 9 }).eq('id', m.id)])
      expect((await write).error?.code).toBe('42501');
    expect(await planned(today)).toEqual([m]);
  });
  it('a ChatGPT token reads and writes nothing of the plan', async () => {
    await create(today, await toast());
    const as = (statement: string) => { try { return sql(`begin; select set_config('request.jwt.claims','{"sub":"${ownerId}","role":"authenticated","client_id":"${randomUUID()}"}',true); set local role authenticated; ${statement} rollback;`); } catch (error) { return String(error); } };
    expect(as('select count(*) from public.planned_meals;').split('\n').at(-1)).toBe('0');
    expect(as(`select public.mobile_read_planned_meals('${today}');`)).toContain('UNAUTHORIZED');
    expect(as(`select public.mobile_plan_meals('{}');`)).toContain('UNAUTHORIZED');
  });
  it('«Lo comí» today creates one meal at the time of loading, and one undo reverts both', async () => {
    await create(today, await toast({ time: '08:00' })); const [m] = await planned(today), before = (await dayOf(today)).meals.length;
    const done = await eat(m, { quantity: 1.5 }); expect(done).toMatchObject({ status: 201, body: { status: 'eaten', date: today, id: m.id } });
    const day = await dayOf(today), meal = day.meals.find(x => x.id === done.body.meal.id)!;
    expect(day.meals).toHaveLength(before + 1);
    expect(meal).toMatchObject({ title: 'TOSTADAS', description: '1,5 PORCIONES · 2 CON QUESO', calories: 452, proteinG: 18.75, carbsG: null, fatG: null, mealLabel: 'breakfast', timeKnown: true, sourceType: 'manual' });
    expect(Math.abs(Date.parse(meal.consumedAt) - Date.now())).toBeLessThan(60_000);
    expect(await planned(today)).toEqual([]);
    expect((await undo(done.body.operationId, randomUUID(), stranger)).status).toBe(404);
    const key = randomUUID(); expect((await undo(done.body.operationId, key)).status).toBe(200); expect((await undo(done.body.operationId, key)).status).toBe(200);
    expect((await dayOf(today)).meals).toHaveLength(before);
    expect((await planned(today))[0]).toMatchObject({ id: m.id, quantity: 1, time: '08:00' });
    expect(await undo(done.body.operationId)).toMatchObject({ status: 409, body: { error: 'PLAN_CHANGED' } });
  });
  it('late: the meal goes to the planned day, with the chosen time or none; never in a future day', async () => {
    const past = shift(today, -2);
    for (const [time, known] of [[null, false], ['13:40', true]] as const) {
      await create(today, await chicken()); const id = (await planned(today))[0].id; move(id, past);
      const [m] = await planned(past), done = await eat(m, { time }); expect(done).toMatchObject({ status: 201, body: { date: past } });
      const meal = (await dayOf(past)).meals.find(x => x.id === done.body.meal.id)!;
      // The planned 13:00 is never the time of the meal.
      expect(meal.timeKnown).toBe(known); if (time) expect(Date.parse(meal.consumedAt)).toBe(Date.parse(`${past}T${time}:00-03:00`));
    }
    await create(shift(today, 1), await toast()); const [m] = await planned(shift(today, 1));
    expect(await eat(m)).toMatchObject({ status: 400, body: { message: 'Todavía no llegó ese día.' } });
    expect((await dayOf(shift(today, 1))).dayState).toBe('missing');
  });
  it('ten simultaneous taps make one meal, with the same key or with different ones', async () => {
    for (const same of [true, false]) {
      await create(today, await toast()); const [m] = await planned(today), before = (await dayOf(today)).meals.length, key = randomUUID();
      const answers = await Promise.all(Array.from({ length: 10 }, () => eat(m, {}, same ? key : randomUUID())));
      expect((await dayOf(today)).meals).toHaveLength(before + 1);
      const created = answers.filter(a => a.status === 201); expect(created).toHaveLength(same ? 10 : 1);
      if (same) expect(new Set(created.map(a => JSON.stringify(a.body))).size).toBe(1);
      else expect(answers.filter(a => a.status !== 201).every(a => a.body.error === 'PLAN_ALREADY_EATEN')).toBe(true);
    }
    const key = randomUUID(), body = await toast(), twice = await Promise.all([create(shift(today, 4), body, key), create(shift(today, 4), body, key)]);
    expect(twice[0]).toEqual(twice[1]); expect(await planned(shift(today, 4))).toHaveLength(1);
    expect(await create(shift(today, 5), body, key)).toMatchObject({ status: 409, body: { error: 'IDEMPOTENCY_KEY_REUSED' } });
  });
  it('undo refuses when the meal was edited afterwards', async () => {
    await create(today, await toast()); const done = await eat((await planned(today))[0]);
    sql(`update public.meal_entries set final_calories=999 where id='${done.body.meal.id}';`);
    expect(await undo(done.body.operationId)).toMatchObject({ status: 409, body: { error: 'PLAN_CHANGED' } });
    expect(sql(`select deleted_at is null from public.meal_entries where id='${done.body.meal.id}';`)).toBe('t'); expect(await planned(today)).toEqual([]);
  });
  it('says when the saved meal changed, keeps the frozen values and brings the current ones only when asked', async () => {
    await create(today, await toast()); sql(`update public.saved_meals set calories=350 where id='${saved}';`);
    let [m] = await planned(today); expect(m).toMatchObject({ source: 'changed', calories: 301 });
    expect((await change(m, { operation: 'refresh' })).status).toBe(200); [m] = await planned(today); expect(m).toMatchObject({ source: 'same', calories: 350 });
    sql(`update public.saved_meals set is_active=false where id='${saved}';`);
    [m] = await planned(today); expect(m).toMatchObject({ source: 'missing', calories: 350 });
    expect(await change(m, { operation: 'refresh' })).toMatchObject({ status: 409, body: { error: 'PLAN_SOURCE_UNAVAILABLE' } });
    expect((await eat(m)).status).toBe(201);
    sql(`update public.saved_meals set is_active=true,calories=301 where id='${saved}';`);
  });
  it('plans a composite at its own quantities and a plate, each with its versions', async () => {
    const guiso = await version('saved', composite), pollo = await version('food', food), date = shift(today, 6);
    expect((await create(date, { selection: { source: { kind: 'saved', id: composite, version: guiso }, quantities: [{ itemId: item, quantity: 300 }], mealLabel: null, time: null } })).status).toBe(201);
    expect((await create(date, { selection: { source: { kind: 'plate', title: 'Combo', saveToLibrary: false }, quantities: [{ itemId: food, quantity: 100, version: pollo }, { itemId: composite, quantity: 2, version: guiso, kind: 'saved' }], mealLabel: 'dinner', time: null } })).status).toBe(201);
    let meals = await planned(date);
    expect(meals.map(m => [m.title, m.calories, m.proteinG, m.unit, m.source])).toEqual([['GUISO', 600, 30, null, 'same'], ['COMBO', 965, 71.05, null, 'same']]);
    sql(`update public.foods set calories=170 where id='${food}';`); meals = await planned(date);
    expect(meals.map(m => m.source)).toEqual(['same', 'changed']);
    expect((await change(meals[1], { operation: 'refresh' })).status).toBe(200); expect((await planned(date))[1]).toMatchObject({ calories: 970, source: 'same' });
    sql(`update public.foods set calories=165 where id='${food}';`);
  });
  it('copies several meals to the plan as one group with one undo', async () => {
    const source = shift(today, -5), date = shift(today, 1);
    sql(`insert into public.day_logs(user_id,log_date) values('${ownerId}','${source}'); insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,source_type,meal_label) select '${ownerId}',id,t.a,t.k,t.p,'manual',t.l from public.day_logs,(values('Avena',300,10.5,'breakfast'),('Fideos',600,null,null)) t(a,k,p,l) where user_id='${ownerId}' and log_date='${source}';`);
    const origin = await dayOf(source), meals = origin.meals.map(m => ({ id: m.id, updatedAt: m.updatedAt, mealLabel: m.mealLabel ?? 'lunch' }));
    const done = await create(date, { copy: { sourceDate: source, meals } }); expect(done).toMatchObject({ status: 201 }); expect(done.body.meals).toHaveLength(2);
    const plan = await planned(date); expect(plan.find(m => m.title === 'FIDEOS')).toMatchObject({ calories: 600, proteinG: null, mealLabel: 'lunch', time: null, source: null });
    expect(await dayOf(source)).toEqual(origin); expect((await dayOf(date)).dayState).toBe('missing');
    expect((await undo(done.body.operationId)).status).toBe(200); expect(await planned(date)).toEqual([]);
    expect(await create(date, { copy: { sourceDate: source, meals } }, randomUUID(), stranger)).toMatchObject({ status: 404 });
    expect(await create(date, { copy: { sourceDate: source, meals: [{ ...meals[0], updatedAt: '2020-01-01T00:00:00Z' }] } })).toMatchObject({ status: 409, body: { error: 'MEALS_CHANGED' } });
    const again = await create(date, { copy: { sourceDate: source, meals } }); await change((await planned(date))[0], { operation: 'remove' });
    expect(await undo(again.body.operationId)).toMatchObject({ status: 409, body: { error: 'PLAN_CHANGED' } }); expect(await planned(date)).toHaveLength(1);
  });
  it('a day with a historical summary takes no detailed meals, and the plan stays', async () => {
    const past = shift(today, -6); await create(today, await toast()); move((await planned(today))[0].id, past);
    sql(`insert into public.day_logs(user_id,log_date) values('${ownerId}','${past}'); insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type,entry_kind,precision_level,legacy_import_source,legacy_import_id) select '${ownerId}',id,'Día',2000,'sheet_import','legacy_daily_summary','historical','x','${randomUUID()}' from public.day_logs where user_id='${ownerId}' and log_date='${past}';`);
    expect(await eat((await planned(past))[0])).toMatchObject({ status: 409, body: { error: 'DAY_HAS_HISTORICAL_SUMMARY' } }); expect(await planned(past)).toHaveLength(1);
  });
  it('deleting the account takes the plan with it and leaves the other account alone', async () => {
    sql(`insert into public.planned_meals(user_id,plan_date,base_quantity,quantity,base_calories) values('${strangerId}','${today}',1,1,100);`);
    await create(today, await toast()); await eat((await planned(today))[0]); await create(today, await toast());
    const { error } = await client(owner).rpc('mobile_delete_account', { p_confirmation: 'ELIMINAR' }); expect(error).toBeNull();
    expect(sql(`select count(*) from public.planned_meals where user_id='${ownerId}';`)).toBe('0'); expect(sql(`select count(*) from public.planned_meals where user_id='${strangerId}';`)).toBe('1');
    expect(sql(`select count(*) from public.mobile_idempotency_keys where user_id='${ownerId}';`)).toBe('0');
  });
});
