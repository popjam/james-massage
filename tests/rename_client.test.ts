import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { RENAME_UPDATE, renameFailure } from "../tools/assistant-lib.ts";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

async function setupDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
  `);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort())
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  await db.query("insert into auth.users(id) values ($1), ($2)", [ADMIN, OTHER]);
  await db.query("insert into public.admins(user_id) values ($1)", [ADMIN]);
  const { rows } = await db.query<{ id: string }>(
    "insert into public.clients(name, email, phone, private_notes) values ('Sam Sample', 'sam@example.com', '0400000001', 'Keep me') returning id",
  );
  return { db, id: rows[0].id };
}

async function as(db: PGlite, role: string, uid = "") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await db.exec(`set role ${role}`);
}

test("rename_client is admin-only and changes nothing but the name", async () => {
  const { db, id } = await setupDb();
  const rename = "select public.rename_client($1, $2) as name";
  try {
    await as(db, "anon");
    await assert.rejects(db.query(rename, [id, "Not Me"]), /permission denied/);
    await as(db, "authenticated", OTHER);
    await assert.rejects(db.query(rename, [id, "Not Me"]), /Not authorised/);
    await as(db, "authenticated", ADMIN);
    const done = await db.query<{ name: string }>(rename, [id, "  Sam   Example "]);
    assert.equal(done.rows[0].name, "Sam Example");
    await db.exec("reset role");
    const { rows } = await db.query("select name, email, phone, private_notes from public.clients");
    assert.deepEqual(rows, [
      { name: "Sam Example", email: "sam@example.com", phone: "0400000001", private_notes: "Keep me" },
    ]);
  } finally {
    await db.close();
  }
});

test("rename_client refuses bad names and unknown clients", async () => {
  const { db, id } = await setupDb();
  const rename = "select public.rename_client($1, $2)";
  try {
    await as(db, "authenticated", ADMIN);
    for (const bad of ["", "  ", "A", "x".repeat(101), null])
      await assert.rejects(db.query(rename, [id, bad]), /2 to 100 characters/);
    await assert.rejects(db.query(rename, [OTHER, "Sam Example"]), /Client not found/);
    await db.exec("reset role");
    const { rows } = await db.query<{ name: string }>("select name from public.clients");
    assert.equal(rows[0].name, "Sam Sample");
  } finally {
    await db.close();
  }
});

test("a booking system without rename_client says it needs an update", () => {
  assert.equal(renameFailure({ code: "PGRST202", message: "" }), RENAME_UPDATE);
  assert.equal(renameFailure({ code: "42883", message: "" }), RENAME_UPDATE);
  assert.equal(renameFailure({ code: "22023", message: "A name needs 2 to 100 characters." }), "A name needs 2 to 100 characters.");
  assert.equal(renameFailure({ code: "P0002", message: "Client not found." }), "Client not found.");
  assert.equal(renameFailure({ code: "42501", message: "Not authorised" }), "Couldn’t rename this client. Please retry.");
});
