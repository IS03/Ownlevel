// Disposable local Supabase ONLY: loopback API and an `ownlevel-receipt-*` container. Skipped without both variables. Synthetic accounts and meals.
// OWNLEVEL_COPY_LOCAL_STATUS=<status.json> OWNLEVEL_COPY_LOCAL_DB=<db container> npx vitest run src/lib/mobile-api/nutrition-meal-copy.local.test.ts
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));

const statusFile = process.env.OWNLEVEL_COPY_LOCAL_STATUS, container = process.env.OWNLEVEL_COPY_LOCAL_DB;
type Copied = { operationId: string; date: string; meals: { id: string; updatedAt: string }[] };
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

describe.runIf(!!statusFile && !!container)('meal copy over HTTP against a disposable Postgres', () => {
  let owner: string, stranger: string, ownerId: string, today: string, source: string, target: string;
  const sql = (input: string) => {
    const run = spawnSync('docker', ['exec', '-i', container!, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], { input, encoding: 'utf8' });
    if (run.status !== 0) throw Error(run.stderr || run.stdout);
    return run.stdout.trim();
  };
  const post = async (token: string | null, call: (request: Request) => Promise<Response>, body: unknown) => {
    const response = await call(new Request('http://127.0.0.1/x', { method: 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  const copy = async (date: string, meals: unknown, key: string = randomUUID(), token: string | null = owner) => post(token, async r => (await import('./nutrition-meal-copy-server')).mealCopyResponse(r, date), { idempotencyKey: key, sourceDate: source, meals });
  const undo = async (operationId: string, key: string = randomUUID(), token: string | null = owner) => post(token, async r => (await import('./nutrition-meal-copy-server')).mealCopyUndoResponse(r, operationId), { idempotencyKey: key });
  const items = async (time: string | null = null) => (await dayMeals(source)).map(m => ({ id: m.id, updatedAt: m.updatedAt, mealLabel: m.mealLabel, time }));
  const dayMeals = async (date: string) => {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${owner}` } } });
    const { data, error } = await client.rpc('mobile_read_nutrition_day', { p_log_date: date }); if (error) throw error;
    const { buildMobileNutritionDayResponse } = await import('./nutrition-day');
    const day = buildMobileNutritionDayResponse(date, data);
    if (day.nutrition.status !== 'ok') throw Error('day unavailable');
    return day.nutrition.data.meals;
  };

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error('Refuse a non-disposable container');
    const status = JSON.parse(readFileSync(statusFile!, 'utf8'));
    if (new URL(status.API_URL).hostname !== '127.0.0.1') throw Error('Loopback API required');
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
    const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const email = `copy-${randomUUID()}@example.invalid`, password = randomBytes(24).toString('hex');
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true }); if (made.error) throw made.error;
      const signed = await createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password }); if (signed.error) throw signed.error;
      sql(`insert into public.profiles(user_id) values('${made.data.user.id}') on conflict do nothing;`);
      return { token: signed.data.session!.access_token, id: made.data.user.id };
    };
    ({ token: owner, id: ownerId } = await signIn()); ({ token: stranger } = await signIn());
    today = sql("select (now() at time zone 'America/Argentina/Cordoba')::date;"); source = shift(today, -3); target = shift(today, -1);
    sql(`insert into public.day_logs(user_id,log_date) values('${ownerId}','${source}');
      insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,source_type,meal_label,precision_level)
      select '${ownerId}',id,t.title,t.kcal,t.protein,'manual',t.label,'estimated' from public.day_logs, (values('Avena',300,10.5,'breakfast'),('Fideos',600,null,'lunch')) t(title,kcal,protein,label) where user_id='${ownerId}' and log_date='${source}';`);
  }, 60_000);

  it('copies a day to a past day without a time, and undoes the whole group', async () => {
    const done = await copy(target, await items()); expect(done.status).toBe(201);
    const meals = await dayMeals(target);
    expect(meals).toHaveLength(2);
    expect(meals.every(m => !m.timeKnown && m.precision === 'estimated' && m.sourceType === 'manual')).toBe(true);
    expect(meals.find(m => m.mealLabel === 'lunch')).toMatchObject({ calories: 600, proteinG: null });
    expect((await undo((done.body as Copied).operationId, randomUUID(), stranger)).status).toBe(404);
    expect((await undo((done.body as Copied).operationId)).status).toBe(200);
    expect(await dayMeals(target)).toHaveLength(0);
  });
  it('today keeps the load time and a past day the chosen one', async () => {
    const now = await copy(today, await items()); expect(now.status).toBe(201);
    expect((await dayMeals(today)).every(m => m.timeKnown)).toBe(true);
    const chosen = await copy(target, await items('13:15')); expect(chosen.status).toBe(201);
    expect((await dayMeals(target)).every(m => m.timeKnown && Date.parse(m.consumedAt) === Date.parse(`${target}T13:15:00-03:00`))).toBe(true);
    await undo((now.body as Copied).operationId); await undo((chosen.body as Copied).operationId);
  });
  it('ten simultaneous taps of the same intent create one group; two undos remove it once', async () => {
    const meals = await items(), key = randomUUID();
    const answers = await Promise.all(Array.from({ length: 10 }, () => copy(target, meals, key)));
    expect(new Set(answers.map(a => JSON.stringify(a.body))).size).toBe(1); expect(answers.every(a => a.status === 201)).toBe(true);
    expect(await dayMeals(target)).toHaveLength(2);
    const undoKey = randomUUID(), undone = await Promise.all([undo((answers[0].body as Copied).operationId, undoKey), undo((answers[0].body as Copied).operationId, undoKey)]);
    expect(undone.map(u => u.status)).toEqual([200, 200]); expect(await dayMeals(target)).toHaveLength(0);
  });
  it('refuses the future, another account, an anonymous request and a day with a historical summary', async () => {
    const meals = await items();
    expect((await copy(shift(today, 1), meals)).status).toBe(400);
    expect(await copy(target, meals, randomUUID(), stranger)).toMatchObject({ status: 404, body: { error: 'NOT_FOUND' } });
    expect((await copy(target, meals, randomUUID(), null)).status).toBe(401);
    const summary = shift(today, -8);
    sql(`insert into public.day_logs(user_id,log_date) values('${ownerId}','${summary}');
      insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type,entry_kind,precision_level,legacy_import_source,legacy_import_id) select '${ownerId}',id,'Día',2000,'sheet_import','legacy_daily_summary','historical','x','${randomUUID()}' from public.day_logs where user_id='${ownerId}' and log_date='${summary}';`);
    expect(await copy(summary, meals)).toMatchObject({ status: 409, body: { error: 'DAY_HAS_HISTORICAL_SUMMARY' } });
    expect(await dayMeals(target)).toHaveLength(0);
  });
});
