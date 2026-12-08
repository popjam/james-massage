import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = [
  "202609150001_bookings.sql",
  "202609180001_discounts.sql",
  "202609180002_client_phone.sql",
  "202609210001_remedial_history.sql",
  "202609210002_all_essentials.sql",
  "202612050001_confirmation_email.sql",
  "202612060001_vouchers_delete_client_gcal.sql",
  "202612060002_remove_family_voucher.sql",
  "202612080001_remove_history_form.sql",
];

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
  for (const file of MIGRATIONS) {
    await db.exec(
      await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"),
    );
  }
  const adminId = "11111111-1111-4111-8111-111111111111";
  const otherId = "22222222-2222-4222-8222-222222222222";
  await db.query("insert into auth.users(id) values ($1), ($2)", [adminId, otherId]);
  await db.query("insert into public.admins(user_id) values ($1)", [adminId]);
  return { db, adminId, otherId };
}

async function asUser(db: PGlite, uid: string) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await db.exec("set role authenticated");
}

test("vouchers enforce RLS, expiry, treatment filter, total uses, and per-person phone limits", async () => {
  const { db, adminId, otherId } = await setupDb();
  try {
    // Anon cannot read discount_codes directly
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from public.discount_codes"), /permission denied/);

    // Non-admin authenticated user sees 0 rows and cannot create/delete vouchers
    await asUser(db, otherId);
    const nonAdminRead = await db.query("select * from public.discount_codes");
    assert.equal(nonAdminRead.rows.length, 0);
    await assert.rejects(
      db.query("select public.save_voucher('HACK', 50, true, null, null, null, null, '', true)"),
      /Not authorised/,
    );
    await assert.rejects(db.query("select public.delete_voucher('REM25')"), /Not authorised/);

    // Admin can read vouchers and default FAMILY code is removed
    await asUser(db, adminId);
    const adminRead = await db.query<{ code: string }>("select code from public.discount_codes");
    assert.equal(adminRead.rows.length, 0);

    // Create an expired voucher
    await db.query(
      "select public.save_voucher('OLD10', 10, true, '2020-01-01T00:00:00Z', null, null, null, 'expired', true)",
    );
    // Reject creating duplicate code
    await assert.rejects(
      db.query("select public.save_voucher('OLD10', 20, true, null, null, null, null, '', true)"),
      /already exists/,
    );
    // Create a remedial-only voucher with max 2 total uses and max 1 per client, then edit its note
    await db.query(
      "select public.save_voucher('REM25', 25, true, '2035-01-01T00:00:00Z', 2, 1, 'remedial', 'Initial', true)",
    );
    await db.query(
      "select public.save_voucher('REM25', 25, true, '2035-01-01T00:00:00Z', 2, 1, 'remedial', 'Remedial promo', false)",
    );

    // Prepare 4 future slots
    await db.exec("reset role");
    const { rows: slots } = await db.query<{ id: string }>(
      `insert into public.slots(starts_at, ends_at) values
        ('2030-10-01T00:00Z', '2030-10-01T01:00Z'),
        ('2030-10-02T00:00Z', '2030-10-02T01:00Z'),
        ('2030-10-03T00:00Z', '2030-10-03T01:00Z'),
        ('2030-10-04T00:00Z', '2030-10-04T01:00Z')
      returning id`,
    );

    // Anon quote checks
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select public.quote_booking('relaxation', 'OLD10')"),
      /expired/,
    );
    await assert.rejects(
      db.query("select public.quote_booking('relaxation', 'REM25')"),
      /remedial/i,
    );
    const qOk = await db.query<{ q: { price: number; discount_percent: number } }>(
      "select public.quote_booking('remedial', ' rem25 ') as q",
    );
    assert.equal(qOk.rows[0].q.price, 90);
    assert.equal(qOk.rows[0].q.discount_percent, 25);

    // First client books with REM25 using domestic format 0412 345 678
    await db.exec("reset role");
    await db.exec("set role service_role");
    const bookSql = "select public.create_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as r";
    const b1 = await db.query<{ r: { reference: string; price: number } }>(bookSql, [
      slots[0].id,
      "remedial",
      "Client One",
      "one@example.com",
      "0412 345 678",
      "",
      "Upper back",
      true,
      "10000000-0000-4000-8000-000000000001",
      "REM25",
    ]);
    assert.equal(b1.rows[0].r.price, 90);

    // Same client using +61 format is blocked by per-person limit (quote & booking)
    await db.exec("reset role");
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select public.quote_booking('remedial', 'REM25', '+61 412 345 678')"),
      /already used/i,
    );
    await db.exec("reset role");
    await db.exec("set role service_role");
    await assert.rejects(
      db.query(bookSql, [
        slots[1].id,
        "remedial",
        "Client One",
        "one@example.com",
        "+61 412 345 678",
        "",
        "Neck",
        true,
        "10000000-0000-4000-8000-000000000002",
        "REM25",
      ]),
      /already used/i,
    );

    // Second client uses the 2nd (and final) total use
    await db.query(bookSql, [
      slots[1].id,
      "remedial",
      "Client Two",
      "two@example.com",
      "0422 222 222",
      "",
      "Shoulders",
      true,
      "10000000-0000-4000-8000-000000000003",
      "REM25",
    ]);

    // Third client is rejected because max_uses = 2 is reached
    await assert.rejects(
      db.query(bookSql, [
        slots[2].id,
        "remedial",
        "Client Three",
        "three@example.com",
        "0433 333 333",
        "",
        "Lower back",
        true,
        "10000000-0000-4000-8000-000000000004",
        "REM25",
      ]),
      /usage limit/i,
    );

    // Cancelling the first booking frees one total use
    await asUser(db, adminId);
    const { rows: foundAppt } = await db.query<{ id: string }>(
      "select id from public.appointments where reference = $1",
      [b1.rows[0].r.reference],
    );
    await db.query("select public.cancel_appointment($1, false)", [foundAppt[0].id]);

    await db.exec("reset role");
    await db.exec("set role service_role");
    const b3 = await db.query<{ r: { price: number } }>(bookSql, [
      slots[2].id,
      "remedial",
      "Client Three",
      "three@example.com",
      "0433 333 333",
      "",
      "Lower back",
      true,
      "10000000-0000-4000-8000-000000000005",
      "REM25",
    ]);
    assert.equal(b3.rows[0].r.price, 90);

    // Admin can delete a voucher without touching existing appointments
    await asUser(db, adminId);
    await db.query("select public.delete_voucher('REM25')");
    const remaining = await db.query<{ code: string }>(
      "select code from public.discount_codes where code = 'REM25'",
    );
    assert.equal(remaining.rows.length, 0);
  } finally {
    await db.close();
  }
});

