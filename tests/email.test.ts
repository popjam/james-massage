import test from 'node:test';
import assert from 'node:assert/strict';
import { clientEmail, ownerEmail } from '../supabase/functions/book/email.ts';

const receipt = { reference: 'JM-ABC123', treatment: 'remedial', price: 120, starts_at: '2030-01-08T23:00:00Z', ends_at: '2030-01-09T00:00:00Z' };

test('booking emails show Melbourne time and the appointment facts', () => {
  const c = clientEmail(receipt);
  assert.match(c.text, /Wednesday 9 January 2030, 10:00 am – 11:00 am \(Melbourne time\)/);
  assert.match(c.text, /Remedial, 60 minutes/);
  assert.match(c.text, /\$120 AUD, pay in person/);
  assert.match(c.text, /JM-ABC123/);
  assert.match(clientEmail({ ...receipt, price: 0, discount_code: 'FAMILY', discount_percent: 100 }).text, /nothing to pay[\s\S]*FAMILY \(100% off\)/);
});

test('booking emails never carry contact or health details', () => {
  const o = ownerEmail(receipt, 'Alex\r\nBcc: x@example.com');
  assert.ok(!/[\r\n]/.test(o.subject));
  assert.match(o.text, /Client: Alex Bcc: x@example.com/);
  const c = clientEmail(receipt);
  assert.ok(!c.text.includes('Alex'));
  for (const field of ['intake', 'notes', 'phone', 'shoulder', '@']) assert.ok(!c.text.toLowerCase().includes(field));
});
