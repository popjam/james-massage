// Google Calendar access through a Google Cloud service account, shared by the
// `book` and `calendar-cleanup` functions.

const scope = 'https://www.googleapis.com/auth/calendar.events';
const tokenUrl = 'https://oauth2.googleapis.com/token';

export type GoogleCalendarConfig = {
  calendarId: string;
  clientEmail: string;
  privateKey: string;
};

type Fetch = typeof fetch;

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

/** Reads the calendar settings from the function's environment (Deno). */
export function calendarConfigFromEnv(get: (name: string) => string | undefined): GoogleCalendarConfig | null {
  return parseCalendarConfig({
    calendarId: get('GOOGLE_CALENDAR_ID') || '',
    serviceAccountJson: get('GOOGLE_SERVICE_ACCOUNT_JSON') || '',
    clientEmail: get('GOOGLE_CLIENT_EMAIL') || '',
    privateKey: get('GOOGLE_PRIVATE_KEY') || '',
  });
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

export async function fetchAccessToken(config: GoogleCalendarConfig, fetchImpl: Fetch = fetch): Promise<string> {
  const assertion = await createServiceAccountJwt(config.clientEmail, config.privateKey);
  const res = await fetchImpl(tokenUrl, {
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

export function eventsUrl(calendarId: string, eventId?: string): string {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  return eventId ? `${base}/${encodeURIComponent(eventId)}` : base;
}

/**
 * Deletes one event. True when the event is gone afterwards: deleted now, or
 * already deleted (404/410). Retries network errors, 429 and 5xx.
 */
export async function deleteGoogleCalendarEvent(
  config: GoogleCalendarConfig,
  eventId: string,
  accessToken: string,
  fetchImpl: Fetch = fetch,
  retryDelayMs = 1000,
): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, retryDelayMs * 2 ** (attempt - 1)));
    let status = 0;
    try {
      const res = await fetchImpl(eventsUrl(config.calendarId, eventId), {
        method: 'DELETE',
        signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      status = res.status;
      await res.body?.cancel().catch(() => {});
      if (res.ok || status === 404 || status === 410) return true;
    } catch {
      /* network error: retry */
    }
    if (status && status !== 429 && status < 500) {
      console.error('google calendar delete failed', status);
      return false;
    }
  }
  console.error('google calendar delete failed after retries');
  return false;
}
