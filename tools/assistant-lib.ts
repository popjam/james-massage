import {
  addDays,
  dayKey,
  expiryDateKey,
  isPastNotice,
  melbourneInstant,
  normalizePhone,
  shortDate,
  timeLabel,
  treatments,
  type Treatment,
  type Voucher,
} from "../src/domain.ts";

export type Args = { positional: string[]; flags: Record<string, string | true> };

export const BOOLEAN_FLAGS = new Set([
  "json",
  "series",
  "cancelled",
  "reopen",
  "ignore-notice",
  "keep-closed",
  "on",
  "off",
  "client-note",
]);

export function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith("--") && arg.length > 2) {
      const eq = arg.indexOf("=");
      const name = eq > 0 ? arg.slice(2, eq) : arg.slice(2);
      if (eq > 0) flags[name] = arg.slice(eq + 1);
      else if (BOOLEAN_FLAGS.has(name)) flags[name] = true;
      else {
        if (i + 1 >= argv.length) throw new Error(`--${name} needs a value.`);
        flags[name] = argv[++i];
      }
    } else positional.push(arg);
  }
  return { positional, flags };
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function parseDate(word: string, now = new Date()): string {
  const w = word.trim().toLowerCase();
  const today = dayKey(now);
  if (w === "today") return today;
  if (w === "tomorrow") return addDays(today, 1);
  if (w === "yesterday") return addDays(today, -1);
  const weekday = WEEKDAYS.findIndex((d) => d === w || d.slice(0, 3) === w);
  if (weekday >= 0) {
    const current = new Date(`${today}T12:00:00Z`).getUTCDay();
    return addDays(today, (weekday - current + 7) % 7);
  }
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w);
  let key = "";
  if (m) key = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(w);
  if (m) {
    const year = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : today.slice(0, 4);
    key = `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (!m[3] && key < today) key = `${Number(year) + 1}${key.slice(4)}`;
  }
  if (key && addDays(key, 0) === key) return key;
  throw new Error(`Couldn’t read the date "${word}". Use YYYY-MM-DD, D/M, today, tomorrow or a weekday.`);
}

export function parseTime(word: string): string {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(word.trim());
  if (m) {
    let hour = Number(m[1]);
    const minute = Number(m[2] || 0);
    const half = m[3]?.toLowerCase();
    if (half && (hour < 1 || hour > 12)) hour = 99;
    if (half === "pm" && hour < 12) hour += 12;
    if (half === "am" && hour === 12) hour = 0;
    if (hour <= 23 && minute <= 59)
      return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }
  throw new Error(`Couldn’t read the time "${word}". Use 9am, 2:30pm or 14:30.`);
}

export function startOf(date: string, time: string): string {
  return melbourneInstant(date, time);
}

export function parseTreatment(value: string | true | undefined): Treatment {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (v === "relaxation" || v === "remedial") return v;
  throw new Error("Choose --type relaxation or --type remedial.");
}

export function parseWhole(value: string | true | undefined, label: string, min: number, max: number): number {
  const n = typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < min || n > max)
    throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
}

export function dateRange(positional: string[], defaultDays: number, now = new Date()) {
  if (positional.length === 0) {
    const from = dayKey(now);
    return { from, to: addDays(from, defaultDays - 1) };
  }
  const from = parseDate(positional[0], now);
  const to = positional[1] ? parseDate(positional[1], now) : from;
  if (to < from) throw new Error("The end date is before the start date.");
  return { from, to };
}

export type Named = { id: string; name: string; phone?: string };

export function findClient<T extends Named>(clients: T[], query: string): T {
  const q = query.trim().toLowerCase();
  const digits = normalizePhone(query);
  if (/^[+\d\s().-]+$/.test(query.trim()) && digits.length >= 8) {
    const byPhone = clients.filter((c) => normalizePhone(c.phone || "") === digits);
    if (byPhone.length === 1) return byPhone[0];
    throw new Error("No client has that phone number.");
  }
  if (!q) throw new Error("Give a client name or phone number.");
  const exact = clients.filter((c) => c.name.trim().toLowerCase() === q);
  const matches = exact.length ? exact : clients.filter((c) => c.name.toLowerCase().includes(q));
  if (matches.length === 1) return matches[0];
  if (!matches.length) throw new Error(`No client matches "${query}".`);
  throw new Error(
    `${matches.length} clients match "${query}": ${matches.map((c) => c.name).join(", ")}. Use the full name or their phone number.`,
  );
}

export function findByReference<T extends { reference: string }>(rows: T[], ref: string): T {
  const r = ref.trim().toUpperCase();
  if (!r) throw new Error("Give the appointment reference.");
  const exact = rows.filter((a) => a.reference.toUpperCase() === r);
  if (exact.length === 1) return exact[0];
  const partial = rows.filter((a) => a.reference.toUpperCase().includes(r));
  if (partial.length === 1) return partial[0];
  if (!partial.length) throw new Error(`No appointment has reference ${ref}.`);
  throw new Error(`More than one appointment matches ${ref}. Use the full reference.`);
}

export function when(startsAt: string, now = new Date()) {
  const year = dayKey(startsAt).slice(0, 4);
  return `${shortDate(startsAt)}${year === dayKey(now).slice(0, 4) ? "" : ` ${year}`} ${timeLabel(startsAt)}`;
}

export type ApptRow = {
  reference: string;
  status: string;
  treatment: Treatment;
  price: number;
  discount_code?: string | null;
  discount_percent?: number | null;
  starts_at: string;
  client: string;
};

export function apptView(a: ApptRow) {
  return {
    reference: a.reference,
    when: when(a.starts_at),
    starts_at: a.starts_at,
    massage: treatments[a.treatment].name,
    client: a.client,
    price: a.price,
    voucher: a.discount_code ? `${a.discount_code} ${a.discount_percent}% off` : null,
    status: a.status,
  };
}

export function apptLine(a: ApptRow) {
  const v = apptView(a);
  return [
    v.when,
    v.massage,
    v.client,
    `$${v.price}${v.voucher ? ` (${v.voucher})` : ""}`,
    v.reference,
    v.status === "cancelled" ? "cancelled" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export type SlotRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  active?: boolean;
  series_id?: string | null;
  notice_days?: number;
};

export function slotView(s: SlotRow, now = Date.now()) {
  return {
    when: when(s.starts_at),
    starts_at: s.starts_at,
    weekly: Boolean(s.series_id),
    notice_days: s.notice_days || 0,
    closed_by_notice: isPastNotice(s, now),
  };
}

export function slotLine(s: SlotRow, now = Date.now()) {
  const v = slotView(s, now);
  return [
    v.when,
    v.weekly ? "weekly" : "",
    v.notice_days ? `${v.notice_days} ${v.notice_days === 1 ? "day’s" : "days’"} notice` : "",
    v.closed_by_notice ? "closed by notice" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export const RENAME_UPDATE = "The booking system needs an update first. Nothing was changed.";

export function renameFailure(error: { code?: string; message?: string }): string {
  if (error.code === "PGRST202" || error.code === "42883") return RENAME_UPDATE;
  if ((error.code === "22023" || error.code === "P0002") && error.message) return error.message;
  return "Couldn’t rename this client. Please retry.";
}

export type ClientSummary = {
  name: string;
  visits: number;
  last_visit: string | null;
  next_appointment: string | null;
};

export function clientLine(c: ClientSummary) {
  return [
    c.name,
    `${c.visits} ${c.visits === 1 ? "visit" : "visits"}`,
    c.last_visit ? `last ${shortDate(c.last_visit)}` : "",
    c.next_appointment ? `next ${when(c.next_appointment)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function voucherView(v: Voucher, used: number) {
  return {
    code: v.code,
    percent_off: v.percent_off,
    active: v.active,
    expires: v.expires_at ? expiryDateKey(v.expires_at) : null,
    expired: Boolean(v.expires_at && new Date(v.expires_at).getTime() <= Date.now()),
    used,
    max_uses: v.max_uses,
    max_uses_per_client: v.max_uses_per_client,
    massage: v.treatment ? treatments[v.treatment].name : null,
    note: v.note,
  };
}

export function voucherLine(v: Voucher, used: number) {
  const x = voucherView(v, used);
  return [
    x.code,
    `${x.percent_off}% off`,
    x.active ? "" : "paused",
    x.expires ? `${x.expired ? "expired" : "expires"} ${x.expires}` : "",
    x.max_uses === null ? `${x.used} used` : `${x.used}/${x.max_uses} used`,
    x.max_uses_per_client === null ? "" : `${x.max_uses_per_client} per person`,
    x.massage ? `${x.massage} only` : "",
    x.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function optionalCount(value: string | true | undefined, label: string, current: number | null): number | null {
  if (value === undefined) return current;
  if (value === "none") return null;
  return parseWhole(value, label, 1, 100000);
}

export function voucherChanges(
  flags: Args["flags"],
  base: Voucher,
  endOfDay: (date: string) => string,
): Voucher {
  const next: Voucher = { ...base };
  if (flags.percent !== undefined) next.percent_off = parseWhole(flags.percent, "Discount percentage", 1, 100);
  if (flags.expires !== undefined)
    next.expires_at = flags.expires === "none" ? null : endOfDay(parseDate(String(flags.expires)));
  next.max_uses = optionalCount(flags.uses, "Total uses", base.max_uses);
  next.max_uses_per_client = optionalCount(flags["per-person"], "Uses per person", base.max_uses_per_client);
  if (flags.type !== undefined) next.treatment = flags.type === "any" ? null : parseTreatment(flags.type);
  if (flags.off) next.active = false;
  if (flags.on) next.active = true;
  if (flags.note !== undefined) next.note = flags.note === true ? "" : flags.note;
  return next;
}

export function appendNote(existing: string, text: string) {
  const add = text.trim();
  if (!add) throw new Error("Write the note text.");
  const combined = existing.trim() ? `${existing.trimEnd()}\n${add}` : add;
  if (combined.length > 20000) throw new Error("Notes would be over 20,000 characters. Nothing was saved.");
  return combined;
}

export const HELP = `James Massage assistant tool

Usage: massage <action> [arguments] [--json]
Dates: YYYY-MM-DD, D/M, today, tomorrow or a weekday. Times: 9am, 2:30pm or 14:30 (Melbourne time).
Clients: name or phone number. Flags with no value shown are switches. Quote values with spaces.

Read
  appointments [from] [to] [--cancelled]   Appointments in a date range (one date = that day; default: next 7 days;
                                           --cancelled includes cancelled)
  appointments --client <client>           All appointments for one client
  times [from] [to]                        Open times in a date range (one date = that day; default: next 28 days)
  clients [search]                         Clients with visits, last visit and next appointment
  contact <client>                         Phone and email for one client
  vouchers                                 Vouchers and their uses

Open times
  open <date> <time> [<time> ...] [--weeks <n>] [--notice <days>]
                                           Add open times; --weeks repeats weekly (1-52),
                                           --notice sets minimum notice in days (0-14)
  close <date> <time> [--series]           Close an open time; --series also closes later unbooked weeks
  notice <date> <time> <days> [--series]   Set minimum notice (0-14 days); --series also updates later weeks

Appointments
  book <date> <time> <client> --type relaxation|remedial [--focus <text>] [--voucher <code>] [--ignore-notice]
  book <date> <time> --name <name> --email <email> --phone <phone> --type relaxation|remedial [...]
                                           Book an existing or new client; emails them a confirmation.
                                           Remedial needs --focus. --ignore-notice books inside minimum notice.
  cancel <ref> [--reopen] [--ignore-notice]
                                           Cancel an appointment; --reopen opens the time again;
                                           --ignore-notice (with --reopen) also sets its notice to 0
  reschedule <ref> <date> <time> [--keep-closed] [--ignore-notice]
                                           Move to an open time with the same massage, voucher and notes;
                                           emails a new confirmation. Reopens the old time unless --keep-closed.
                                           --ignore-notice applies to the new time.
  note <ref> <text>                        Add to session notes for an appointment
  note <client> <text> --client-note       Add to a client’s private notes (quote <client> if it has spaces)

Clients
  rename-client <client> --name <new name> Change a client’s name in the booking system
  delete-client <client> [--reopen]        Delete a client and all their appointments;
                                           --reopen opens their future times again

Vouchers
  add-voucher <code> --percent <1-100> [--expires <date>] [--uses <n>] [--per-person <n>] [--type relaxation|remedial] [--off] [--note <text>]
                                           Add a voucher; --off creates it paused
  edit-voucher <code> [same options; --on|--off; none clears --expires, --uses, --per-person; --type any; --note "" clears note]
                                           Edit a voucher; --on activates, --off pauses
  delete-voucher <code>                    Delete a voucher
`;
