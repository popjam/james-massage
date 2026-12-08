// Admin only. Deletes the Google Calendar events of a cancelled appointment, or of
// a client's appointments before the client is deleted.
// Body: { appointmentId } or { clientId }. Reply: { removed, failed }; 502 when an
// event couldn't be removed (the cancel or delete itself is never blocked by this).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { calendarConfigFromEnv, deleteGoogleCalendarEvent, fetchAccessToken } from '../_shared/google.ts';
import { cleanupEvents, parseCleanupRequest, type CleanupTarget } from './cleanup.ts';

const allowed = (Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((v) => v.trim()).filter(Boolean);
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const gcalConfig = calendarConfigFromEnv((name) => Deno.env.get(name));

async function isAdmin(req: Request): Promise<boolean> {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return false;
  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data.user) return false;
  const { data: row, error: adminError } = await supabase
    .from('admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
  return !adminError && Boolean(row);
}

const store = {
  async events(target: CleanupTarget) {
    let query = supabase.from('appointments').select('id, google_calendar_event_id').not('google_calendar_event_id', 'is', null);
    query = 'appointmentId' in target ? query.eq('id', target.appointmentId) : query.eq('client_id', target.clientId);
    const { data, error } = await query;
    if (error) throw new Error('read failed');
    return (data || []).map((r) => ({ id: r.id as string, eventId: r.google_calendar_event_id as string }));
  },
  async clear(appointmentId: string) {
    const { error } = await supabase.from('appointments').update({ google_calendar_event_id: null }).eq('id', appointmentId);
    if (error) throw new Error('update failed');
  },
};

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin') || '';
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'apikey, content-type, authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const respond = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  // Browsers must come from the site; the app sends no Origin and is checked by its token alone.
  if (origin && !allowed.includes(origin)) return respond(403, { error: 'Not authorised.' });
  if (req.method !== 'POST') return respond(405, { error: 'Method not allowed.' });
  try {
    if (!(await isAdmin(req))) return respond(403, { error: 'Not authorised.' });
    const text = await req.text();
    if (text.length > 1024) return respond(413, { error: 'Request too long.' });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return respond(400, { error: 'Invalid request.' }); }
    const target = parseCleanupRequest(body);
    if (!target) return respond(400, { error: 'Invalid request.' });
    let token: string | null = null;
    const deleteEvent = gcalConfig
      ? async (eventId: string) => {
          token ??= await fetchAccessToken(gcalConfig);
          return deleteGoogleCalendarEvent(gcalConfig, eventId, token);
        }
      : null;
    const result = await cleanupEvents(target, store, deleteEvent);
    return respond(result.failed ? 502 : 200, result);
  } catch {
    return respond(503, { error: 'Calendar clean-up failed.' });
  }
});
