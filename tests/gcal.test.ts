import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCalendarEvent,
  createServiceAccountJwt,
  parseCalendarConfig,
} from "../supabase/functions/book/calendar.ts";

test("parseCalendarConfig accepts service account JSON and ignores incomplete config", () => {
  assert.equal(parseCalendarConfig({}), null);
  assert.equal(parseCalendarConfig({ calendarId: "cal@group.calendar.google.com" }), null);
  assert.equal(
    parseCalendarConfig({ calendarId: "cal@group.calendar.google.com", serviceAccountJson: "{bad" }),
    null,
  );
  const cfg = parseCalendarConfig({
    calendarId: "james@example.com",
    serviceAccountJson: JSON.stringify({
      client_email: "svc@proj.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----",
    }),
  });
  assert.deepEqual(cfg, {
    calendarId: "james@example.com",
    clientEmail: "svc@proj.iam.gserviceaccount.com",
    privateKey: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----",
  });
});

test("buildCalendarEvent formats Melbourne event without leaking health or contact details", () => {
  const event = buildCalendarEvent(
    {
      reference: "JM-9999",
      treatment: "remedial",
      price: 96,
      starts_at: "2030-12-09T22:00:00Z",
      ends_at: "2030-12-09T23:00:00Z",
      discount_code: "SAVE20",
      discount_percent: 20,
    },
    "Alex\nChen",
  );
  assert.equal(event.summary, "Alex Chen - Remedial massage");
  assert.equal(event.start.timeZone, "Australia/Melbourne");
  assert.equal(event.start.dateTime, "2030-12-09T22:00:00Z");
  assert.equal(event.end.dateTime, "2030-12-09T23:00:00Z");
  assert.match(event.description, /Client: Alex Chen/);
  assert.match(event.description, /Price: \$96 AUD, pay in person/);
  assert.match(event.description, /Voucher: SAVE20 \(20% off\)/);
  assert.match(event.description, /Reference: JM-9999/);
  assert.ok(!event.description.includes("@"));
  assert.ok(!event.description.includes("04"));
});

test("createServiceAccountJwt signs a valid RS256 JWT verifiable with the public key", async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let bin = "";
  for (let i = 0; i < pkcs8.length; i++) bin += String.fromCharCode(pkcs8[i]);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`;

  const jwt = await createServiceAccountJwt("svc@proj.iam.gserviceaccount.com", pem, 1_700_000_000);
  const parts = jwt.split(".");
  assert.equal(parts.length, 3);

  const decode = (s: string) =>
    JSON.parse(
      Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"),
    );
  const header = decode(parts[0]);
  const payload = decode(parts[1]);
  assert.deepEqual(header, { alg: "RS256", typ: "JWT" });
  assert.equal(payload.iss, "svc@proj.iam.gserviceaccount.com");
  assert.equal(payload.aud, "https://oauth2.googleapis.com/token");
  assert.equal(payload.exp, 1_700_003_600);

  const sigBytes = Buffer.from(
    parts[2].replace(/-/g, "+").replace(/_/g, "/"),
    "base64",
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    pair.publicKey,
    sigBytes,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  assert.equal(valid, true);
});
