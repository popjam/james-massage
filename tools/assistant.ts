import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  addDays,
  dayKey,
  melbourneEndOfDay,
  melbourneInstant,
  normalizePhone,
  treatments,
  type Treatment,
  type Voucher,
} from "../src/domain.ts";
import {
  apptLine,
  apptView,
  appendNote,
  clientLine,
  dateRange,
  findByReference,
  findClient,
  renameFailure,
  HELP,
  parseArgs,
  parseDate,
  parseTime,
  parseTreatment,
  parseWhole,
  slotLine,
  slotView,
  voucherChanges,
  voucherLine,
  voucherView,
  when,
  type ApptRow,
  type Args,
  type SlotRow,
} from "./assistant-lib.ts";

type Config = { url: string; publishableKey: string; origin: string; email: string; password: string };
type ClientRow = { id: string; name: string; phone: string };
type Appt = {
  id: string;
  reference: string;
  slot_id: string;
  client_id: string;
  treatment: Treatment;
  price: number;
  discount_code: string | null;
  discount_percent: number | null;
  status: string;
  slots: { starts_at: string; ends_at: string };
  clients: { name: string };
};

const CONFIG_PATH = process.env.MASSAGE_ASSISTANT_CONFIG || join(homedir(), ".config/james-massage/assistant.json");
const APPT_COLUMNS =
  "id, reference, slot_id, client_id, treatment, price, discount_code, discount_percent, status, slots(starts_at, ends_at), clients(name)";

class Fail extends Error {}

let json = false;
function out(text: string, data: unknown) {
  console.log(json ? JSON.stringify(data, null, 2) : text);
}

function loadConfig(): Config {
  let raw: string;
  try {
    raw = readFileSync(CONFIG_PATH, "utf8");
  } catch {
    throw new Fail(`No config at ${CONFIG_PATH}. See the Assistant section of AGENTS.md.`);
  }
  const c = JSON.parse(raw) as Config;
  if (!c.url || !c.publishableKey || !c.origin || !c.email || !c.password)
    throw new Fail(`The config at ${CONFIG_PATH} is incomplete.`);
  return c;
}

async function connect(cfg: Config) {
  const db = createClient(cfg.url, cfg.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await db.auth.signInWithPassword({ email: cfg.email, password: cfg.password });
  if (error) throw new Fail("Couldn’t sign in to the booking database.");
  return db;
}

async function all<T>(db: SupabaseClient, table: string, select: string, order: string, filter?: (q: any) => any): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    let q = db.from(table).select(select).order(order).order(table === "discount_codes" ? "code" : "id");
    if (filter) q = filter(q);
    const { data, error } = await q.range(offset, offset + 499);
    if (error) throw new Fail("Couldn’t load the booking data. Please retry.");
    rows.push(...((data || []) as T[]));
    if (!data || data.length < 500) break;
  }
  return rows;
}

const appts = (db: SupabaseClient, filter?: (q: any) => any) => all<Appt>(db, "appointments", APPT_COLUMNS, "created_at", filter);
const clientsOf = (db: SupabaseClient) => all<ClientRow>(db, "clients", "id, name, phone", "name");
const slotsOf = (db: SupabaseClient, filter?: (q: any) => any) =>
  all<SlotRow>(db, "slots", "id, starts_at, ends_at, active, series_id, notice_days", "starts_at", filter);

function row(a: Appt): ApptRow {
  return {
    reference: a.reference,
    status: a.status,
    treatment: a.treatment,
    price: a.price,
    discount_code: a.discount_code,
    discount_percent: a.discount_percent,
    starts_at: a.slots.starts_at,
    client: a.clients.name,
  };
}

function byStart(a: Appt, b: Appt) {
  return a.slots.starts_at.localeCompare(b.slots.starts_at);
}

async function openSlotAt(db: SupabaseClient, date: string, time: string) {
  const start = melbourneInstant(date, time);
  const slots = await slotsOf(db, (q) => q.eq("starts_at", start).eq("active", true));
  if (!slots.length) throw new Fail(`There is no open time at ${when(start)}.`);
  const slot = slots[0];
  const { data, error } = await db.from("appointments").select("id").eq("slot_id", slot.id).eq("status", "confirmed");
  if (error) throw new Fail("Couldn’t load the bookings. Please retry.");
  return { slot, booked: Boolean(data?.length) };
}

