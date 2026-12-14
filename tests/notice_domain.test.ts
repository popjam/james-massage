import test from "node:test";
import assert from "node:assert/strict";
import { bookingCutoff, isPastNotice, parseNoticeDays } from "../src/domain.ts";

const slot = (starts_at: string, notice_days?: number) => ({
  id: "x",
  starts_at,
  ends_at: starts_at,
  notice_days,
});

test("booking closes exactly notice_days × 24 hours before the start, across daylight saving", () => {
  // Melbourne daylight saving starts on 6 Oct 2030; the cutoff is still 168 elapsed hours.
  const s = slot("2030-10-09T22:00:00.000Z", 7);
  assert.equal(new Date(bookingCutoff(s)).toISOString(), "2030-10-02T22:00:00.000Z");
  assert.equal(isPastNotice(s, Date.parse("2030-10-02T21:59:59.999Z")), false);
  assert.equal(isPastNotice(s, Date.parse("2030-10-02T22:00:00.000Z")), true);
});

test("slots without a notice period are never past notice", () => {
  assert.equal(isPastNotice(slot("2030-10-09T22:00:00.000Z"), Date.parse("2031-01-01")), false);
  assert.equal(isPastNotice(slot("2030-10-09T22:00:00.000Z", 0), Date.parse("2031-01-01")), false);
});

test("notice field accepts blank or whole days 0 to 14", () => {
  assert.equal(parseNoticeDays(""), 0);
  assert.equal(parseNoticeDays(" 7 "), 7);
  assert.equal(parseNoticeDays("14"), 14);
  for (const bad of ["15", "-1", "1.5", "abc"])
    assert.throws(() => parseNoticeDays(bad), /0 to 14 days/);
});
