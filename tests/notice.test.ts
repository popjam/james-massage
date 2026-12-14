import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

async function setupDb() {
  const db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated,service_role;`,
  );
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort())
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  await db.query("insert into auth.users(id) values ($1), ($2)", [ADMIN, OTHER]);
  await db.query("insert into public.admins(user_id) values ($1)", [ADMIN]);
  return db;
}

async function as(db: PGlite, role: string, uid = "") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await db.exec(`set role ${role}`);
}

/** Inserts a slot starting `hours` from now, as the table owner. */
async function slotIn(db: PGlite, hours: number, noticeDays: number, series: string | null = null) {
  await db.exec("reset role");
  const { rows } = await db.query<{ id: string }>(
    "insert into public.slots(starts_at, ends_at, notice_days, series_id) values (date_trunc('minute', now()) + $1 * interval '1 hour', date_trunc('minute', now()) + ($1 + 1) * interval '1 hour', $2, $3) returning id",
    [hours, noticeDays, series],
  );
  return rows[0].id;
}

async function availableIds(db: PGlite) {
  await as(db, "anon");
  const { rows } = await db.query<{ id: string }>("select id from public.available_slots()");
  return rows.map((r) => r.id);
}

let request = 0;
function bookSql(db: PGlite, slotId: string) {
  request += 1;
  const id = `33333333-3333-4333-8333-${String(request).padStart(12, "0")}`;
  return db.query(
    "select public.create_booking($1, 'relaxation', 'Sample Client', 'sample@example.com', $2, '', '', true, $3)",
    [slotId, `0400 000 ${String(100 + request)}`, id],
  );
}

test("minimum notice hides slots and blocks late bookings", async () => {
  const db = await setupDb();
  try {
    const open = await slotIn(db, 24 * 8, 7); // closes in 1 day
    const closed = await slotIn(db, 24 * 6, 7); // closed 1 day ago
    const noLimit = await slotIn(db, 2, 0);
    const ids = await availableIds(db);
    assert.ok(ids.includes(open));
    assert.ok(!ids.includes(closed));
    assert.ok(ids.includes(noLimit));

    await as(db, "service_role");
    await assert.rejects(bookSql(db, closed), /Slot unavailable/);
    await bookSql(db, noLimit);

    // A retry of a booking made in time still succeeds after the cutoff passes.
    const retry = [open, "relaxation", "Retry Client", "retry@example.com", "0400 111 222", "", "", true, "44444444-4444-4444-8444-444444444444"];
    const sql = "select public.create_booking($1, $2, $3, $4, $5, $6, $7, $8, $9) as r";
    const first = await db.query<{ r: { reference: string } }>(sql, retry);
    await db.exec("reset role");
    await db.query("update public.slots set starts_at = starts_at - interval '36 hours', ends_at = ends_at - interval '36 hours' where id = $1", [open]);
    await as(db, "service_role");
    const again = await db.query<{ r: { reference: string } }>(sql, retry);
    assert.equal(again.rows[0].r.reference, first.rows[0].r.reference);
  } finally {
    await db.close();
  }
});

test("add_slots stores the notice and checks its range", async () => {
  const db = await setupDb();
  try {
    await as(db, "authenticated", ADMIN);
    await db.query("select public.add_slots('2030-10-01', '09:00', 3, 7)");
    await db.query("select public.add_slots('2030-11-01', '09:00')");
    const { rows } = await db.query<{ notice_days: number }>(
      "select notice_days from public.slots order by starts_at",
    );
    assert.deepEqual(rows.map((r) => r.notice_days), [7, 7, 7, 0]);
    await assert.rejects(db.query("select public.add_slots('2030-12-01', '09:00', 1, 15)"), /0 to 14/);
    await assert.rejects(db.query("select public.add_slots('2030-12-01', '09:00', 1, -1)"), /0 to 14/);
    await as(db, "authenticated", OTHER);
    await assert.rejects(db.query("select public.add_slots('2030-12-01', '09:00', 1, 3)"), /Not authorised/);
    await as(db, "anon");
    await assert.rejects(db.query("select public.add_slots('2030-12-01', '09:00', 1, 3)"), /permission denied/);
  } finally {
    await db.close();
  }
});

test("set_slot_notice changes one slot or the rest of a series", async () => {
  const db = await setupDb();
  try {
    await as(db, "authenticated", ADMIN);
    await db.query("select public.add_slots('2030-10-01', '09:00', 4, 0)");
    const { rows: slots } = await db.query<{ id: string }>("select id from public.slots order by starts_at");
    await db.query("select public.remove_slots($1)", [slots[3].id]);
    await db.query("select public.set_slot_notice($1, 3)", [slots[0].id]);
    await db.query("select public.set_slot_notice($1, 7, true)", [slots[1].id]);
    const { rows } = await db.query<{ notice_days: number }>(
      "select notice_days from public.slots order by starts_at",
    );
    // Earlier slots and removed slots keep their value.
    assert.deepEqual(rows.map((r) => r.notice_days), [3, 7, 7, 0]);
    await assert.rejects(db.query("select public.set_slot_notice($1, 15)", [slots[0].id]), /0 to 14/);
    await as(db, "authenticated", OTHER);
    await assert.rejects(db.query("select public.set_slot_notice($1, 1)", [slots[0].id]), /Not authorised/);
    await as(db, "anon");
    await assert.rejects(db.query("select public.set_slot_notice($1, 1)", [slots[0].id]), /permission denied/);
  } finally {
    await db.close();
  }
});

test("reopening a cancelled slot can ignore its notice", async () => {
  const db = await setupDb();
  try {
    const keep = await slotIn(db, 24 * 9, 7);
    const clear = await slotIn(db, 24 * 10, 7);
    await as(db, "service_role");
    await bookSql(db, keep);
    await bookSql(db, clear);
    // Both slots are now inside their notice period.
    await db.exec("reset role");
    await db.query("update public.slots set starts_at = starts_at - interval '5 days', ends_at = ends_at - interval '5 days'");
    const { rows: appts } = await db.query<{ id: string; slot_id: string }>("select id, slot_id from public.appointments");
    const apptFor = (slot: string) => appts.find((a) => a.slot_id === slot)!.id;

    await as(db, "authenticated", ADMIN);
    await db.query("select public.cancel_appointment($1, true)", [apptFor(keep)]);
    await db.query("select public.cancel_appointment($1, true, true)", [apptFor(clear)]);
    const ids = await availableIds(db);
    assert.ok(!ids.includes(keep));
    assert.ok(ids.includes(clear));

    await db.exec("reset role");
    const { rows } = await db.query<{ id: string; notice_days: number; active: boolean }>(
      "select id, notice_days, active from public.slots",
    );
    assert.deepEqual(rows.find((r) => r.id === keep), { id: keep, notice_days: 7, active: true });
    assert.deepEqual(rows.find((r) => r.id === clear), { id: clear, notice_days: 0, active: true });
  } finally {
    await db.close();
  }
});

test("cancelling without reopening keeps the notice", async () => {
  const db = await setupDb();
  try {
    const slot = await slotIn(db, 24 * 9, 7);
    await as(db, "service_role");
    await bookSql(db, slot);
    await db.exec("reset role");
    const { rows: appts } = await db.query<{ id: string }>("select id from public.appointments");
    await as(db, "authenticated", ADMIN);
    await db.query("select public.cancel_appointment($1, false, true)", [appts[0].id]);
    await db.exec("reset role");
    const { rows } = await db.query<{ notice_days: number; active: boolean }>("select notice_days, active from public.slots");
    assert.deepEqual(rows[0], { notice_days: 7, active: false });
  } finally {
    await db.close();
  }
});
