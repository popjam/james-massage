import { createClient } from 'npm:@supabase/supabase-js@2';
import { clientEmail, ownerEmail, type BookingReceipt, type Email } from './email.ts';
import { insertGoogleCalendarEvent, parseCalendarConfig } from './calendar.ts';

const allowed = (Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map(v=>v.trim()).filter(Boolean);
const salt = Deno.env.get('BOOKING_RATE_SALT') || '';
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth:{persistSession:false,autoRefreshToken:false}});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const resendKey = Deno.env.get('RESEND_API_KEY') || '';
const emailFrom = Deno.env.get('EMAIL_FROM') || '';
const ownerAddress = Deno.env.get('OWNER_EMAIL') || '';
const gcalConfig = parseCalendarConfig({
  calendarId: Deno.env.get('GOOGLE_CALENDAR_ID') || '',
  serviceAccountJson: Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') || '',
  clientEmail: Deno.env.get('GOOGLE_CLIENT_EMAIL') || '',
  privateKey: Deno.env.get('GOOGLE_PRIVATE_KEY') || '',
});
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
async function send(to: string, email: Email, idempotencyKey: string) {
  // Retries network errors, 429 and 5xx; the idempotency key stops a retry delivering twice.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    let status = 0;
    try {
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ from: emailFrom, to: [to], subject: email.subject, text: email.text }) });
      if (res.ok) return;
      status = res.status;
    } catch { /* network error: retry */ }
    if (status && status !== 429 && status < 500) { console.error('booking email failed', status); return; }
  }
  // Log the status only: never recipients or content.
  console.error('booking email failed after retries');
}
async function sendConfirmations(receipt: BookingReceipt, clientAddress: string, clientName: string) {
  if (!resendKey || !emailFrom) return;
  try {
    // Claim the appointment first so a retried request can't send a second copy.
    const { data, error } = await supabase.from('appointments').update({ confirmation_emailed_at: new Date().toISOString() }).eq('reference', receipt.reference).is('confirmation_emailed_at', null).select('id');
    if (error || !data?.length) return;
    await Promise.allSettled([send(clientAddress, clientEmail(receipt), `${receipt.reference}-client`), ownerAddress ? send(ownerAddress, ownerEmail(receipt, clientName), `${receipt.reference}-owner`) : Promise.resolve()]);
  } catch { console.error('booking email failed'); }
}
async function syncGoogleCalendar(receipt: BookingReceipt, clientName: string) {
  if (!gcalConfig) return;
  try {
    // Claim the appointment first so a retried request can't create a duplicate event.
    const { data, error } = await supabase.from('appointments').update({ google_calendar_synced_at: new Date().toISOString() }).eq('reference', receipt.reference).is('google_calendar_synced_at', null).select('id');
    if (error || !data?.length) return;
    const eventId = await insertGoogleCalendarEvent(gcalConfig, receipt, clientName);
    if (eventId) {
      await supabase.from('appointments').update({ google_calendar_event_id: eventId }).eq('reference', receipt.reference);
    }
  } catch { console.error('google calendar sync failed'); }
}
function safeVoucherError(message?: string): string | null {
  if (!message) return null;
  if (/voucher|discount code/i.test(message)) return message;
  return null;
}
async function hash(text: string) { const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${salt}:${text}`));return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''); }

Deno.serve(async req => {
  const origin=req.headers.get('Origin')||'';
  const headers={ 'Content-Type':'application/json', 'Cache-Control':'no-store', 'Vary':'Origin', 'Access-Control-Allow-Origin':allowed.includes(origin)?origin:'null', 'Access-Control-Allow-Headers':'apikey, content-type, authorization, x-client-info', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
  const respond=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
  if (!allowed.length || !salt) return respond(503,{error:'Online booking is not open yet.'});
  if (!allowed.includes(origin)) return respond(403,{error:'This booking page is not authorised.'});
  if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if (req.method!=='POST') return respond(405,{error:'Method not allowed.'});
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return respond(415,{error:'Invalid request format.'});
  try {
    // Bound the stream, including requests with no Content-Length header.
    const reader=req.body?.getReader();if(!reader)return respond(400,{error:'Missing booking details.'});
    const chunks:Uint8Array[]=[];let total=0;
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>16384){await reader.cancel();return respond(413,{error:'Booking details are too long.'});}chunks.push(value);}
    const bytes=new Uint8Array(total);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
    let payload;try{payload=JSON.parse(new TextDecoder().decode(bytes));}catch{return respond(400,{error:'Invalid booking details.'});}
    const {slot_id,treatment,details:d,request_id,discount_code}=payload||{};
    if(!uuid.test(slot_id||'')||!uuid.test(request_id||'')||!['relaxation','remedial'].includes(treatment)||!d||d.consent!==true||['name','email','phone','intake_notes','body_parts','website'].some(k=>typeof d[k]!=='string'))return respond(400,{error:'Please check your booking details.'});
    if(discount_code != null && (typeof discount_code !== 'string' || discount_code.length > 40))return respond(400,{error:'Please check your voucher code.'});
    if(d.website)return respond(400,{error:'Booking could not be submitted.'});
    if(d.name.length>100||d.email.length>254||d.phone.length>30||d.intake_notes.length>2000||d.body_parts.length>1000)return respond(400,{error:'Please shorten your booking details.'});
    // Header-based limits supplement, rather than replace, per-contact throttling.
    const ip=req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
    const buckets=[{key:`ip:${await hash(ip)}`,limit:20},{key:`contact:${await hash(d.email.trim().toLowerCase())}`,limit:6}];
    for(const b of buckets){const {data,error}=await supabase.rpc('consume_booking_attempt',{p_key:b.key,p_limit:b.limit});if(error)return respond(503,{error:'Booking is temporarily unavailable. Please try again shortly.'});if(!data)return respond(429,{error:'Too many attempts. Please try again in an hour.'});}
    const {data,error}=await supabase.rpc('create_booking',{p_slot_id:slot_id,p_treatment:treatment,p_name:d.name,p_email:d.email,p_phone:d.phone,p_intake_notes:d.intake_notes,p_body_parts:d.body_parts,p_consent:d.consent,p_request_id:request_id,p_discount_code:discount_code||null});
    if(error){if(error.code==='P0002'||error.code==='23505')return respond(409,{error:'That time is no longer available. Please go back and choose another time.'});if(error.code==='22023'||error.code==='23514')return respond(400,{error:safeVoucherError(error.message)||'Please check your contact details, focus areas and voucher code.'});return respond(503,{error:'We couldn’t confirm your booking. Please try again.'});}
    const sideEffects=Promise.allSettled([sendConfirmations(data as BookingReceipt,d.email.trim(),d.name),syncGoogleCalendar(data as BookingReceipt,d.name)]);
    if(typeof EdgeRuntime!=='undefined')EdgeRuntime.waitUntil(sideEffects);else await sideEffects;
    return respond(200,data);
  }catch{return respond(503,{error:'Booking is temporarily unavailable. Please try again.'});}
});
