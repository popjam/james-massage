// Automatic Google Calendar event creation via a Google Cloud service account.
// Carries only appointment facts and client name; intake notes, focus areas,
// phone numbers, email addresses and private notes are never sent.
import type { BookingReceipt } from './email.ts';

const names: Record<string, string> = { relaxation: 'Relaxation', remedial: 'Remedial' };
const zone = 'Australia/Melbourne';
const scope = 'https://www.googleapis.com/auth/calendar.events';
const tokenUrl = 'https://oauth2.googleapis.com/token';

export type GoogleCalendarConfig = {
  calendarId: string;
  clientEmail: string;
  privateKey: string;
};

export type GoogleCalendarEvent = {
  summary: string;
  location: string;
  description: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
};

function oneLine(value: string) {
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 100);
}

export function parseCalendarConfig(env: {
  calendarId?: string;
  serviceAccountJson?: string;
  clientEmail?: string;
  privateKey?: string;
}): GoogleCalendarConfig | null {
  const calendarId = (env.calendarId || '').trim();
  if (!calendarId) return null;
  let clientEmail = (env.clientEmail || '').trim();
  let privateKey = (env.privateKey || '').replace(/\\n/g, '\n').trim();
  if (env.serviceAccountJson) {
    try {
      const parsed = JSON.parse(env.serviceAccountJson);
      if (typeof parsed.client_email === 'string') clientEmail = parsed.client_email.trim();
      if (typeof parsed.private_key === 'string') privateKey = parsed.private_key.replace(/\\n/g, '\n').trim();
    } catch {
      return null;
    }
  }
  if (!clientEmail || !privateKey) return null;
  return { calendarId, clientEmail, privateKey };
}

export function buildCalendarEvent(receipt: BookingReceipt, clientName: string): GoogleCalendarEvent {
  const name = oneLine(clientName);
  const treatment = names[receipt.treatment] || receipt.treatment;
  const rows = [
    `Client: ${name}`,
    `Massage: ${treatment}, 60 minutes`,
    receipt.price === 0 ? 'Price: nothing to pay' : `Price: $${receipt.price} AUD, pay in person`,
  ];
  if (receipt.discount_code) {
    rows.push(`Voucher: ${receipt.discount_code} (${receipt.discount_percent}% off)`);
  }
  rows.push(`Reference: ${receipt.reference}`);
  return {
    summary: `${name} - ${treatment} massage`,
    location: 'To be provided',
    description: rows.join('\n'),
    start: { dateTime: receipt.starts_at, timeZone: zone },
    end: { dateTime: receipt.ends_at, timeZone: zone },
  };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToBytes(pem: string): Uint8Array {
  const body = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createServiceAccountJwt(
  clientEmail: string,
  privateKeyPem: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const encoder = new TextEncoder();
  const header = base64Url(encoder.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const payload = base64Url(
    encoder.encode(
      JSON.stringify({
        iss: clientEmail,
        scope,
        aud: tokenUrl,
        iat: nowSeconds,
        exp: nowSeconds + 3600,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToBytes(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(signingInput));
  return `${signingInput}.${base64Url(new Uint8Array(signature))}`;
}

async function fetchAccessToken(config: GoogleCalendarConfig): Promise<string> {
  const assertion = await createServiceAccountJwt(config.clientEmail, config.privateKey);
  const res = await fetch(tokenUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const data = await res.json();
  if (typeof data.access_token !== 'string') throw new Error('missing access_token');
  return data.access_token;
}

export async function insertGoogleCalendarEvent(
  config: GoogleCalendarConfig,
  receipt: BookingReceipt,
  clientName: string,
): Promise<string | null> {
  const event = buildCalendarEvent(receipt, clientName);
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events`;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    let status = 0;
    try {
      const accessToken = await fetchAccessToken(config);
      const res = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event),
      });
      if (res.ok) {
        const created = await res.json().catch(() => ({}));
        return typeof created.id === 'string' ? created.id : null;
      }
      status = res.status;
    } catch {
      /* network/token error: retry */
    }
    if (status && status !== 429 && status < 500) {
      console.error('google calendar sync failed', status);
      return null;
    }
  }
  console.error('google calendar sync failed after retries');
  return null;
}
