// F4.1 PR 3 · Rutas HTTP reales de Mobile API v1 contra Supabase local descartable (Auth + PostgREST + Postgres).
// Se omite sin las dos variables. Solo usuarios y datos sintéticos; nunca apunta a un proyecto remoto.
// OWNLEVEL_CATALOG_LINKS_LOCAL_STATUS=<status.json> OWNLEVEL_CATALOG_LINKS_LOCAL_DB=supabase_db_ownlevel-receipt-<8 hex> \
//   npx vitest run src/lib/mobile-api/exercise-catalog-links-routes.local.test.ts --no-file-parallelism
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const statusFile = process.env.OWNLEVEL_CATALOG_LINKS_LOCAL_STATUS, container = process.env.OWNLEVEL_CATALOG_LINKS_LOCAL_DB;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cuerpos JSON sintéticos inspeccionados por las aserciones.
type Reply = { status: number; body: Record<string, any> };
type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;

describe.runIf(!!statusFile && !!container)("F4.1 vínculo al catálogo: rutas HTTP reales contra Supabase local", () => {
  let ownerToken: string, strangerToken: string;
  const exercises = import("@/app/api/mobile/v1/training/exercises/route");
  const item = import("@/app/api/mobile/v1/training/exercises/[id]/route");
  const catalogLink = import("@/app/api/mobile/v1/training/exercises/[id]/catalog-link/route");

  const send = async (module: Promise<Record<string, unknown>>, method: string, path: string,
    body?: unknown, params: Record<string, string> = {}, bearer: string | null = ownerToken): Promise<Reply> => {
    const handler = (await module)[method] as Handler;
    const { NextRequest } = await import("next/server");
    const response = await handler(new NextRequest(`http://127.0.0.1/api/mobile/v1/training/exercises${path}`, { method,
      headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve(params) });
    return { status: response.status, body: await response.json() };
  };
  const exercise = (name: string) => ({ name, muscleGroup: "pecho", muscleGroupLabel: null, implement: "Barra", weightMode: null,
    suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
    suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null });
  const create = async (name: string, extra: Record<string, unknown> = {}, bearer = ownerToken) =>
    send(exercises, "POST", "", { exercise: exercise(name), routineIds: [], idempotencyKey: randomUUID(), ...extra }, {}, bearer);
  const put = (id: string, body: unknown, bearer = ownerToken) => send(catalogLink, "PUT", `/${id}/catalog-link`, body, { id }, bearer);
  const del = (id: string, body: unknown, bearer = ownerToken) => send(catalogLink, "DELETE", `/${id}/catalog-link`, body, { id }, bearer);

  beforeAll(async () => {
    if (!/^supabase_db_ownlevel-receipt-[a-f0-9]{8}$/.test(container!)) throw Error("Refuse a non-disposable container");
    const status = JSON.parse(readFileSync(statusFile!, "utf8"));
    if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("Loopback API required");
    const admin: SupabaseClient = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const signIn = async () => {
      const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
      const email = `catalog-links-${randomUUID()}@example.invalid`, password = randomBytes(24).toString("hex");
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
    const id = randomUUID();
    expect((await send(exercises, "GET", "?catalogLinks=1", undefined, {}, null)).status).toBe(401);
    expect((await send(catalogLink, "PUT", `/${id}/catalog-link`, { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null }, { id }, null)).status).toBe(401);
    expect((await send(catalogLink, "DELETE", `/${id}/catalog-link`, { expectedLinkVersion: 1 }, { id }, null)).status).toBe(401);
  });

  it("clientes viejos: sin opt-in la respuesta queda igual que hoy (solo catalog), con o sin vínculos", async () => {
    const made = await create(`Viejo ${randomUUID().slice(0, 8)}`);
    expect(made.status).toBe(201);
    expect(made.body).not.toHaveProperty("catalogLink");
    await put(made.body.exercise.id, { catalogRef: "ol:press-viejo", catalogVersion: 1, expectedLinkVersion: null });
    const plain = await send(exercises, "GET", "");
    const other = await send(exercises, "GET", "?catalogLinks=0");
    expect(plain.status).toBe(200);
    expect(Object.keys(plain.body)).toEqual(["catalog"]);
    expect(other.body).toEqual(plain.body);
    const opted = await send(exercises, "GET", "?catalogLinks=1");
    expect(opted.body.catalog).toEqual(plain.body.catalog);
  });

  it("PUT/DELETE: vincula, reintento idempotente, conflicto con el estado actual, desvincula y la lectura lo refleja", async () => {
    const id = (await create(`Press ${randomUUID().slice(0, 8)}`)).body.exercise.id as string;
    const before = (await send(exercises, "GET", "")).body.catalog.data.exercises.find((e: { id: string }) => e.id === id);

    const first = await put(id, { catalogRef: "ol:press-banca-barra", catalogVersion: 3, expectedLinkVersion: null });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ link: { exerciseId: id, catalogRef: "ol:press-banca-barra", catalogVersion: 3, linkVersion: 1 }, linkVersion: 1 });
    expect(first.body.link.linkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    // Respuesta perdida y reintento con la versión vieja: mismo estado, sin conflicto falso.
    expect(await put(id, { catalogRef: "ol:press-banca-barra", catalogVersion: 3, expectedLinkVersion: null })).toEqual(first);

    const stale = await put(id, { catalogRef: "ol:press-banca-mancuernas", catalogVersion: 3, expectedLinkVersion: null });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ error: "CATALOG_LINK_CHANGED", current: first.body });

    const read = await send(exercises, "GET", "?catalogLinks=1");
    expect(read.body.catalogLinks).toMatchObject({ status: "ok" });
    expect(read.body.catalogLinks.data.links).toContainEqual(first.body.link);

    const cleared = await del(id, { expectedLinkVersion: 1 });
    expect(cleared).toEqual({ status: 200, body: { link: null, linkVersion: 2 } });
    expect(await del(id, { expectedLinkVersion: 1 })).toEqual(cleared);
    const after = await send(exercises, "GET", "?catalogLinks=1");
    expect(after.body.catalogLinks.data.links.map((l: { exerciseId: string }) => l.exerciseId)).not.toContain(id);
    // El ejercicio propio no cambió: mismo ID, misma versión (CAS de identidad intacto).
    expect(after.body.catalog.data.exercises.find((e: { id: string }) => e.id === id)).toEqual(before);
  });

  it("aislamiento: un ajeno recibe 404 y no ve vínculos de otro", async () => {
    const id = (await create(`Remo ${randomUUID().slice(0, 8)}`)).body.exercise.id as string;
    await put(id, { catalogRef: "ol:remo-barra", catalogVersion: 1, expectedLinkVersion: null });
    expect((await put(id, { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: 1 }, strangerToken))).toMatchObject({ status: 404, body: { error: "NOT_FOUND" } });
    expect((await del(id, { expectedLinkVersion: 1 }, strangerToken)).status).toBe(404);
    expect((await put(randomUUID(), { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null })).status).toBe(404);
    const theirs = await send(exercises, "GET", "?catalogLinks=1", undefined, {}, strangerToken);
    expect(theirs.body.catalogLinks).toEqual({ status: "ok", data: { links: [] } });
  });

  it("validación 400 y archivado 409", async () => {
    const id = (await create(`Curl ${randomUUID().slice(0, 8)}`)).body.exercise.id as string;
    expect((await put(id, { catalogRef: "Curl", catalogVersion: 1, expectedLinkVersion: null })).body.error).toBe("VALIDATION_ERROR");
    expect((await put(id, { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null, userId: randomUUID() })).status).toBe(400);
    expect((await put("no-es-uuid", { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null })).status).toBe(400);
    expect((await send(item, "PATCH", `/${id}`, { operation: "set_status", isActive: false }, { id })).status).toBe(200);
    expect((await put(id, { catalogRef: "ol:curl-mancuernas", catalogVersion: 1, expectedLinkVersion: null })).body.error).toBe("EXERCISE_ARCHIVED");
  });

  it("POST con catalogLink: 201 atómico, reintento con la misma clave y nombre ocupado 409 con el existente", async () => {
    const name = `Sentadilla ${randomUUID().slice(0, 8)}`, key = randomUUID();
    const body = { exercise: exercise(name), routineIds: [], idempotencyKey: key, catalogLink: { catalogRef: "ol:sentadilla-barra", catalogVersion: 2 } };
    const created = await send(exercises, "POST", "", body);
    expect(created.status).toBe(201);
    expect(created.body.catalogLink).toMatchObject({ exerciseId: created.body.exercise.id, catalogRef: "ol:sentadilla-barra", catalogVersion: 2, linkVersion: 1 });
    expect(await send(exercises, "POST", "", body)).toEqual(created);
    const ids = (await send(exercises, "GET", "")).body.catalog.data.exercises.filter((e: { name: string }) => e.name.toLowerCase() === name.toLowerCase());
    expect(ids).toHaveLength(1);

    const taken = await send(exercises, "POST", "", { ...body, idempotencyKey: randomUUID() });
    expect(taken).toEqual({ status: 409, body: { error: "EXERCISE_NAME_TAKEN", message: "Ya tenés un ejercicio con ese nombre.", existingExerciseId: created.body.exercise.id } });
    // Sin catalogLink, el nombre ocupado sigue respondiendo como hoy.
    expect((await create(name)).body).toEqual({ error: "VALIDATION_ERROR", message: "Ya existe un ejercicio con ese nombre." });
    expect((await send(exercises, "POST", "", { ...body, idempotencyKey: randomUUID(), catalogLink: { catalogRef: "malo", catalogVersion: 2 } })).status).toBe(400);
  });
});
