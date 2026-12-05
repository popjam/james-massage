// Booking emails are plain text and carry only appointment facts.
// Intake notes, focus areas, phone numbers and email addresses are never included.
export type BookingReceipt = {
  reference: string;
  treatment: string;
  price: number;
  starts_at: string;
  ends_at: string;
  discount_code?: string | null;
  discount_percent?: number | null;
};
export type Email = { subject: string; text: string };

const names: Record<string, string> = { relaxation: 'Relaxation', remedial: 'Remedial' };
const zone = 'Australia/Melbourne';

function oneLine(value: string) {
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 100);
}
function day(iso: string) {
  return new Intl.DateTimeFormat('en-AU', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}
function time(iso: string) {
  return new Intl.DateTimeFormat('en-AU', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
function shortWhen(iso: string) {
  return new Intl.DateTimeFormat('en-AU', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
function lines(r: BookingReceipt) {
  const rows = [
    `Massage: ${names[r.treatment] || r.treatment}, 60 minutes`,
    `When: ${day(r.starts_at)}, ${time(r.starts_at)} – ${time(r.ends_at)} (Melbourne time)`,
    'Location: to be provided',
    r.price === 0 ? 'Price: nothing to pay' : `Price: $${r.price} AUD, pay in person`,
  ];
  if (r.discount_code) rows.push(`Discount: ${r.discount_code} (${r.discount_percent}% off)`);
  rows.push(`Reference: ${r.reference}`);
  return rows.join('\n');
}

export function clientEmail(r: BookingReceipt): Email {
  return {
    subject: `Booking confirmed: ${names[r.treatment] || r.treatment} massage, ${shortWhen(r.starts_at)}`,
    text: `Your booking with James Massage is confirmed.\n\n${lines(r)}\n`,
  };
}

export function ownerEmail(r: BookingReceipt, clientName: string): Email {
  const name = oneLine(clientName);
  return {
    subject: `New booking: ${name}, ${shortWhen(r.starts_at)}`,
    text: `New booking.\n\nClient: ${name}\n${lines(r)}\n`,
  };
}
