import { createClient } from "@supabase/supabase-js";
import {
  addDays,
  normalizePhone,
  dayKey,
  isPastNotice,
  melbourneInstant,
  MAX_NOTICE_DAYS,
  treatments,
  type Appointment,
  type Client,
  type Details,
  type Receipt,
  type Quote,
  type Slot,
  type Treatment,
  type Voucher,
} from "./domain";
const url = import.meta.env.VITE_SUPABASE_URL || "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
export const configured = Boolean(url && key);
export const demo =
  !configured &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const db = configured
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        storage: sessionStorage,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
const today = dayKey(new Date());
const sampleSlots: Slot[] = [
  1, 2, 4, 5, 7, 8, 9, 11, 14, 18, 22, 29, 35, 42,
].flatMap((n, i) =>
  (i % 2 ? ["10:00", "11:30", "15:00"] : ["09:00", "12:00", "16:30"]).map(
    (t) => {
      const start = melbourneInstant(addDays(today, n), t);
      return {
        id: crypto.randomUUID(),
        starts_at: start,
        ends_at: new Date(new Date(start).getTime() + 3600000).toISOString(),
        active: true,
        notice_days: n === 1 || n === 4 || n === 22 ? 7 : 0,
      };
    },
  ),
);
const sampleClient: Client = {
  id: crypto.randomUUID(),
  name: "Alex Example",
  email: "alex@example.com",
  phone: "0400 000 000",
  private_notes: "Sample client only. Prefers a quiet session.",
  created_at: new Date().toISOString(),
};
let clients: Client[] = [sampleClient];
const pastSlot: Slot = {
  id: crypto.randomUUID(),
  starts_at: melbourneInstant(addDays(today, -7), "10:00"),
  ends_at: melbourneInstant(addDays(today, -7), "11:00"),
  active: true,
};
let slots = [...sampleSlots, pastSlot];
let appointments: Appointment[] = [sampleSlots[0], pastSlot].map((slot, i) => ({
  id: crypto.randomUUID(),
  reference: `DEMO-EXAMPLE${i}`,
  slot_id: slot.id,
  client_id: sampleClient.id,
  treatment: i ? "relaxation" : "remedial",
  price: i ? 100 : 120,
  intake_notes: "Example intake note. No real client information.",
  body_parts: i ? "" : "Shoulders and upper back",
  session_notes: i
    ? "Example session note. Client reported feeling more relaxed."
    : "",
  status: "confirmed",
  created_at: new Date().toISOString(),
  slots: slot,
  clients: sampleClient,
}));
let vouchers: Voucher[] = [];
function requireDB() {
  if (!db)
    throw new Error(
      "Online bookings are not open yet. Please check back soon.",
    );
  return db;
}
export async function availableSlots(): Promise<Slot[]> {
  if (demo)
    return slots
      .filter(
        (s) =>
          s.active &&
          new Date(s.starts_at).getTime() > Date.now() &&
          !isPastNotice(s) &&
          !appointments.some(
            (a) => a.slot_id === s.id && a.status === "confirmed",
          ),
      )
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  if (!db) return [];
  const fetchedSlots: Slot[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .rpc("available_slots")
      .range(offset, offset + 499);
    if (error)
      throw new Error("We couldn’t load available times. Please try again.");
    fetchedSlots.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return fetchedSlots;
}
export async function book(
  slot: Slot,
  treatment: Treatment,
  details: Details,
  requestId: string,
  discountCode = "",
): Promise<Receipt> {
  if (demo) {
    if (!(await availableSlots()).some((s) => s.id === slot.id))
      throw new Error("That time is no longer available. Please go back and choose another time.");
    const quote = await quoteBooking(treatment, discountCode, details.phone);
    const existing = clients.find(
      (c) => normalizePhone(c.phone) === normalizePhone(details.phone),
    );
    const c: Client = existing || {
      id: crypto.randomUUID(),
      name: details.name.trim(),
      email: details.email.trim(),
      phone: normalizePhone(details.phone),
      private_notes: "",
      created_at: new Date().toISOString(),
    };
    if (!existing) clients = [...clients, c];
    const r = {
      reference: `DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      treatment,
      price: quote.price,
      discount_code: quote.discount_code,
      discount_percent: quote.discount_percent,
      starts_at: slot.starts_at,
      ends_at: slot.ends_at,
    };
    appointments.push({
      id: crypto.randomUUID(),
      ...r,
      slot_id: slot.id,
      client_id: c.id,
      intake_notes: details.intake_notes,
      body_parts: treatment === "remedial" ? details.body_parts : "",
      session_notes: "",
      status: "confirmed",
      created_at: new Date().toISOString(),
      slots: slot,
      clients: c,
    });
    return r;
  }
  requireDB();
  const response = await fetch(`${url}/functions/v1/book`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key },
    body: JSON.stringify({
      slot_id: slot.id,
      treatment,
      details,
      request_id: requestId,
      discount_code: discountCode,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      result.error || "We couldn’t confirm your booking. Please try again.",
    );
  return result;
}
export async function adminData(): Promise<{
  appointments: Appointment[];
  clients: Client[];
  slots: Slot[];
  vouchers: Voucher[];
}> {
  if (demo)
    return {
      appointments: appointments.map((a) => ({
        ...a,
        clients: clients.find((c) => c.id === a.client_id)!,
        slots: slots.find((s) => s.id === a.slot_id) || a.slots,
      })),
      clients: [...clients],
      slots: [...slots],
      vouchers: [...vouchers],
    };
  const supabase = requireDB();
  async function all<T>(
    table: string,
    select: string,
    order: string,
    tieBreaker = "id",
  ): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = supabase
        .from(table)
        .select(select)
        .order(order);
      if (tieBreaker && tieBreaker !== order) query = query.order(tieBreaker);
      const { data, error } = await query.range(offset, offset + 499);
      if (error)
        throw new Error("Couldn’t load your appointments. Please retry.");
      rows.push(...((data || []) as T[]));
      if (!data || data.length < 500) break;
    }
    return rows;
  }
  const [a, c, s, v] = await Promise.all([
    all<Appointment>("appointments", "*, slots(*), clients(*)", "created_at"),
    all<Client>("clients", "*", "name"),
    all<Slot>("slots", "*", "starts_at"),
    all<Voucher>("discount_codes", "*", "code", "code"),
  ]);
  return { appointments: a, clients: c, slots: s, vouchers: v };
}
export async function saveNotes(
  id: string,
  value: string,
  kind: "client" | "session",
) {
  if (demo) {
    if (kind === "client")
      clients = clients.map((c) =>
        c.id === id ? { ...c, private_notes: value } : c,
      );
    else
      appointments = appointments.map((a) =>
        a.id === id ? { ...a, session_notes: value } : a,
      );
    return;
  }
  const { error } = await requireDB()
    .from(kind === "client" ? "clients" : "appointments")
    .update(
      kind === "client" ? { private_notes: value } : { session_notes: value },
    )
    .eq("id", id);
  if (error) throw new Error("Your notes weren’t saved. Please retry.");
}
function checkNoticeDays(days: number) {
  if (!Number.isInteger(days) || days < 0 || days > MAX_NOTICE_DAYS)
    throw new Error(`Minimum notice must be 0 to ${MAX_NOTICE_DAYS} days.`);
}
export async function addSlots(
  date: string,
  time: string,
  weeks: number,
  noticeDays = 0,
) {
  checkNoticeDays(noticeDays);
  const series = weeks > 1 ? crypto.randomUUID() : null;
  const proposed = Array.from({ length: weeks }, (_, i) => {
    const starts_at = melbourneInstant(addDays(date, i * 7), time);
    return {
      id: crypto.randomUUID(),
      starts_at,
      ends_at: new Date(new Date(starts_at).getTime() + 3600000).toISOString(),
      active: true,
      series_id: series,
      notice_days: noticeDays,
    };
  });
  if (proposed.some((s) => new Date(s.starts_at).getTime() <= Date.now()))
    throw new Error("Choose a time in the future.");
  if (demo) {
    if (
      proposed.some((p) =>
        slots.some(
          (s) => s.active && p.starts_at < s.ends_at && p.ends_at > s.starts_at,
        ),
      )
    )
      throw new Error(
        "A slot overlaps an existing appointment or available time. Nothing was added.",
      );
    slots.push(...proposed);
    return;
  }
  const { error } = await requireDB().rpc("add_slots", {
    p_date: date,
    p_time: time,
    p_weeks: weeks,
    p_notice_days: noticeDays,
  });
  if (error)
    throw new Error(
      error.code === "23P01"
        ? "A slot overlaps an existing time. Nothing was added."
        : error.code === "22023" && error.message.startsWith("Minimum notice")
          ? error.message
          : "Couldn’t add these slots. Check the times and try again.",
    );
}
export async function setSlotNotice(id: string, days: number, series = false) {
  checkNoticeDays(days);
  if (demo) {
    const slot = slots.find((s) => s.id === id);
    if (!slot || !slot.active) throw new Error("Couldn’t update minimum notice. Please retry.");
    slots = slots.map((s) =>
      s.id === id ||
      (series &&
        slot.series_id &&
        s.active &&
        s.series_id === slot.series_id &&
        s.starts_at >= slot.starts_at)
        ? { ...s, notice_days: days }
        : s,
    );
    return;
  }
  const { error } = await requireDB().rpc("set_slot_notice", {
    p_slot_id: id,
    p_notice_days: days,
    p_series: series,
  });
  if (error) throw new Error("Couldn’t update minimum notice. Please retry.");
}
export async function removeSlot(id: string, series = false) {
  if (demo) {
    const slot = slots.find((s) => s.id === id)!;
    slots = slots.map((s) =>
      (s.id === id ||
        (series &&
          slot.series_id &&
          s.series_id === slot.series_id &&
          s.starts_at >= slot.starts_at)) &&
      !appointments.some((a) => a.slot_id === s.id && a.status === "confirmed")
        ? { ...s, active: false }
        : s,
    );
    return;
  }
  const { error } = await requireDB().rpc("remove_slots", {
    p_slot_id: id,
    p_series: series,
  });
  if (error)
    throw new Error("Couldn’t remove that slot. It may now have a booking.");
}
export async function cancelAppointment(
  id: string,
  reopen: boolean,
  ignoreNotice = false,
) {
  if (demo) {
    const a = appointments.find((a) => a.id === id)!;
    appointments = appointments.map((a) =>
      a.id === id ? { ...a, status: "cancelled" } : a,
    );
    slots = slots.map((s) =>
      s.id === a.slot_id
        ? {
            ...s,
            active: reopen,
            notice_days: reopen && ignoreNotice ? 0 : s.notice_days,
          }
        : s,
    );
    return;
  }
  const { error } = await requireDB().rpc("cancel_appointment", {
    p_id: id,
    p_reopen: reopen,
    p_ignore_notice: reopen && ignoreNotice,
  });
  if (error) throw new Error("Couldn’t cancel this appointment. Please retry.");
}
export async function deleteClient(id: string, reopen = false) {
  if (demo) {
    const confirmedFutureSlotIds = new Set(
      appointments
        .filter(
          (a) =>
            a.client_id === id &&
            a.status === "confirmed" &&
            new Date(a.slots.starts_at).getTime() > Date.now(),
        )
        .map((a) => a.slot_id),
    );
    if (!reopen) {
      slots = slots.map((s) =>
        confirmedFutureSlotIds.has(s.id) ? { ...s, active: false } : s,
      );
    }
    appointments = appointments.filter((a) => a.client_id !== id);
    clients = clients.filter((c) => c.id !== id);
    return;
  }
  const { error } = await requireDB().rpc("delete_client", {
    p_client_id: id,
    p_reopen: reopen,
  });
  if (error) throw new Error("Couldn’t delete this client. Please retry.");
}

export async function saveVoucher(voucher: Voucher, isNew: boolean) {
  const code = voucher.code.trim().toUpperCase();
  if (!code || code.length > 40 || /\s/.test(code))
    throw new Error("Enter a voucher code up to 40 characters without spaces.");
  if (
    !Number.isInteger(voucher.percent_off) ||
    voucher.percent_off < 1 ||
    voucher.percent_off > 100
  )
    throw new Error("Discount percentage must be between 1 and 100.");
  if (voucher.max_uses !== null && (!Number.isInteger(voucher.max_uses) || voucher.max_uses < 1))
    throw new Error("Total uses must be at least 1.");
  if (
    voucher.max_uses_per_client !== null &&
    (!Number.isInteger(voucher.max_uses_per_client) ||
      voucher.max_uses_per_client < 1)
  )
    throw new Error("Uses per person must be at least 1.");
  const normalized: Voucher = {
    code,
    percent_off: voucher.percent_off,
    active: voucher.active,
    expires_at: voucher.expires_at,
    max_uses: voucher.max_uses,
    max_uses_per_client: voucher.max_uses_per_client,
    treatment: voucher.treatment,
    note: voucher.note.trim(),
  };
  if (demo) {
    const exists = vouchers.some((v) => v.code === code);
    if (isNew) {
      if (exists) throw new Error("A voucher with that code already exists.");
      vouchers = [...vouchers, { ...normalized, created_at: new Date().toISOString() }];
    } else {
      if (!exists) throw new Error("Voucher not found.");
      vouchers = vouchers.map((v) => (v.code === code ? { ...v, ...normalized } : v));
    }
    return;
  }
  const { error } = await requireDB().rpc("save_voucher", {
    p_code: normalized.code,
    p_percent_off: normalized.percent_off,
    p_active: normalized.active,
    p_expires_at: normalized.expires_at,
    p_max_uses: normalized.max_uses,
    p_max_uses_per_client: normalized.max_uses_per_client,
    p_treatment: normalized.treatment,
    p_note: normalized.note,
    p_is_new: isNew,
  });
  if (error) {
    if (error.code === "23505")
      throw new Error("A voucher with that code already exists.");
    if (error.code === "22023" && error.message)
      throw new Error(error.message);
    throw new Error("Couldn’t save voucher. Please retry.");
  }
}

export async function deleteVoucher(code: string) {
  const normalized = code.trim().toUpperCase();
  if (demo) {
    vouchers = vouchers.filter((v) => v.code !== normalized);
    return;
  }
  const { error } = await requireDB().rpc("delete_voucher", {
    p_code: normalized,
  });
  if (error) throw new Error("Couldn’t delete voucher. Please retry.");
}

export async function quoteBooking(
  treatment: Treatment,
  code: string,
  phone = "",
): Promise<Quote> {
  const normalized = code.trim().toUpperCase();
  if (demo) {
    const original_price = treatments[treatment].price;
    if (!normalized)
      return {
        original_price,
        price: original_price,
        discount_code: null,
        discount_percent: 0,
      };
    const v = vouchers.find((x) => x.code === normalized && x.active);
    if (!v)
      throw new Error("Voucher code not recognised or no longer available.");
    if (v.expires_at && new Date(v.expires_at).getTime() <= Date.now())
      throw new Error("This voucher has expired.");
    if (v.treatment && v.treatment !== treatment)
      throw new Error(`This voucher is only valid for ${v.treatment} massages.`);
    if (v.max_uses !== null) {
      const used = appointments.filter(
        (a) => a.discount_code === v.code && a.status === "confirmed",
      ).length;
      if (used >= v.max_uses)
        throw new Error("This voucher has reached its usage limit.");
    }
    if (v.max_uses_per_client !== null && phone.trim()) {
      const p = normalizePhone(phone);
      if (p.length >= 8 && p.length <= 15) {
        const clientUses = appointments.filter(
          (a) =>
            a.discount_code === v.code &&
            a.status === "confirmed" &&
            normalizePhone(a.clients.phone) === p,
        ).length;
        if (clientUses >= v.max_uses_per_client)
          throw new Error(
            "You have already used this voucher the maximum number of times.",
          );
      }
    }
    return {
      original_price,
      price: Math.round((original_price * (100 - v.percent_off)) / 100),
      discount_code: v.code,
      discount_percent: v.percent_off,
    };
  }
  const { data, error } = await requireDB().rpc("quote_booking", {
    p_treatment: treatment,
    p_discount_code: normalized || null,
    p_phone: phone.trim() || null,
  });
  if (error)
    throw new Error(
      error.code === "22023"
        ? error.message || "Voucher code not recognised or no longer available."
        : "Couldn’t check the code. Please try again.",
    );
  return data as Quote;
}

/**
 * Removes the Google Calendar event(s) of an appointment or of all a client's
 * appointments. Call it after cancelling, and before deleting a client while the
 * appointments still exist. Never throws: false means an event may remain.
 */
export async function cleanupCalendar(
  target: { appointmentId: string } | { clientId: string },
): Promise<boolean> {
  if (demo) return true;
  if (!db) return false;
  try {
    const { error } = await db.functions.invoke("calendar-cleanup", {
      body: target,
    });
    return !error;
  } catch {
    return false;
  }
}
