// Disposable local Postgres ONLY: a `supabase_db_ownlevel-receipt-*` container with every migration applied.
// Skipped without the variable. Synthetic user, one rolled-back transaction per case; never points at a remote project.
// OWNLEVEL_HOME_DAY_TYPE_DB=<db container> npx vitest run src/lib/mobile-api/home-day-type.local.test.ts
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildMobileHomeDayType, type MobileHomeSources } from "./home";

const container = process.env.OWNLEVEL_HOME_DAY_TYPE_DB;
const TODAY = "(now() at time zone 'America/Argentina/Cordoba')::date";
const EVERY_DAY = (works: boolean) => `insert into public.work_schedule_periods
  (user_id, name, effective_from, monday, tuesday, wednesday, thursday, friday, saturday, sunday)
  values (auth.uid(), 'Semana', ${TODAY}, ${Array(7).fill(works).join(", ")});`;
const GYM = `update public.day_logs set gym_override = true, gym_override_source = 'manual_web', gym_override_reason = 'x';`;
const SESSION = `insert into public.workout_sessions (user_id, day_log_id, session_name, status, started_at, ended_at)
  select auth.uid(), id, 'Push', 'completed', now() - interval '1 hour', now() from public.day_logs;`;
const ENERGY = `insert into public.energy_config_periods
  (user_id, effective_from, activity_level, activity_factor, base_expenditure_mode, training_expenditure_delta_kcal)
  values (auth.uid(), ${TODAY}, 'low', 1.2, 'automatic', 200);`;

describe.runIf(!!container)("the day type of /home against resolve_nutrition_context", () => {
  const user = randomUUID();
  const run = (input: string) => {
    const result = spawnSync("docker", ["exec", "-i", container!, "psql", "-X", "-q", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"], { input, encoding: "utf8" });
    if (result.status !== 0) throw Error(result.stderr || result.stdout);
    return result.stdout.trim();
  };

  beforeAll(() => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    run(`insert into auth.users (id, email) values ('${user}', '${user}@example.invalid');`);
  });

  /** The row get_or_create_day_log gives /home, and what the resolver says of the same day at that moment. */
  function read(setup: string) {
    const [day, resolved, sessions] = run(`begin;
      set local role authenticated;
      set local request.jwt.claims = '{"sub":"${user}","role":"authenticated"}';
      do $$ begin perform public.get_or_create_day_log(${TODAY}); end $$;
      ${setup}
      select row_to_json(d) from public.get_or_create_day_log(${TODAY}) d;
      select row_to_json(r) from public.resolve_nutrition_context(${TODAY}) r;
      select count(*) from public.workout_sessions where status = 'completed';
      rollback;`).split("\n").map((line) => JSON.parse(line));
    // The projection /home reads is exactly the resolver's: nothing is derived twice.
    expect({ gym: [day.gym_effective_snapshot, day.gym_source_snapshot], work: [day.work_effective_snapshot, day.work_source_snapshot] })
      .toEqual({ gym: [resolved.gym_effective, resolved.gym_source], work: [resolved.work_effective, resolved.work_source] });
    const nutrition = { status: "ok", data: { dayLog: day, context: {
      gym: { effective: day.gym_effective_snapshot ?? false, source: day.gym_source_snapshot ?? "none" },
      work: { effective: day.work_effective_snapshot, source: day.work_source_snapshot } } } } as unknown as MobileHomeSources["nutrition"];
    const training = { status: "ok", data: { todaySessions: Array(sessions).fill({}) } } as unknown as MobileHomeSources["training"];
    return buildMobileHomeDayType(nutrition, training);
  }

  const unknown = { state: "unknown", source: null };
  it.each([
    ["nothing declared", "", unknown, unknown],
    ["a schedule with work today", EVERY_DAY(true), unknown, { state: "work", source: "schedule" }],
    ["a schedule without work today is off work, not rest", EVERY_DAY(false), unknown, { state: "off", source: "schedule" }],
    ["a work override over the schedule", `${EVERY_DAY(true)} update public.day_logs set work_override = false, work_override_source = 'manual_web', work_override_reason = 'x';`, unknown, { state: "off", source: "override" }],
    ["a completed session", SESSION, { state: "done", source: "workout" }, unknown],
    ["a declared training without a session", GYM, { state: "done", source: "override" }, unknown],
    ["a declared training and a session", `${GYM} ${SESSION}`, { state: "done", source: "workout" }, unknown],
    ["with the current energy settings the resolver ignores the declaration", `${ENERGY} ${GYM}`, unknown, unknown],
    ["with the current energy settings a session still counts", `${ENERGY} ${SESSION}`, { state: "done", source: "workout" }, unknown],
    ["a discarded session leaves the day unknown again", `${SESSION} update public.workout_sessions set status = 'discarded';`, unknown, unknown],
  ])("%s", (_name, setup, training, work) => {
    expect(read(setup)).toEqual({ training, work });
  });

  it("the database cannot hold a declared «did not train»", () => {
    expect(() => read(`update public.day_logs set gym_override = false, gym_override_source = 'manual_web', gym_override_reason = 'x';`)).toThrow(/gym_override/);
  });
});
