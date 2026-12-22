// F4.2b · Rutas HTTP reales de Mobile API v1 contra Supabase local descartable (Auth + PostgREST + Postgres).
// Se omite sin las dos variables. Solo usuarios y datos sintéticos; nunca apunta a un proyecto remoto.
// OWNLEVEL_FAVORITES_LOCAL_STATUS=<status.json> OWNLEVEL_FAVORITES_LOCAL_DB=supabase_db_ownlevel-receipt-<8 hex> \
//   npx vitest run src/lib/mobile-api/exercise-favorites-routes.local.test.ts --no-file-parallelism
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_FAVORITES_LOCAL_STATUS, container = process.env.OWNLEVEL_FAVORITES_LOCAL_DB;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cuerpos JSON sintéticos inspeccionados por las aserciones.
type Reply = { status: number; body: Record<string, any> };
type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;

describe.runIf(!!statusFile && !!container)("F4.2b favoritos: rutas HTTP reales contra Supabase local", () => {
  let ownerToken: string, strangerToken: string;
  const exercises = import("@/app/api/mobile/v1/training/exercises/route");
  const item = import("@/app/api/mobile/v1/training/exercises/[id]/route");
  const favorites = import("@/app/api/mobile/v1/training/exercise-favorites/route");

  const send = async (module: Promise<Record<string, unknown>>, method: string, path: string,
    body?: unknown, params: Record<string, string> = {}, bearer: string | null = ownerToken): Promise<Reply> => {
    const handler = (await module)[method] as Handler;
    const { NextRequest } = await import("next/server");
    const response = await handler(new NextRequest(`http://127.0.0.1/api/mobile/v1/training/${path}`, { method,
      headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve(params) });
    return { status: response.status, body: await response.json() };
  };
  const exercise = (name: string) => ({ name, muscleGroup: "pecho", muscleGroupLabel: null, implement: "Barra", weightMode: null,
    suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
    suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null });
  const create = async (bearer = ownerToken): Promise<string> => (await send(exercises, "POST", "exercises",
    { exercise: exercise(`Fav ${randomUUID().slice(0, 8)}`), routineIds: [], idempotencyKey: randomUUID() }, {}, bearer)).body.exercise.id;
  const write = (method: "PUT" | "DELETE", body: unknown, bearer: string | null = ownerToken) => send(favorites, method, "exercise-favorites", body, {}, bearer);
  const read = async (query = "?favorites=1", bearer: string | null = ownerToken) => send(exercises, "GET", `exercises${query}`, undefined, {}, bearer);

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    const admin: SupabaseClient = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `favorites-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (made.error) throw made.error;
      const signed = await client.auth.signInWithPassword({ email, password });
      if (signed.error) throw signed.error;
      return signed.data.session!.access_token;
    };
    ownerToken = await signIn();
    strangerToken = await signIn();
    // Las rutas reales usan la configuración pública del proyecto: acá, el Supabase local de loopback.
    process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
  }, 60_000);

  it("401 sin bearer en la lectura y en PUT/DELETE", async () => {
    const body = { kind: "personal", id: randomUUID() };
    expect((await read("?favorites=1", null)).status).toBe(401);
    expect((await write("PUT", body, null)).status).toBe(401);
    expect((await write("DELETE", body, null)).status).toBe(401);
  });

  it("sin ?favorites=1 la respuesta es la de hoy, con favoritos guardados; con él, el catálogo no cambia", async () => {
    await write("PUT", { kind: "personal", id: await create() });
    const plain = await read("");
    expect(Object.keys(plain.body)).toEqual(["catalog"]);
    expect((await read("?favorites=0")).body).toEqual(plain.body);
    expect(Object.keys((await read("?catalogLinks=1")).body)).toEqual(["catalog", "catalogLinks"]);
    const opted = await read("?catalogLinks=1&favorites=1");
    expect(Object.keys(opted.body)).toEqual(["catalog", "catalogLinks", "favorites"]);
    expect(opted.body.catalog).toEqual(plain.body.catalog);
  });

  it("marca y saca en cada espacio, idempotente, sin tocar el ejercicio ni su versión", async () => {
    const id = await create(), personal = { kind: "personal", id }, catalog = { kind: "catalog", id: "ol:press-banca-barra" };
    const find = async () => (await read()).body.catalog.data.exercises.find((e: { id: string }) => e.id === id);
    const before = await find();
    for (const target of [personal, catalog]) {
      for (let i = 0; i < 2; i++) expect(await write("PUT", target)).toEqual({ status: 200, body: { ...target, favorite: true } });
    }
    const marked = (await read()).body.favorites;
    expect(marked.status).toBe("ok");
    expect(marked.data.personal.filter((x: string) => x === id)).toHaveLength(1);
    expect(marked.data.catalog).toEqual([catalog.id]);
    expect(await find()).toEqual(before);
    for (let i = 0; i < 2; i++) expect(await write("DELETE", personal)).toEqual({ status: 200, body: { ...personal, favorite: false } });
    const after = (await read()).body.favorites.data;
    expect(after.personal).not.toContain(id);
    expect(after.catalog).toEqual([catalog.id]); // el otro espacio no se toca
  });

  it("archivar conserva el favorito", async () => {
    const id = await create();
    await write("PUT", { kind: "personal", id });
    expect((await send(item, "PATCH", `exercises/${id}`, { operation: "set_status", isActive: false }, { id })).status).toBe(200);
    expect((await read()).body.favorites.data.personal).toContain(id);
  });

  it("aislamiento: un ajeno recibe 404 y ve vacío, que no es «no disponible»", async () => {
    const id = await create();
    await write("PUT", { kind: "personal", id });
    expect(await write("PUT", { kind: "personal", id }, strangerToken)).toMatchObject({ status: 404, body: { error: "NOT_FOUND" } });
    expect((await write("DELETE", { kind: "personal", id }, strangerToken)).status).toBe(404);
    expect((await write("PUT", { kind: "personal", id: randomUUID() })).status).toBe(404);
    expect((await read("?favorites=1", strangerToken)).body.favorites).toEqual({ status: "ok", data: { personal: [], catalog: [] } });
    expect((await read()).body.favorites.data.personal).toContain(id);
  });

  it("400 con un cuerpo inválido, también si trae userId", async () => {
    for (const body of [{}, { kind: "personal", id: "ol:x" }, { kind: "catalog", id: randomUUID() }, { kind: "otro", id: "ol:x" },
      { kind: "catalog", id: "ol:x", userId: randomUUID() }]) {
      expect((await write("PUT", body)).body.error).toBe("VALIDATION_ERROR");
      expect((await write("DELETE", body)).status).toBe(400);
    }
  });
});