test("delete_client is admin-only, removes client and appointments, and optionally reopens future slots", async () => {
  const { db, adminId, otherId } = await setupDb();
  try {
    const { rows: slots } = await db.query<{ id: string }>(
      `insert into public.slots(starts_at, ends_at) values
        ('2030-11-01T00:00Z', '2030-11-01T01:00Z'),
        ('2030-11-02T00:00Z', '2030-11-02T01:00Z')
      returning id`,
    );

    await db.exec("set role service_role");
    const bookSql = "select public.create_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as r";
    await db.query(bookSql, [
      slots[0].id,
      "relaxation",
      "Delete Reopen",
      "reopen@example.com",
      "0444 444 444",
      "",
      "",
      true,
      "20000000-0000-4000-8000-000000000001",
      null,
    ]);
    await db.query(bookSql, [
      slots[1].id,
      "relaxation",
      "Delete Close",
      "close@example.com",
      "0455 555 555",
      "",
      "",
      true,
      "20000000-0000-4000-8000-000000000002",
      null,
    ]);

    await db.exec("reset role");
    const { rows: clients } = await db.query<{ id: string; name: string }>(
      "select id, name from public.clients order by name",
    );
    const closeClient = clients.find((c) => c.name === "Delete Close")!;
    const reopenClient = clients.find((c) => c.name === "Delete Reopen")!;

    // Non-admin cannot delete a client
    await asUser(db, otherId);
    await assert.rejects(
      db.query("select public.delete_client($1, true)", [reopenClient.id]),
      /Not authorised/,
    );

    // Admin deletes reopenClient with p_reopen = true
    await asUser(db, adminId);
    await db.query("select public.delete_client($1, true)", [reopenClient.id]);

    // Admin deletes closeClient with p_reopen = false
    await db.query("select public.delete_client($1, false)", [closeClient.id]);

    await db.exec("reset role");
    const leftClients = await db.query("select id from public.clients");
    assert.equal(leftClients.rows.length, 0);
    const leftAppts = await db.query("select id from public.appointments");
    assert.equal(leftAppts.rows.length, 0);

    // Slot 0 should be active & open; Slot 1 should be inactive
    const slotStates = await db.query<{ id: string; active: boolean }>(
      "select id, active from public.slots order by starts_at",
    );
    assert.equal(slotStates.rows[0].active, true);
    assert.equal(slotStates.rows[1].active, false);
  } finally {
    await db.close();
  }
});

test("history form columns and functions are gone", async () => {
  const { db } = await setupDb();
  try {
    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and column_name in ('history_profile', 'profile_revision', 'remedial_form', 'form_revision', 'form_updated_at')",
    );
    assert.equal(cols.rows.length, 0);
    const fns = await db.query<{ proname: string }>(
      "select proname from pg_proc where proname in ('save_remedial_history', 'bump_client_profile_revision')",
    );
    assert.equal(fns.rows.length, 0);
  } finally {
    await db.close();
  }
});

test("history form clean-up stops when a saved form holds data", async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated,service_role;");
    for (const file of MIGRATIONS.slice(0, -1)) {
      await db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
    }
    await db.query("insert into public.clients(name, email, phone, history_profile) values ('Test', 't@example.com', '0400000000', '{\"dob\":\"x\"}')");
    const last = await readFile(new URL("../supabase/migrations/" + MIGRATIONS.at(-1), import.meta.url), "utf8");
    await assert.rejects(db.exec(last), /Saved history forms exist/);
    const cols = await db.query("select 1 from information_schema.columns where table_name = 'clients' and column_name = 'history_profile'");
    assert.equal(cols.rows.length, 1);
  } finally {
    await db.close();
  }
});