async function rpc(db: SupabaseClient, name: string, params: Record<string, unknown>, message: string) {
  const { data, error } = await db.rpc(name, params);
  if (error) {
    if (error.code === "22023" && error.message && !/^Invalid|^Request/.test(error.message)) throw new Fail(error.message);
    throw new Fail(message);
  }
  return data;
}

async function cleanupCalendar(db: SupabaseClient, target: { appointmentId: string } | { clientId: string }) {
  try {
    const { error } = await db.functions.invoke("calendar-cleanup", { body: target });
    return !error;
  } catch {
    return false;
  }
}

const CALENDAR_WARNING = "Couldn’t remove the Google Calendar event. Remove it manually.";

async function submitBooking(
  cfg: Config,
  body: {
    slot_id: string;
    treatment: Treatment;
    details: { name: string; email: string; phone: string; intake_notes: string; body_parts: string };
    discount_code: string | null;
  },
) {
  let response: Response;
  try {
    response = await fetch(`${cfg.url}/functions/v1/book`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.publishableKey, Origin: cfg.origin },
      body: JSON.stringify({
        slot_id: body.slot_id,
        treatment: body.treatment,
        details: { ...body.details, consent: true, website: "" },
        request_id: crypto.randomUUID(),
        discount_code: body.discount_code,
      }),
    });
  } catch {
    throw new Fail("Couldn’t reach the booking service. Please retry.");
  }
  const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Fail(typeof result.error === "string" ? result.error : "The booking failed. Please retry.");
  return result as { reference: string; treatment: Treatment; price: number; starts_at: string; discount_code?: string | null; discount_percent?: number };
}

async function withNoticeWaived<T>(db: SupabaseClient, slot: SlotRow, waive: boolean, run: () => Promise<T>) {
  const original = slot.notice_days || 0;
  if (!waive || !original) return run();
  await rpc(db, "set_slot_notice", { p_slot_id: slot.id, p_notice_days: 0, p_series: false }, "Couldn’t update minimum notice. Please retry.");
  try {
    return await run();
  } catch (e) {
    await db.rpc("set_slot_notice", { p_slot_id: slot.id, p_notice_days: original, p_series: false });
    throw e;
  }
}

function need(args: Args, count: number, usage: string) {
  if (args.positional.length < count) throw new Fail(`Usage: massage ${usage}`);
}

