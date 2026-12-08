// Automatic Google Calendar event creation via a Google Cloud service account.
// Carries only appointment facts and client name; intake notes, focus areas,
// phone numbers, email addresses and private notes are never sent.
import type { BookingReceipt } from './email.ts';
import { eventsUrl, fetchAccessToken, type GoogleCalendarConfig } from '../_shared/google.ts';

export { createServiceAccountJwt, parseCalendarConfig, type GoogleCalendarConfig } from '../_shared/google.ts';

const names: Record<string, string> = { relaxation: 'Relaxation', remedial: 'Remedial' };
const zone = 'Australia/Melbourne';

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

export async function insertGoogleCalendarEvent(
  config: GoogleCalendarConfig,
  receipt: BookingReceipt,
  clientName: string,
): Promise<string | null> {
  const event = buildCalendarEvent(receipt, clientName);
  const url = eventsUrl(config.calendarId);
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
