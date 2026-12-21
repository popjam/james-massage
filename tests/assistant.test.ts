import test from "node:test";
import assert from "node:assert/strict";
import {
  appendNote,
  apptLine,
  apptView,
  dateRange,
  findByReference,
  findClient,
  parseArgs,
  parseDate,
  parseTime,
  slotLine,
  voucherChanges,
  voucherLine,
  when,
} from "../tools/assistant-lib.ts";
import { melbourneEndOfDay, melbourneInstant, type Voucher } from "../src/domain.ts";

const now = new Date(melbourneInstant("2026-12-21", "10:00"));

test("parses flags, values and positionals", () => {
  assert.deepEqual(parseArgs(["tomorrow", "9am", "Jane", "Smith", "--type", "remedial", "--reopen", "--focus=neck"]), {
    positional: ["tomorrow", "9am", "Jane", "Smith"],
    flags: { type: "remedial", reopen: true, focus: "neck" },
  });
  assert.throws(() => parseArgs(["--type"]), /needs a value/);
});

test("reads dates in Melbourne", () => {
  assert.equal(parseDate("today", now), "2026-12-21");
  assert.equal(parseDate("tomorrow", now), "2026-12-22");
  assert.equal(parseDate("monday", now), "2026-12-21");
  assert.equal(parseDate("thu", now), "2026-12-24");
  assert.equal(parseDate("2027-1-5", now), "2027-01-05");
  assert.equal(parseDate("5/1", now), "2027-01-05");
  assert.equal(parseDate("25/12", now), "2026-12-25");
  assert.equal(parseDate("3/2/27", now), "2027-02-03");
  assert.throws(() => parseDate("31/2/2027", now), /Couldn’t read the date/);
  assert.throws(() => parseDate("soon", now), /Couldn’t read the date/);
});

test("reads times", () => {
  assert.equal(parseTime("9am"), "09:00");
  assert.equal(parseTime("2:30pm"), "14:30");
  assert.equal(parseTime("12pm"), "12:00");
  assert.equal(parseTime("12am"), "00:00");
  assert.equal(parseTime("14:30"), "14:30");
  assert.equal(parseTime("9"), "09:00");
  assert.throws(() => parseTime("13pm"));
  assert.throws(() => parseTime("25:00"));
});

test("times in another year show the year", () => {
  assert.equal(when(melbourneInstant("2027-03-10", "09:00"), now), "Wed, 10 Mar 2027 9:00 am");
  assert.equal(when(melbourneInstant("2026-12-22", "09:00"), now), "Tue, 22 Dec 9:00 am");
});

test("date ranges default to the given number of days", () => {
  assert.deepEqual(dateRange([], 7, now), { from: "2026-12-21", to: "2026-12-27" });
  assert.deepEqual(dateRange(["tomorrow"], 7, now), { from: "2026-12-22", to: "2026-12-22" });
  assert.throws(() => dateRange(["tomorrow", "today"], 7, now), /before the start/);
});

const clients = [
  { id: "1", name: "Jane Smith", phone: "0400000001" },
  { id: "2", name: "Jane Doe", phone: "0400000002" },
  { id: "3", name: "Sam Lee", phone: "0400000003" },
];

test("finds clients by name or phone and refuses ambiguity", () => {
  assert.equal(findClient(clients, "sam").id, "3");
  assert.equal(findClient(clients, "jane smith").id, "1");
  assert.equal(findClient(clients, "+61 400 000 002").id, "2");
  assert.throws(() => findClient(clients, "jane"), /2 clients match "jane": Jane Smith, Jane Doe/);
  assert.throws(() => findClient(clients, "nobody"), /No client matches/);
  assert.throws(() => findClient(clients, "0499 999 999"), /No client has that phone/);
});

test("finds appointments by reference", () => {
  const rows = [{ reference: "JM-ABC123" }, { reference: "JM-ABD999" }];
  assert.equal(findByReference(rows, "jm-abc123").reference, "JM-ABC123");
  assert.equal(findByReference(rows, "D999").reference, "JM-ABD999");
  assert.throws(() => findByReference(rows, "AB"), /More than one/);
  assert.throws(() => findByReference(rows, "ZZZ"), /No appointment/);
});

test("appointment output carries no notes or contact details", () => {
  const row = {
    reference: "JM-ABC123",
    status: "confirmed",
    treatment: "remedial" as const,
    price: 108,
    discount_code: "TEN",
    discount_percent: 10,
    starts_at: melbourneInstant("2026-12-22", "14:00"),
    client: "Jane Smith",
    intake_notes: "SECRET intake",
    body_parts: "SECRET focus",
    session_notes: "SECRET session",
    email: "jane@example.com",
    phone: "0400000001",
  };
  const line = apptLine(row);
  assert.equal(line, "Tue, 22 Dec 2:00 pm · Remedial · Jane Smith · $108 (TEN 10% off) · JM-ABC123");
  const view = JSON.stringify(apptView(row));
  for (const secret of ["SECRET", "jane@", "0400000001"]) {
    assert.ok(!line.includes(secret));
    assert.ok(!view.includes(secret));
  }
});

test("open time lines show weekly and notice", () => {
  const s = {
    id: "x",
    starts_at: melbourneInstant("2026-12-23", "09:00"),
    ends_at: melbourneInstant("2026-12-23", "10:00"),
    series_id: "s",
    notice_days: 7,
  };
  assert.equal(slotLine(s, now.getTime()), "Wed, 23 Dec 9:00 am · weekly · 7 days’ notice · closed by notice");
});

const base: Voucher = {
  code: "TEN",
  percent_off: 10,
  active: true,
  expires_at: melbourneEndOfDay("2027-01-31"),
  max_uses: 5,
  max_uses_per_client: 1,
  treatment: "remedial",
  note: "Flyer",
};

test("voucher edits keep untouched fields and clear with none", () => {
  assert.deepEqual(voucherChanges({ percent: "15" }, base, melbourneEndOfDay), { ...base, percent_off: 15 });
  assert.deepEqual(
    voucherChanges({ expires: "none", uses: "none", "per-person": "none", type: "any", off: true, note: "" }, base, melbourneEndOfDay),
    { ...base, expires_at: null, max_uses: null, max_uses_per_client: null, treatment: null, active: false, note: "" },
  );
  assert.equal(voucherChanges({ expires: "2027-02-28" }, base, melbourneEndOfDay).expires_at, melbourneEndOfDay("2027-02-28"));
  assert.throws(() => voucherChanges({ percent: "0" }, base, melbourneEndOfDay), /Discount percentage/);
  assert.equal(voucherLine(base, 2), "TEN · 10% off · expires 2027-01-31 · 2/5 used · 1 per person · Remedial only · Flyer");
});

test("notes append and never overwrite", () => {
  assert.equal(appendNote("", " first "), "first");
  assert.equal(appendNote("first\n", "second"), "first\nsecond");
  assert.throws(() => appendNote("x", "  "), /Write the note/);
  assert.throws(() => appendNote("x".repeat(20000), "y"), /over 20,000/);
});