const actions: Record<string, (args: Args, cfg: Config, db: SupabaseClient) => Promise<void>> = {
  async appointments(args, _cfg, db) {
    let list: Appt[];
    let heading: string;
    if (typeof args.flags.client === "string") {
      const client = findClient(await clientsOf(db), args.flags.client);
      list = (await appts(db, (q) => q.eq("client_id", client.id))).sort(byStart);
      heading = `Appointments for ${client.name}`;
    } else {
      const { from, to } = dateRange(args.positional, 7);
      const start = melbourneInstant(from, "00:00");
      const end = melbourneEndOfDay(to);
      list = (await appts(db))
        .filter((a) => a.slots.starts_at >= start && a.slots.starts_at < end)
        .filter((a) => args.flags.cancelled || a.status === "confirmed")
        .sort(byStart);
      heading = from === to ? `Appointments on ${from}` : `Appointments ${from} to ${to}`;
    }
    const rows = list.map(row);
    out(rows.length ? `${heading}\n${rows.map(apptLine).join("\n")}` : `${heading}\nNo appointments.`, rows.map(apptView));
  },

  async times(args, _cfg, db) {
    const { from, to } = dateRange(args.positional, 28);
    const start = new Date(Math.max(Date.now(), new Date(melbourneInstant(from, "00:00")).getTime())).toISOString();
    const end = melbourneEndOfDay(to);
    const slots = await slotsOf(db, (q) => q.eq("active", true).gte("starts_at", start).lt("starts_at", end));
    const booked = new Set(
      (await all<{ slot_id: string }>(db, "appointments", "slot_id", "created_at", (q) => q.eq("status", "confirmed"))).map((a) => a.slot_id),
    );
    const open = slots.filter((s) => !booked.has(s.id));
    const heading = from === to ? `Open times on ${from}` : `Open times ${from} to ${to}`;
    out(open.length ? `${heading}\n${open.map((s) => slotLine(s)).join("\n")}` : `${heading}\nNo open times.`, open.map((s) => slotView(s)));
  },

  async open(args, _cfg, db) {
    need(args, 2, "open <date> <time> [<time> ...] [--weeks <n>] [--notice <days>]");
    const date = parseDate(args.positional[0]);
    const times = args.positional.slice(1).map(parseTime);
    const weeks = args.flags.weeks === undefined ? 1 : parseWhole(args.flags.weeks, "Weeks", 1, 52);
    const notice = args.flags.notice === undefined ? 0 : parseWhole(args.flags.notice, "Minimum notice", 0, 14);
    const results: { when: string; added: boolean; error?: string }[] = [];
    for (const time of times) {
      const start = melbourneInstant(date, time);
      const label = `${when(start)}${weeks > 1 ? ` weekly for ${weeks} weeks` : ""}`;
      if (new Date(start).getTime() <= Date.now()) {
        results.push({ when: label, added: false, error: "Choose a time in the future." });
        continue;
      }
      const { error } = await db.rpc("add_slots", { p_date: date, p_time: time, p_weeks: weeks, p_notice_days: notice });
      results.push(
        error
          ? {
              when: label,
              added: false,
              error: error.code === "23P01" ? "Overlaps an existing time. Nothing was added." : "Couldn’t add this time.",
            }
          : { when: label, added: true },
      );
    }
    out(results.map((r) => (r.added ? `Opened ${r.when}.` : `${r.when} not opened: ${r.error}`)).join("\n"), results);
    if (results.some((r) => !r.added)) process.exitCode = 1;
  },

  async close(args, _cfg, db) {
    need(args, 2, "close <date> <time> [--series]");
    const { slot, booked } = await openSlotAt(db, parseDate(args.positional[0]), parseTime(args.positional[1]));
    if (booked && !args.flags.series) throw new Fail(`${when(slot.starts_at)} has a booking. Cancel it first.`);
    if (args.flags.series && !slot.series_id) throw new Fail(`${when(slot.starts_at)} is not a weekly time.`);
    await rpc(db, "remove_slots", { p_slot_id: slot.id, p_series: Boolean(args.flags.series) }, "Couldn’t close that time. It may now have a booking.");
    const text = args.flags.series
      ? `Closed ${when(slot.starts_at)} and later weeks. Booked weeks stay.`
      : `Closed ${when(slot.starts_at)}.`;
    out(text, { closed: slot.starts_at, series: Boolean(args.flags.series) });
  },

  async notice(args, _cfg, db) {
    need(args, 3, "notice <date> <time> <days> [--series]");
    const days = parseWhole(args.positional[2], "Minimum notice", 0, 14);
    const { slot } = await openSlotAt(db, parseDate(args.positional[0]), parseTime(args.positional[1]));
    if (args.flags.series && !slot.series_id) throw new Fail(`${when(slot.starts_at)} is not a weekly time.`);
    await rpc(db, "set_slot_notice", { p_slot_id: slot.id, p_notice_days: days, p_series: Boolean(args.flags.series) }, "Couldn’t update minimum notice. Please retry.");
    out(`Minimum notice for ${when(slot.starts_at)}${args.flags.series ? " and later weeks" : ""}: ${days} ${days === 1 ? "day" : "days"}.`, {
      starts_at: slot.starts_at,
      notice_days: days,
      series: Boolean(args.flags.series),
    });
  },

  async book(args, cfg, db) {
    need(args, 2, "book <date> <time> <client> --type relaxation|remedial");
    const treatment = parseTreatment(args.flags.type);
    const focus = typeof args.flags.focus === "string" ? args.flags.focus.trim() : "";
    if (treatment === "remedial" && !focus) throw new Fail("Remedial bookings need --focus with the areas to work on.");
    let details: { name: string; email: string; phone: string };
    const clients = await clientsOf(db);
    if (args.positional[2]) {
      const c = findClient(clients, args.positional.slice(2).join(" "));
      const { data, error } = await db.from("clients").select("name, email, phone").eq("id", c.id).single();
      if (error || !data) throw new Fail("Couldn’t load the client. Please retry.");
      details = data;
    } else {
      const { name, email, phone } = args.flags;
      if (typeof name !== "string" || typeof email !== "string" || typeof phone !== "string")
        throw new Fail("Name an existing client, or give --name, --email and --phone for a new one.");
      if (clients.some((c) => normalizePhone(c.phone) === normalizePhone(phone)))
        throw new Fail("A client with that phone number already exists. Book them by name instead.");
      details = { name: name.trim(), email: email.trim(), phone: phone.trim() };
    }
    const { slot, booked } = await openSlotAt(db, parseDate(args.positional[0]), parseTime(args.positional[1]));
    if (booked) throw new Fail(`${when(slot.starts_at)} is already booked.`);
    const receipt = await withNoticeWaived(db, slot, Boolean(args.flags["ignore-notice"]), () =>
      submitBooking(cfg, {
        slot_id: slot.id,
        treatment,
        details: { ...details, intake_notes: "", body_parts: treatment === "remedial" ? focus : "" },
        discount_code: typeof args.flags.voucher === "string" ? args.flags.voucher.trim().toUpperCase() : null,
      }),
    );
    const voucher = receipt.discount_code ? ` with ${receipt.discount_code} (${receipt.discount_percent}% off)` : "";
    out(
      `Booked ${details.name}: ${treatments[receipt.treatment].name}, ${when(receipt.starts_at)}, $${receipt.price}${voucher}. Reference ${receipt.reference}.`,
      { reference: receipt.reference, client: details.name, massage: treatments[receipt.treatment].name, when: when(receipt.starts_at), starts_at: receipt.starts_at, price: receipt.price, voucher: receipt.discount_code || null },
    );
  },

  async cancel(args, _cfg, db) {
    need(args, 1, "cancel <ref> [--reopen] [--ignore-notice]");
    if (args.flags["ignore-notice"] && !args.flags.reopen) throw new Fail("--ignore-notice only works with --reopen.");
    const a = findByReference(await appts(db), args.positional[0]);
    if (a.status !== "confirmed") throw new Fail(`${a.reference} is already cancelled.`);
    if (new Date(a.slots.starts_at).getTime() <= Date.now()) throw new Fail(`${a.reference} is in the past.`);
    await rpc(db, "cancel_appointment", { p_id: a.id, p_reopen: Boolean(args.flags.reopen), p_ignore_notice: Boolean(args.flags.reopen && args.flags["ignore-notice"]) }, "Couldn’t cancel this appointment. Please retry.");
    const calendar = await cleanupCalendar(db, { appointmentId: a.id });
    const text = [
      `Cancelled ${a.clients.name}, ${when(a.slots.starts_at)} (${a.reference}). ${args.flags.reopen ? "The time is open again." : "The time stays closed."}`,
      calendar ? "" : CALENDAR_WARNING,
    ].filter(Boolean).join("\n");
    out(text, { reference: a.reference, cancelled: true, reopened: Boolean(args.flags.reopen), calendar_event_removed: calendar });
  },

  async reschedule(args, cfg, db) {
    need(args, 3, "reschedule <ref> <date> <time> [--keep-closed] [--ignore-notice]");
    const old = findByReference(await appts(db), args.positional[0]);
    if (old.status !== "confirmed") throw new Fail(`${old.reference} is cancelled.`);
    if (new Date(old.slots.starts_at).getTime() <= Date.now()) throw new Fail(`${old.reference} is in the past.`);
    const { slot, booked } = await openSlotAt(db, parseDate(args.positional[1]), parseTime(args.positional[2]));
    if (booked) throw new Fail(`${when(slot.starts_at)} is already booked.`);
    if (slot.id === old.slot_id) throw new Fail(`${old.reference} is already at that time.`);
    const { data: detail, error } = await db
      .from("appointments")
      .select("intake_notes, body_parts, session_notes, clients(name, email, phone)")
      .eq("id", old.id)
      .single();
    if (error || !detail) throw new Fail("Couldn’t load the appointment. Please retry.");
    const client = detail.clients as unknown as { name: string; email: string; phone: string };
    let receipt;
    try {
      receipt = await withNoticeWaived(db, slot, Boolean(args.flags["ignore-notice"]), () =>
        submitBooking(cfg, {
          slot_id: slot.id,
          treatment: old.treatment,
          details: { name: client.name, email: client.email, phone: client.phone, intake_notes: detail.intake_notes || "", body_parts: detail.body_parts || "" },
          discount_code: old.discount_code,
        }),
      );
    } catch (e) {
      throw new Fail(`${(e as Error).message} Nothing changed.`);
    }
    const warnings: string[] = [];
    if (detail.session_notes) {
      const { error: noteError } = await db.from("appointments").update({ session_notes: detail.session_notes }).eq("reference", receipt.reference);
      if (noteError) warnings.push("The session notes didn’t copy to the new appointment.");
    }
    const reopen = !args.flags["keep-closed"];
    const { error: cancelError } = await db.rpc("cancel_appointment", { p_id: old.id, p_reopen: reopen, p_ignore_notice: false });
    if (cancelError) warnings.push(`The old appointment ${old.reference} couldn’t be cancelled. Cancel it separately.`);
    else if (!(await cleanupCalendar(db, { appointmentId: old.id }))) warnings.push(CALENDAR_WARNING);
    out(
      [
        `Moved ${client.name} from ${when(old.slots.starts_at)} to ${when(receipt.starts_at)}. New reference ${receipt.reference}, $${receipt.price}.${cancelError ? "" : reopen ? " The old time is open again." : " The old time stays closed."}`,
        ...warnings,
      ].join("\n"),
      { old_reference: old.reference, reference: receipt.reference, client: client.name, from: old.slots.starts_at, to: receipt.starts_at, price: receipt.price, old_time_reopened: !cancelError && reopen, warnings },
    );
    if (cancelError) process.exitCode = 1;
  },

  async note(args, _cfg, db) {
    if (args.flags["client-note"]) {
      need(args, 2, "note <client> <text> --client-note");
      const c = findClient(await clientsOf(db), args.positional[0]);
      const { data, error } = await db.from("clients").select("private_notes").eq("id", c.id).single();
      if (error || !data) throw new Fail("Couldn’t load the client. Please retry.");
      const notes = appendNote(data.private_notes || "", args.positional.slice(1).join(" "));
      const { error: saveError } = await db.from("clients").update({ private_notes: notes }).eq("id", c.id);
      if (saveError) throw new Fail("The notes weren’t saved. Please retry.");
      out(`Added to ${c.name}’s notes.`, { client: c.name, saved: true });
      return;
    }
    need(args, 2, "note <ref> <text>");
    const a = findByReference(await appts(db), args.positional[0]);
    const { data, error } = await db.from("appointments").select("session_notes").eq("id", a.id).single();
    if (error || !data) throw new Fail("Couldn’t load the appointment. Please retry.");
    const notes = appendNote(data.session_notes || "", args.positional.slice(1).join(" "));
    const { error: saveError } = await db.from("appointments").update({ session_notes: notes }).eq("id", a.id);
    if (saveError) throw new Fail("The notes weren’t saved. Please retry.");
    out(`Added to session notes for ${a.reference}.`, { reference: a.reference, saved: true });
  },

  async clients(args, _cfg, db) {
    const search = args.positional.join(" ").trim().toLowerCase();
    const digits = normalizePhone(search);
    const clients = (await clientsOf(db)).filter(
      (c) => !search || c.name.toLowerCase().includes(search) || (digits.length >= 6 && normalizePhone(c.phone).includes(digits)),
    );
    const list = (await appts(db)).filter((a) => a.status === "confirmed");
    const now = new Date().toISOString();
    const rows = clients.map((c) => {
      const mine = list.filter((a) => a.client_id === c.id).map((a) => a.slots.starts_at).sort();
      const past = mine.filter((s) => s <= now);
      return {
        name: c.name,
        visits: past.length,
        last_visit: past.at(-1) || null,
        next_appointment: mine.find((s) => s > now) || null,
      };
    });
    out(rows.length ? rows.map(clientLine).join("\n") : "No clients.", rows);
  },

  async contact(args, _cfg, db) {
    need(args, 1, "contact <client>");
    const c = findClient(await clientsOf(db), args.positional.join(" "));
    const { data, error } = await db.from("clients").select("name, email, phone").eq("id", c.id).single();
    if (error || !data) throw new Fail("Couldn’t load the client. Please retry.");
    out(`${data.name}\nPhone: ${data.phone}\nEmail: ${data.email}`, data);
  },

  async "rename-client"(args, _cfg, db) {
    need(args, 1, "rename-client <client> --name <new name>");
    const name = typeof args.flags.name === "string" ? args.flags.name : "";
    if (!name.trim()) throw new Fail("Give the new name with --name.");
    const c = findClient(await clientsOf(db), args.positional.join(" "));
    const { data, error } = await db.rpc("rename_client", { p_client_id: c.id, p_name: name });
    if (error) throw new Fail(renameFailure(error));
    out(`Renamed ${c.name} to ${data}. Events already in Google Calendar keep the old name.`, { from: c.name, to: data });
  },

  async "delete-client"(args, _cfg, db) {
    need(args, 1, "delete-client <client> [--reopen]");
    const c = findClient(await clientsOf(db), args.positional.join(" "));
    const calendar = await cleanupCalendar(db, { clientId: c.id });
    await rpc(db, "delete_client", { p_client_id: c.id, p_reopen: Boolean(args.flags.reopen) }, "Couldn’t delete this client. Please retry.");
    out(
      [`Deleted ${c.name} and their appointments.${args.flags.reopen ? " Their future times are open again." : ""}`, calendar ? "" : CALENDAR_WARNING].filter(Boolean).join("\n"),
      { deleted: c.name, reopened: Boolean(args.flags.reopen), calendar_events_removed: calendar },
    );
  },

  async vouchers(_args, _cfg, db) {
    const vouchers = await all<Voucher>(db, "discount_codes", "code, percent_off, active, expires_at, max_uses, max_uses_per_client, treatment, note", "code");
    const used = await all<{ discount_code: string | null }>(db, "appointments", "discount_code", "created_at", (q) => q.eq("status", "confirmed").not("discount_code", "is", null));
    const count = (code: string) => used.filter((u) => u.discount_code === code).length;
    out(vouchers.length ? vouchers.map((v) => voucherLine(v, count(v.code))).join("\n") : "No vouchers.", vouchers.map((v) => voucherView(v, count(v.code))));
  },

  async "add-voucher"(args, _cfg, db) {
    need(args, 1, "add-voucher <code> --percent <1-100>");
    if (args.flags.percent === undefined) throw new Fail("Give --percent for the discount.");
    const base: Voucher = { code: args.positional[0], percent_off: 0, active: true, expires_at: null, max_uses: null, max_uses_per_client: null, treatment: null, note: "" };
    await saveVoucher(db, voucherChanges(args.flags, base, melbourneEndOfDay), true);
  },

  async "edit-voucher"(args, _cfg, db) {
    need(args, 1, "edit-voucher <code> [options]");
    const code = args.positional[0].trim().toUpperCase();
    const { data, error } = await db.from("discount_codes").select("code, percent_off, active, expires_at, max_uses, max_uses_per_client, treatment, note").eq("code", code).maybeSingle();
    if (error) throw new Fail("Couldn’t load the voucher. Please retry.");
    if (!data) throw new Fail(`Voucher ${code} not found.`);
    await saveVoucher(db, voucherChanges(args.flags, data as Voucher, melbourneEndOfDay), false);
  },

  async "delete-voucher"(args, _cfg, db) {
    need(args, 1, "delete-voucher <code>");
    const code = args.positional[0].trim().toUpperCase();
    const { data } = await db.from("discount_codes").select("code").eq("code", code).maybeSingle();
    if (!data) throw new Fail(`Voucher ${code} not found.`);
    await rpc(db, "delete_voucher", { p_code: code }, "Couldn’t delete the voucher. Please retry.");
    out(`Deleted voucher ${code}.`, { deleted: code });
  },
};

