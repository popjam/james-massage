// Removes the Google Calendar events of an appointment, or of all a client's
// appointments, and clears their stored event ids. Pure apart from the injected
// store and calendar, so it can be tested without Deno or Supabase.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CleanupTarget = { appointmentId: string } | { clientId: string };

/** The request body: exactly one of appointmentId or clientId, a UUID. Null when invalid. */
export function parseCleanupRequest(body: unknown): CleanupTarget | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { appointmentId, clientId } = body as Record<string, unknown>;
  if (appointmentId != null && clientId != null) return null;
  if (typeof appointmentId === 'string' && uuid.test(appointmentId)) return { appointmentId };
  if (typeof clientId === 'string' && uuid.test(clientId)) return { clientId };
  return null;
}

export type CleanupStore = {
  /** Appointments of the target that still have a Google event id. */
  events(target: CleanupTarget): Promise<{ id: string; eventId: string }[]>;
  /** Clears the stored event id of one appointment. */
  clear(appointmentId: string): Promise<void>;
};

export type CleanupResult = { removed: number; failed: number };

/**
 * Deletes each event, then clears its id. An event that couldn't be deleted keeps
 * its id so a later clean-up can try again. With no calendar configured, nothing
 * can be removed: every stored event counts as failed.
 */
export async function cleanupEvents(
  target: CleanupTarget,
  store: CleanupStore,
  deleteEvent: ((eventId: string) => Promise<boolean>) | null,
): Promise<CleanupResult> {
  const rows = await store.events(target);
  let removed = 0;
  let failed = 0;
  for (const row of rows) {
    const gone = deleteEvent ? await deleteEvent(row.eventId).catch(() => false) : false;
    if (!gone) {
      failed++;
      continue;
    }
    await store.clear(row.id);
    removed++;
  }
  return { removed, failed };
}
