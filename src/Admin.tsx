import CopyContact from "./CopyContact";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  LockKeyhole,
  LogOut,
  Mail,
  MoveUpRight,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  addSlots,
  adminData,
  cancelAppointment,
  cleanupCalendar,
  configured,
  db,
  deleteClient,
  deleteVoucher,
  demo,
  removeSlot,
  saveNotes,
  saveVoucher,
  setSlotNotice,
} from "./data";
import {
  dateLabel,
  dayKey,
  expiryDateKey,
  googleCalendar,
  isPastNotice,
  MAX_NOTICE_DAYS,
  melbourneEndOfDay,
  parseNoticeDays,
  shortDate,
  timeLabel,
  treatments,
  type Appointment,
  type Client,
  type Slot,
  type Treatment,
  type Voucher,
} from "./domain";

function noticeLabel(days: number) {
  return days === 1 ? "1 day's notice" : `${days} days' notice`;
}

type Data = {
  appointments: Appointment[];
  clients: Client[];
  slots: Slot[];
  vouchers: Voucher[];
};

const CALENDAR_WARNING = "Couldn’t remove the Google Calendar event.";

function randomVoucherCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "JM-";
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

export default function Admin() {
  const [allowed, setAllowed] = useState(false);
  const [checking, setChecking] = useState(Boolean(db));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!db) return;
    const verify = async () => {
      const { data, error } = await db!.rpc("is_admin");
      setAllowed(!error && data === true);
      setChecking(false);
    };
    void verify();
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAllowed(false);
        setChecking(false);
      } else {
        setTimeout(() => void verify(), 0);
      }
    });
    return () => subscription.unsubscribe();
  }, []);
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await db!.auth.signInWithPassword({ email, password });
      if (error)
        throw new Error("Email or password not recognised. Please try again.");
      const { data } = await db!.rpc("is_admin");
      if (!data) {
        await db!.auth.signOut();
        throw new Error(
          "This account does not have access to James’ appointments.",
        );
      }
      setAllowed(true);
      setPassword("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (checking)
    return (
      <main className="admin-login">
        <div className="empty-state">
          <span className="spinner" />
          Checking your session…
        </div>
      </main>
    );
  if (!allowed)
    return (
      <main className="admin-login">
        <section className="login-card">
          <div className="login-icon">
            <LockKeyhole size={30} />
          </div>
          <h1>James’ login</h1>
          {demo ? (
            <>
              <div className="info-note">
                Sample admin mode. Changes reset on refresh.
              </div>
              <button className="primary" onClick={() => setAllowed(true)}>
                Open sample admin <ChevronRight size={18} />
              </button>
            </>
          ) : configured ? (
            <form onSubmit={login}>
              <label className="field">
                Email
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field">
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}
              <button className="primary" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
                <ChevronRight size={18} />
              </button>
            </form>
          ) : (
            <div className="info-note">Admin access is not set up yet.</div>
          )}
          <a className="back-link" href="#">
            <ArrowLeft size={16} />
            Back to booking
          </a>
        </section>
      </main>
    );
  return (
    <Dashboard
      onLogout={async () => {
        if (db) await db.auth.signOut();
        setAllowed(false);
      }}
    />
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [data, setData] = useState<Data>({
    appointments: [],
    clients: [],
    slots: [],
    vouchers: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<
    "appointments" | "availability" | "clients" | "vouchers"
  >("appointments");
  const [past, setPast] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [date, setDate] = useState(dayKey(new Date()));
  const [time, setTime] = useState("09:00");
  const [recurring, setRecurring] = useState(false);
  const [weeks, setWeeks] = useState(8);
  const [noticeDays, setNoticeDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [remove, setRemove] = useState<Slot | null>(null);
  const [removeSeries, setRemoveSeries] = useState(false);
  const [editNotice, setEditNotice] = useState<Slot | null>(null);
  const [editNoticeDays, setEditNoticeDays] = useState("");
  const [editNoticeSeries, setEditNoticeSeries] = useState(false);

  // Voucher form state
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [vCode, setVCode] = useState("");
  const [vPercent, setVPercent] = useState("20");
  const [vExpires, setVExpires] = useState("");
  const [vMaxUses, setVMaxUses] = useState("");
  const [vMaxPerClient, setVMaxPerClient] = useState("");
  const [vTreatment, setVTreatment] = useState<"" | Treatment>("");
  const [vNote, setVNote] = useState("");
  const [vActive, setVActive] = useState(true);
  const [removingVoucher, setRemovingVoucher] = useState<Voucher | null>(null);

  const removeBackdropDown = useRef(false);
  const noticeBackdropDown = useRef(false);
  const voucherBackdropDown = useRef(false);

  async function refresh() {
    setError("");
    try {
      const fresh = await adminData();
      setData(fresh);
      setSelected((prev) =>
        prev ? fresh.appointments.find((a) => a.id === prev.id) || null : null,
      );
      setSelectedClient((prev) =>
        prev ? fresh.clients.find((c) => c.id === prev.id) || null : null,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  const upcoming = data.appointments
    .filter(
      (a) =>
        a.status === "confirmed" &&
        new Date(a.slots.ends_at).getTime() > Date.now(),
    )
    .sort((a, b) => a.slots.starts_at.localeCompare(b.slots.starts_at));
  const visible = data.appointments
    .filter((a) =>
      past
        ? a.status === "cancelled" ||
          new Date(a.slots.ends_at).getTime() <= Date.now()
        : a.status === "confirmed" &&
          new Date(a.slots.ends_at).getTime() > Date.now(),
    )
    .filter((a) =>
      `${a.clients.name} ${a.clients.email} ${a.clients.phone}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      past
        ? b.slots.starts_at.localeCompare(a.slots.starts_at)
        : a.slots.starts_at.localeCompare(b.slots.starts_at),
    );
  const open = data.slots
    .filter(
      (s) =>
        s.active &&
        new Date(s.starts_at).getTime() > Date.now() &&
        !data.appointments.some(
          (a) => a.slot_id === s.id && a.status === "confirmed",
        ),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const bookable = open.filter((s) => !isPastNotice(s));

  const voucherUses = new Map<string, number>();
  for (const a of data.appointments) {
    if (a.status === "confirmed" && a.discount_code) {
      voucherUses.set(
        a.discount_code,
        (voucherUses.get(a.discount_code) || 0) + 1,
      );
    }
  }

  function resetVoucherForm() {
    setEditingCode(null);
    setVCode("");
    setVPercent("20");
    setVExpires("");
    setVMaxUses("");
    setVMaxPerClient("");
    setVTreatment("");
    setVNote("");
    setVActive(true);
  }

  function startEditVoucher(v: Voucher) {
    setEditingCode(v.code);
    setVCode(v.code);
    setVPercent(String(v.percent_off));
    setVExpires(expiryDateKey(v.expires_at));
    setVMaxUses(v.max_uses !== null ? String(v.max_uses) : "");
    setVMaxPerClient(
      v.max_uses_per_client !== null ? String(v.max_uses_per_client) : "",
    );
    setVTreatment(v.treatment || "");
    setVNote(v.note || "");
    setVActive(v.active);
    setError("");
    setNotice("");
  }

  async function submitVoucher(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const percent = Number(vPercent);
      const maxUses = vMaxUses.trim() ? Number(vMaxUses) : null;
      const maxPerClient = vMaxPerClient.trim() ? Number(vMaxPerClient) : null;
      const expiresAt = vExpires.trim() ? melbourneEndOfDay(vExpires.trim()) : null;
      await saveVoucher(
        {
          code: editingCode || vCode,
          percent_off: percent,
          active: editingCode ? vActive : true,
          expires_at: expiresAt,
          max_uses: maxUses,
          max_uses_per_client: maxPerClient,
          treatment: vTreatment || null,
          note: vNote,
        },
        !editingCode,
      );
      setNotice(editingCode ? "Voucher updated." : "Voucher created.");
      resetVoucherForm();
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleVoucherActive(v: Voucher) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveVoucher({ ...v, active: !v.active }, false);
      setNotice(v.active ? `${v.code} paused.` : `${v.code} activated.`);
      if (editingCode === v.code) setVActive(!v.active);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteVoucher() {
    if (!removingVoucher || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await deleteVoucher(removingVoucher.code);
      if (editingCode === removingVoucher.code) resetVoucherForm();
      setNotice(`${removingVoucher.code} deleted.`);
      setRemovingVoucher(null);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await addSlots(
        date,
        time,
        recurring ? weeks : 1,
        parseNoticeDays(noticeDays),
      );
      setNotice(
        recurring ? `${weeks} weekly slots added.` : "Available slot added.",
      );
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmNotice() {
    if (!editNotice || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await setSlotNotice(
        editNotice.id,
        parseNoticeDays(editNoticeDays),
        editNoticeSeries,
      );
      setEditNotice(null);
      setNotice("Minimum notice updated.");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmRemove() {
    if (!remove) return;
    setBusy(true);
    setError("");
    try {
      await removeSlot(remove.id, removeSeries);
      setRemove(null);
      setRemoveSeries(false);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const filteredClients = data.clients.filter((c) =>
    `${c.name} ${c.email} ${c.phone}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <main className="dashboard">
      <div className="dashboard-heading">
        <div>
          <h1>Dashboard</h1>
        </div>
        <button className="secondary compact" onClick={onLogout}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
      <div className="stats">
        <div>
          <CalendarDays size={23} />
          <span>
            <strong>{upcoming.length}</strong>Upcoming appointments
          </span>
        </div>
        <div>
          <Clock3 size={23} />
          <span>
            <strong>{bookable.length}</strong>Available slots
          </span>
        </div>
        <div>
          <Users size={23} />
          <span>
            <strong>{data.clients.length}</strong>Clients
          </span>
        </div>
      </div>
      {upcoming[0] && (
        <button
          className="next-appointment"
          onClick={() => setSelected(upcoming[0])}
        >
          <span className="next-label">UP NEXT</span>
          <strong>{upcoming[0].clients.name}</strong>
          <span>
            {shortDate(upcoming[0].slots.starts_at)} ·{" "}
            {timeLabel(upcoming[0].slots.starts_at)}
          </span>
          <span>{treatments[upcoming[0].treatment].name}</span>
          <ChevronRight size={20} />
        </button>
      )}
      <section className="admin-panel">
        <div
          className="admin-tabs"
          role="tablist"
          aria-label="Practice management"
        >
          {(["appointments", "availability", "clients", "vouchers"] as const).map(
            (t) => (
              <button
                role="tab"
                aria-selected={tab === t}
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => {
                  setTab(t);
                  setSearch("");
                  setNotice("");
                  setError("");
                }}
              >
                {t === "appointments" ? (
                  <CalendarDays size={18} />
                ) : t === "availability" ? (
                  <Clock3 size={18} />
                ) : t === "clients" ? (
                  <Users size={18} />
                ) : (
                  <Tag size={18} />
                )}
                <span>{t[0].toUpperCase() + t.slice(1)}</span>
              </button>
            ),
          )}
          <button
            className="icon-button refresh"
            onClick={() => void refresh()}
            aria-label="Refresh appointments"
          >
            <RefreshCw size={17} />
          </button>
        </div>
        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="saved-message" role="status">
            <Check size={16} />
            {notice}
          </div>
        )}
        {loading ? (
          <div className="empty-state">
            <span className="spinner" />
            Loading…
          </div>
        ) : tab === "appointments" ? (
          <>
            <div className="panel-toolbar">
              <div className="segmented">
                <button
                  className={!past ? "active" : ""}
                  onClick={() => setPast(false)}
                >
                  Upcoming
                </button>
                <button
                  className={past ? "active" : ""}
                  onClick={() => setPast(true)}
                >
                  Past & cancelled
                </button>
              </div>
              <label className="search">
                <Search size={17} />
                <input
                  aria-label="Search appointments"
                  placeholder="Search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
            <div className="appointment-list">
              {visible.length ? (
                visible.map((a) => (
                  <button
                    key={a.id}
                    className="appointment-row"
                    onClick={() => setSelected(a)}
                  >
                    <div className="date-tile">
                      <strong>
                        {new Intl.DateTimeFormat("en-AU", {
                          day: "numeric",
                          timeZone: "Australia/Melbourne",
                        }).format(new Date(a.slots.starts_at))}
                      </strong>
                      <span>
                        {new Intl.DateTimeFormat("en-AU", {
                          month: "short",
                          timeZone: "Australia/Melbourne",
                        }).format(new Date(a.slots.starts_at))}
                      </span>
                    </div>
                    <span className="appointment-client">
                      <strong>{a.clients.name}</strong>
                      <span>
                        {treatments[a.treatment].name} · 60 min · ${a.price}
                      </span>
                    </span>
                    <span className="appointment-time">
                      {timeLabel(a.slots.starts_at)}
                      <small>
                        {a.status === "cancelled"
                          ? "Cancelled"
                          : a.body_parts ||
                            `${treatments[a.treatment].name} massage`}
                      </small>
                    </span>
                    <ChevronRight size={19} />
                  </button>
                ))
              ) : (
                <Empty
                  label={
                    search
                      ? "No matching appointments."
                      : past
                        ? "No past appointments."
                        : "No appointments."
                  }
                />
              )}
            </div>
          </>
        ) : tab === "availability" ? (
          <div className="availability-layout">
            <form className="add-slot" onSubmit={create}>
              <h2>Add availability</h2>
              <label className="field">
                Date
                <input
                  type="date"
                  required
                  value={date}
                  min={dayKey(new Date())}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label className="field">
                Start time
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
              <label className="consent">
                <input
                  type="checkbox"
                  checked={recurring}
                  onChange={(e) => setRecurring(e.target.checked)}
                />
                <span>
                  <Repeat2 size={15} /> Repeat weekly
                </span>
              </label>
              {recurring && (
                <label className="field">
                  Number of weeks
                  <input
                    type="number"
                    min={2}
                    max={104}
                    required
                    value={weeks}
                    onChange={(e) => setWeeks(Number(e.target.value))}
                  />
                </label>
              )}
              <label className="field">
                Minimum notice (days)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_NOTICE_DAYS}
                  step={1}
                  placeholder="None"
                  value={noticeDays}
                  onChange={(e) => setNoticeDays(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                {busy ? "Adding…" : "Add availability"}
                <Plus size={18} />
              </button>
            </form>
            <div className="available-list">
              <h3>
                Available to book <span>{bookable.length}</span>
              </h3>
              {open.length ? (
                open.map((s) => (
                  <div className="slot-row" key={s.id}>
                    <CalendarDays size={19} />
                    <span>
                      <strong>
                        {shortDate(s.starts_at)}
                        {isPastNotice(s) && (
                          <span className="voucher-status status-inactive">
                            Closed
                          </span>
                        )}
                      </strong>
                      <small>
                        {timeLabel(s.starts_at)} – {timeLabel(s.ends_at)}
                        {s.series_id && <Repeat2 size={13} />}
                        {Boolean(s.notice_days) && (
                          <span>· {noticeLabel(s.notice_days!)}</span>
                        )}
                      </small>
                    </span>
                    <div className="slot-actions">
                      <button
                        className="icon-button"
                        aria-label={`Edit minimum notice for ${shortDate(s.starts_at)} ${timeLabel(s.starts_at)}`}
                        onClick={() => {
                          setEditNotice(s);
                          setEditNoticeDays(
                            s.notice_days ? String(s.notice_days) : "",
                          );
                          setEditNoticeSeries(false);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Remove ${shortDate(s.starts_at)} ${timeLabel(s.starts_at)}`}
                        onClick={() => {
                          setRemove(s);
                          setRemoveSeries(false);
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <Empty label="No available slots." />
              )}
            </div>
          </div>
        ) : tab === "clients" ? (
          <>
            <div className="panel-toolbar">
              <h2>Clients</h2>
              <label className="search">
                <Search size={17} />
                <input
                  aria-label="Search clients"
                  placeholder="Search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
            {filteredClients.length ? (
              <div className="client-list">
                {filteredClients.map((c) => (
                  <button
                    className="client-row"
                    key={c.id}
                    onClick={() => setSelectedClient(c)}
                  >
                    <span className="avatar">{c.name[0]}</span>
                    <span>
                      <strong>{c.name}</strong>
                      <small>{c.email}</small>
                    </span>
                    <ChevronRight size={18} />
                  </button>
                ))}
              </div>
            ) : (
              <Empty label={search ? "No matching clients." : "No clients."} />
            )}
          </>
        ) : (
          <div className="availability-layout">
            <form className="add-slot voucher-form" onSubmit={submitVoucher}>
              <div className="voucher-form-heading">
                <h2>{editingCode ? `Edit ${editingCode}` : "Create voucher"}</h2>
                {editingCode && (
                  <button
                    type="button"
                    className="text-button small"
                    onClick={resetVoucherForm}
                  >
                    Cancel
                  </button>
                )}
              </div>
              <div className="field">
                <label htmlFor="voucher-code">Code</label>
                <div className="voucher-code-row">
                  <input
                    id="voucher-code"
                    required
                    maxLength={40}
                    disabled={Boolean(editingCode) || busy}
                    value={vCode}
                    onChange={(e) => setVCode(e.target.value.toUpperCase())}
                    placeholder="WELCOME20"
                    autoComplete="off"
                  />
                  {!editingCode && (
                    <button
                      type="button"
                      className="secondary compact"
                      disabled={busy}
                      onClick={() => setVCode(randomVoucherCode())}
                    >
                      Generate
                    </button>
                  )}
                </div>
              </div>
              <div className="field-pair">
                <label className="field">
                  Discount (%)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    disabled={busy}
                    value={vPercent}
                    onChange={(e) => setVPercent(e.target.value)}
                  />
                </label>
                <label className="field">
                  Massage type
                  <select
                    disabled={busy}
                    value={vTreatment}
                    onChange={(e) =>
                      setVTreatment(e.target.value as "" | Treatment)
                    }
                  >
                    <option value="">All</option>
                    <option value="relaxation">Relaxation</option>
                    <option value="remedial">Remedial</option>
                  </select>
                </label>
              </div>
              <label className="field">
                Expires
                <input
                  type="date"
                  disabled={busy}
                  value={vExpires}
                  onChange={(e) => setVExpires(e.target.value)}
                />
              </label>
              <div className="field-pair">
                <label className="field">
                  Total uses
                  <input
                    type="number"
                    min={1}
                    disabled={busy}
                    value={vMaxUses}
                    placeholder="Unlimited"
                    onChange={(e) => setVMaxUses(e.target.value)}
                  />
                </label>
                <label className="field">
                  Uses per person
                  <input
                    type="number"
                    min={1}
                    disabled={busy}
                    value={vMaxPerClient}
                    placeholder="Unlimited"
                    onChange={(e) => setVMaxPerClient(e.target.value)}
                  />
                </label>
              </div>
              <label className="field">
                Note
                <input
                  type="text"
                  maxLength={500}
                  disabled={busy}
                  value={vNote}
                  placeholder="Optional"
                  onChange={(e) => setVNote(e.target.value)}
                />
              </label>
              {editingCode && (
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={vActive}
                    disabled={busy}
                    onChange={(e) => setVActive(e.target.checked)}
                  />
                  <span>Active</span>
                </label>
              )}
              <button className="primary" disabled={busy}>
                {busy
                  ? "Saving…"
                  : editingCode
                    ? "Save voucher"
                    : "Create voucher"}
                {editingCode ? <Check size={18} /> : <Plus size={18} />}
              </button>
            </form>
            <div className="available-list">
              <h3>
                Vouchers <span>{data.vouchers.length}</span>
              </h3>
              {data.vouchers.length ? (
                data.vouchers.map((v) => {
                  const used = voucherUses.get(v.code) || 0;
                  const expired = Boolean(
                    v.expires_at &&
                      new Date(v.expires_at).getTime() <= Date.now(),
                  );
                  const exhausted = v.max_uses !== null && used >= v.max_uses;
                  const status = !v.active
                    ? "Paused"
                    : expired
                      ? "Expired"
                      : exhausted
                        ? "Used up"
                        : "Active";
                  const statusClass =
                    status === "Active" ? "status-active" : "status-inactive";
                  return (
                    <div className="voucher-row" key={v.code}>
                      <div className="voucher-row-top">
                        <CopyContact value={v.code} label="voucher code">
                          <Tag size={15} />
                        </CopyContact>
                        <span className={`voucher-status ${statusClass}`}>
                          {status}
                        </span>
                      </div>
                      <div className="voucher-meta">
                        <span>{v.percent_off}% off</span>
                        {v.treatment && (
                          <span>{treatments[v.treatment].name} only</span>
                        )}
                        <span>
                          {v.max_uses !== null
                            ? `${used} / ${v.max_uses} uses`
                            : `${used} ${used === 1 ? "use" : "uses"}`}
                        </span>
                        {v.max_uses_per_client !== null && (
                          <span>{v.max_uses_per_client} per person</span>
                        )}
                        {v.expires_at && (
                          <span>
                            Expires {shortDate(new Date(new Date(v.expires_at).getTime() - 1000).toISOString())}
                          </span>
                        )}
                      </div>
                      {v.note && <p className="voucher-note">{v.note}</p>}
                      <div className="voucher-actions">
                        <button
                          type="button"
                          className="text-button small"
                          disabled={busy}
                          onClick={() => void toggleVoucherActive(v)}
                        >
                          {v.active ? "Pause" : "Activate"}
                        </button>
                        <button
                          type="button"
                          className="text-button small"
                          disabled={busy}
                          onClick={() => startEditVoucher(v)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="text-button small danger"
                          disabled={busy}
                          onClick={() => setRemovingVoucher(v)}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <Empty label="No vouchers." />
              )}
            </div>
          </div>
        )}
      </section>
      {(selected || selectedClient) && (
        <ClientPanel
          key={selected?.id || selectedClient?.id}
          appointment={selected}
          client={selected?.clients || selectedClient!}
          history={data.appointments.filter(
            (a) => a.client_id === (selected?.client_id || selectedClient?.id),
          )}
          onClose={() => {
            setSelected(null);
            setSelectedClient(null);
          }}
          onSaved={refresh}
          onWarning={setError}
          onSelect={(a) => {
            setSelectedClient(null);
            setSelected(a);
          }}
        />
      )}
      {editNotice && (
        <div
          className="modal-backdrop"
          onPointerDown={(e) => {
            noticeBackdropDown.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (
              noticeBackdropDown.current &&
              e.target === e.currentTarget &&
              !busy
            ) {
              setEditNotice(null);
            }
            noticeBackdropDown.current = false;
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notice-title"
          >
            <h2 id="notice-title">Edit minimum notice</h2>
            <p>
              {dateLabel(editNotice.starts_at)} at{" "}
              {timeLabel(editNotice.starts_at)}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void confirmNotice();
              }}
            >
              <label className="field">
                Minimum notice (days)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_NOTICE_DAYS}
                  step={1}
                  placeholder="None"
                  value={editNoticeDays}
                  onChange={(e) => setEditNoticeDays(e.target.value)}
                />
              </label>
              {editNotice.series_id && (
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={editNoticeSeries}
                    onChange={(e) => setEditNoticeSeries(e.target.checked)}
                  />
                  <span>Also change later slots in this series.</span>
                </label>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  data-dialog-close
                  className="secondary"
                  onClick={() => setEditNotice(null)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {remove && (
        <div
          className="modal-backdrop"
          onPointerDown={(e) => {
            removeBackdropDown.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (
              removeBackdropDown.current &&
              e.target === e.currentTarget &&
              !busy
            ) {
              setRemove(null);
            }
            removeBackdropDown.current = false;
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-title"
          >
            <h2 id="remove-title">Remove this available time?</h2>
            <p>
              {dateLabel(remove.starts_at)} at {timeLabel(remove.starts_at)}
            </p>
            {remove.series_id && (
              <label className="consent">
                <input
                  type="checkbox"
                  checked={removeSeries}
                  onChange={(e) => setRemoveSeries(e.target.checked)}
                />
                <span>Also remove later slots in this series.</span>
              </label>
            )}
            <div className="modal-actions">
              <button
                data-dialog-close
                className="secondary"
                onClick={() => setRemove(null)}
                disabled={busy}
              >
                Keep slot
              </button>
              <button
                className="primary"
                onClick={() => void confirmRemove()}
                disabled={busy}
              >
                Remove
              </button>
            </div>
          </section>
        </div>
      )}
      {removingVoucher && (
        <div
          className="modal-backdrop"
          onPointerDown={(e) => {
            voucherBackdropDown.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (
              voucherBackdropDown.current &&
              e.target === e.currentTarget &&
              !busy
            ) {
              setRemovingVoucher(null);
            }
            voucherBackdropDown.current = false;
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-voucher-title"
          >
            <h2 id="remove-voucher-title">Delete {removingVoucher.code}?</h2>
            <p>
              Past bookings that used this voucher will stay unchanged.
            </p>
            <div className="modal-actions">
              <button
                data-dialog-close
                className="secondary"
                onClick={() => setRemovingVoucher(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                className="primary danger-button"
                onClick={() => void confirmDeleteVoucher()}
                disabled={busy}
              >
                Delete voucher
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div className="empty-state">
      <CalendarDays size={28} />
      <p>{label}</p>
    </div>
  );
}

function ClientPanel({
  appointment,
  client,
  history,
  onClose,
  onSaved,
  onWarning,
  onSelect,
}: {
  appointment: Appointment | null;
  client: Client;
  history: Appointment[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onWarning: (message: string) => void;
  onSelect: (a: Appointment) => void;
}) {
  const [session, setSession] = useState(appointment?.session_notes || "");
  const [notes, setNotes] = useState(client.private_notes);
  const [savedSession, setSavedSession] = useState(session);
  const [savedNotes, setSavedNotes] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [ignoreNotice, setIgnoreNotice] = useState(false);
  const [deletingClient, setDeletingClient] = useState(false);
  const [reopenDeletedSlots, setReopenDeletedSlots] = useState(false);
  const [discard, setDiscard] = useState(false);
  const backdropDown = useRef(false);
  const dirty = session !== savedSession || notes !== savedNotes;

  const upcomingConfirmedCount = history.filter(
    (a) =>
      a.status === "confirmed" &&
      new Date(a.slots.starts_at).getTime() > Date.now(),
  ).length;

  function requestClose() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else onClose();
  }

  async function save() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await saveNotes(client.id, notes, "client");
      setSavedNotes(notes);
      if (appointment) {
        await saveNotes(appointment.id, session, "session");
        setSavedSession(session);
      }
      await onSaved();
      setNotice("Notes saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (!appointment) return;
    setBusy(true);
    setError("");
    try {
      await cancelAppointment(
        appointment.id,
        reopen,
        reopen && noticeBlocksReopen && ignoreNotice,
      );
      const cleaned = await cleanupCalendar({ appointmentId: appointment.id });
      await onSaved();
      if (!cleaned) onWarning(CALENDAR_WARNING);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmDeleteClient() {
    setBusy(true);
    setError("");
    try {
      // Before deleting: the clean-up finds the events through the appointments.
      const cleaned = await cleanupCalendar({ clientId: client.id });
      await deleteClient(client.id, reopenDeletedSlots);
      await onSaved();
      if (!cleaned) onWarning(CALENDAR_WARNING);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);

  // A reopened slot would stay hidden from clients because of its notice period.
  const noticeBlocksReopen = Boolean(
    appointment &&
      new Date(appointment.slots.starts_at).getTime() > Date.now() &&
      isPastNotice(appointment.slots),
  );

  const calendarUrl = appointment
    ? googleCalendar(
        {
          reference: appointment.reference,
          treatment: appointment.treatment,
          price: appointment.price,
          starts_at: appointment.slots.starts_at,
          ends_at: appointment.slots.ends_at,
          discount_code: appointment.discount_code,
          discount_percent: appointment.discount_percent,
        },
        { clientName: client.name },
      )
    : "";

  return (
    <div
      className="modal-backdrop drawer-backdrop"
      onPointerDown={(e) => {
        backdropDown.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDown.current && e.target === e.currentTarget) {
          requestClose();
        }
        backdropDown.current = false;
      }}
    >
      <aside
        className="client-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-name"
      >
        <div className="drawer-header">
          <span className="eyebrow">
            {appointment ? "APPOINTMENT & CLIENT" : "CLIENT PROFILE"}
          </span>
          <button
            className="icon-button"
            aria-label="Close client details"
            disabled={busy}
            onClick={requestClose}
          >
            <X size={22} />
          </button>
        </div>
        <h2 id="client-name">{client.name}</h2>
        <div className="client-contact">
          <CopyContact value={client.phone} label="phone number">
            <Phone size={16} />
          </CopyContact>
          <CopyContact value={client.email} label="email address">
            <Mail size={16} />
          </CopyContact>
        </div>
        {appointment && (
          <>
            <div className="drawer-summary">
              <strong>
                {treatments[appointment.treatment].name} · ${appointment.price}
              </strong>
              {appointment.discount_code && (
                <span>
                  {appointment.discount_code} · {appointment.discount_percent}%
                  off
                </span>
              )}
              <span>{dateLabel(appointment.slots.starts_at)}</span>
              <span>
                {timeLabel(appointment.slots.starts_at)} –{" "}
                {timeLabel(appointment.slots.ends_at)} · Melbourne
              </span>
              <small>
                {appointment.reference} · {appointment.status}
              </small>
              {appointment.status !== "cancelled" && (
                <a
                  className="secondary compact drawer-calendar-btn"
                  href={calendarUrl}
                  target="_blank"
                  rel="noopener"
                >
                  <CalendarDays size={15} />
                  Add to Google Calendar
                  <MoveUpRight size={14} />
                </a>
              )}
            </div>
            <section className="intake">
              <h3>Booking notes</h3>
              {appointment.body_parts && (
                <p>
                  <strong>Focus areas</strong>
                  {appointment.body_parts}
                </p>
              )}
              <p>
                <strong>Notes</strong>
                {appointment.intake_notes || "None"}
              </p>
            </section>
            <label className="field">
              Session notes
              <textarea
                rows={5}
                maxLength={20000}
                value={session}
                onChange={(e) => {
                  setSession(e.target.value);
                  setNotice("");
                }}
              />
            </label>
          </>
        )}
        <label className="field">
          Client notes
          <textarea
            rows={4}
            maxLength={20000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setNotice("");
            }}
          />
        </label>
        {notice && (
          <p className="saved-message" role="status">
            <Check size={15} />
            {notice}
          </p>
        )}
        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}
        <button
          className="primary"
          disabled={busy || !dirty}
          onClick={() => void save()}
        >
          {busy ? "Saving…" : "Save notes"}
          <LockKeyhole size={16} />
        </button>
        <section className="client-history">
          <h3>Appointment history</h3>
          {history.length ? (
            [...history]
              .sort((a, b) =>
                b.slots.starts_at.localeCompare(a.slots.starts_at),
              )
              .map((a) => (
                <button
                  disabled={dirty || busy}
                  key={a.id}
                  className={appointment?.id === a.id ? "active" : ""}
                  onClick={() => onSelect(a)}
                >
                  <span>
                    {shortDate(a.slots.starts_at)}
                    <small>
                      {treatments[a.treatment].name} · {a.status}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))
          ) : (
            <p className="small muted">No appointments.</p>
          )}
          {dirty && (
            <p className="small muted">Save notes before switching.</p>
          )}
        </section>
        {appointment?.status === "confirmed" &&
          new Date(appointment.slots.ends_at).getTime() > Date.now() && (
            <div className="cancel-area">
              {!cancelling ? (
                <button
                  className="text-button danger"
                  disabled={dirty || busy}
                  onClick={() => {
                    setCancelling(true);
                    setDeletingClient(false);
                    setReopen(false);
                    setIgnoreNotice(false);
                  }}
                >
                  Cancel appointment
                </button>
              ) : (
                <>
                  <h3>Cancel this appointment?</h3>
                  <p className="small">No email is sent to the client.</p>
                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={reopen}
                      onChange={(e) => {
                        setReopen(e.target.checked);
                        setIgnoreNotice(false);
                      }}
                    />
                    <span>Reopen this time slot</span>
                  </label>
                  {reopen && noticeBlocksReopen && (
                    <label className="consent">
                      <input
                        type="checkbox"
                        checked={ignoreNotice}
                        onChange={(e) => setIgnoreNotice(e.target.checked)}
                      />
                      <span>
                        Ignore {appointment.slots.notice_days}-day notice
                      </span>
                    </label>
                  )}
                  <div className="modal-actions">
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => setCancelling(false)}
                    >
                      Keep booking
                    </button>
                    <button
                      className="primary danger-button"
                      disabled={busy}
                      onClick={() => void cancel()}
                    >
                      Cancel booking
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        <div className="cancel-area">
          {!deletingClient ? (
            <button
              className="text-button danger"
              disabled={dirty || busy}
              onClick={() => {
                setDeletingClient(true);
                setCancelling(false);
              }}
            >
              Delete client profile
            </button>
          ) : (
            <>
              <h3>Delete {client.name}?</h3>
              <p className="small">
                {history.length
                  ? `This permanently deletes this client and their ${history.length} ${history.length === 1 ? "appointment" : "appointments"}.`
                  : "This permanently deletes this client profile."}
              </p>
              {upcomingConfirmedCount > 0 && (
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={reopenDeletedSlots}
                    onChange={(e) => setReopenDeletedSlots(e.target.checked)}
                  />
                  <span>
                    Reopen {upcomingConfirmedCount} upcoming booked{" "}
                    {upcomingConfirmedCount === 1 ? "slot" : "slots"}
                  </span>
                </label>
              )}
              <div className="modal-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setDeletingClient(false)}
                >
                  Cancel
                </button>
                <button
                  className="primary danger-button"
                  disabled={busy}
                  onClick={() => void confirmDeleteClient()}
                >
                  Delete client
                </button>
              </div>
            </>
          )}
        </div>
        {discard && (
          <div className="discard-notice" role="alert">
            <strong>You have unsaved notes.</strong>
            <div className="modal-actions">
              <button className="secondary" onClick={() => setDiscard(false)}>
                Keep editing
              </button>
              <button className="secondary danger" onClick={onClose}>
                Discard changes
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
