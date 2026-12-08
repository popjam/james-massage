import test from "node:test";
import assert from "node:assert/strict";
import { cleanupEvents, parseCleanupRequest } from "../supabase/functions/calendar-cleanup/cleanup.ts";
import { deleteGoogleCalendarEvent, eventsUrl } from "../supabase/functions/_shared/google.ts";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const config = { calendarId: "cal@group.calendar.google.com", clientEmail: "svc@x", privateKey: "k" };

test("parseCleanupRequest takes exactly one UUID target", () => {
  assert.deepEqual(parseCleanupRequest({ appointmentId: A }), { appointmentId: A });
  assert.deepEqual(parseCleanupRequest({ clientId: C }), { clientId: C });
  assert.equal(parseCleanupRequest({ appointmentId: A, clientId: C }), null);
  assert.equal(parseCleanupRequest({ appointmentId: "1; drop table" }), null);
  assert.equal(parseCleanupRequest({}), null);
  assert.equal(parseCleanupRequest(null), null);
  assert.equal(parseCleanupRequest([A]), null);
});

function memoryStore(rows: { id: string; eventId: string; client: string }[]) {
  const cleared: string[] = [];
  return {
    cleared,
    store: {
      async events(t: { appointmentId: string } | { clientId: string }) {
        return rows
          .filter((r) => ("appointmentId" in t ? r.id === t.appointmentId : r.client === t.clientId))
          .filter((r) => !cleared.includes(r.id));
      },
      async clear(id: string) { cleared.push(id); },
    },
  };
}

test("cleanupEvents deletes each event and clears only the ones that went", async () => {
  const { store, cleared } = memoryStore([
    { id: "a1", eventId: "e1", client: C },
    { id: "a2", eventId: "e2", client: C },
    { id: "a3", eventId: "e3", client: "other" },
  ]);
  const asked: string[] = [];
  const result = await cleanupEvents({ clientId: C }, store, async (e) => { asked.push(e); return e !== "e2"; });
  assert.deepEqual(asked, ["e1", "e2"]);
  assert.deepEqual(result, { removed: 1, failed: 1 });
  assert.deepEqual(cleared, ["a1"]);
});

test("cleanupEvents treats a throwing delete as failed and no calendar as all failed", async () => {
  const { store } = memoryStore([{ id: "a1", eventId: "e1", client: C }]);
  assert.deepEqual(await cleanupEvents({ appointmentId: "a1" }, store, async () => { throw new Error("x"); }), { removed: 0, failed: 1 });
  assert.deepEqual(await cleanupEvents({ appointmentId: "a1" }, store, null), { removed: 0, failed: 1 });
  assert.deepEqual(await cleanupEvents({ appointmentId: "none" }, store, null), { removed: 0, failed: 0 });
});

test("deleteGoogleCalendarEvent sends DELETE and counts 404/410 as gone", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const reply = (status: number) => (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : "{}", { status });
  }) as unknown as typeof fetch;
  assert.equal(await deleteGoogleCalendarEvent(config, "ev/1", "tok", reply(204), 0), true);
  assert.equal(calls[0].url, eventsUrl(config.calendarId, "ev/1"));
  assert.match(calls[0].url, /calendars\/cal%40group\.calendar\.google\.com\/events\/ev%2F1$/);
  assert.equal(calls[0].init.method, "DELETE");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer tok");
  assert.equal(await deleteGoogleCalendarEvent(config, "e", "tok", reply(410), 0), true);
  assert.equal(await deleteGoogleCalendarEvent(config, "e", "tok", reply(404), 0), true);
  assert.equal(await deleteGoogleCalendarEvent(config, "e", "tok", reply(403), 0), false);
  calls.length = 0;
  assert.equal(await deleteGoogleCalendarEvent(config, "e", "tok", reply(503), 0), false);
  assert.equal(calls.length, 3);
});