async function saveVoucher(db: SupabaseClient, v: Voucher, isNew: boolean) {
  const code = v.code.trim().toUpperCase();
  if (!code || code.length > 40 || /\s/.test(code)) throw new Fail("Enter a voucher code up to 40 characters without spaces.");
  const { error } = await db.rpc("save_voucher", {
    p_code: code,
    p_percent_off: v.percent_off,
    p_active: v.active,
    p_expires_at: v.expires_at,
    p_max_uses: v.max_uses,
    p_max_uses_per_client: v.max_uses_per_client,
    p_treatment: v.treatment,
    p_note: v.note.trim(),
    p_is_new: isNew,
  });
  if (error) {
    if (error.code === "23505") throw new Fail("A voucher with that code already exists.");
    if (error.code === "22023" && error.message) throw new Fail(error.message);
    throw new Fail("Couldn’t save the voucher. Please retry.");
  }
  const saved = { ...v, code };
  const { count } = await db.from("appointments").select("id", { count: "exact", head: true }).eq("status", "confirmed").eq("discount_code", code);
  out(`${isNew ? "Added" : "Saved"} voucher: ${voucherLine(saved, count || 0)}`, voucherView(saved, count || 0));
}

async function main() {
  const [name, ...rest] = process.argv.slice(2);
  if (!name || name === "help" || name === "--help" || name === "-h") {
    console.log(HELP);
    return;
  }
  const action = actions[name];
  if (!action) throw new Fail(`Unknown action "${name}". Run "massage help".`);
  const args = parseArgs(rest);
  json = Boolean(args.flags.json);
  const cfg = loadConfig();
  const db = await connect(cfg);
  try {
    await action(args, cfg, db);
  } finally {
    await db.auth.signOut().catch(() => {});
  }
}

main().catch((e: unknown) => {
  const known = e instanceof Fail || (e instanceof Error && e.constructor === Error);
  const message = known ? (e as Error).message : "Something went wrong. Please retry.";
  if (json) console.log(JSON.stringify({ error: message }));
  else console.error(message);
  process.exitCode = 1;
});
