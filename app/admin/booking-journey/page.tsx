"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, CalendarClock, CheckCircle2, Clock3, CreditCard,
  RefreshCw, Search, XCircle, AlertTriangle, CalendarDays,
  ArrowRight, Filter, CircleDot
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Booking = {
  id: string;
  booking_reference?: string | null;
  created_at: string;
  booking_date?: string | null;
  booking_time?: string | null;
  status?: string | null;
  bride_id?: string | null;
  mua_id?: string | null;
  service_id?: string | null;
  total_price?: number | null;
  payment_method?: string | null;
  payment_status?: string | null;
  payment_proof_status?: string | null;
  card_paid_at?: string | null;
  wallet_charged_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
};

type AuditLog = {
  id: number;
  record_id: string | null;
  action: string;
  changed_fields: Record<string, { before?: unknown; after?: unknown }> | null;
  created_at: string;
  actor_id?: string | null;
};

type Person = { id: string; first_name?: string | null; last_name?: string | null };
type Service = { id: string; name?: string | null };

type JourneyEvent = {
  id: string;
  at: string;
  label: string;
  detail: string;
  kind: "created" | "status" | "payment" | "other";
};

const money = (value: number) =>
  new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(value);

const dateLabel = (value?: string | null) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  }).format(date);
};

const statusText = (value?: string | null) =>
  (value || "pending").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function stageFor(booking: Booking) {
  const status = (booking.status || "pending").toLowerCase();
  if (status.startsWith("cancelled")) return "cancelled";
  if (status === "disputed") return "disputed";
  if (status === "completed") return "completed";
  if (status === "confirmed") return "confirmed";
  if (
    status === "confirmed_payment_pending" ||
    booking.payment_proof_status === "pending_review" ||
    booking.payment_proof_status === "rejected"
  ) return "payment";
  return "pending";
}

function getStageLabel(stage: string) {
  return ({
    pending: "New request",
    payment: "Awaiting payment",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Canceled",
    disputed: "Disputed",
  } as Record<string, string>)[stage] || "Other";
}

function getFieldChange(log: AuditLog, field: string) {
  return log.changed_fields?.[field];
}

function getJourneyEvents(booking: Booking, logs: AuditLog[]): JourneyEvent[] {
  const events: JourneyEvent[] = [{
    id: `created-${booking.id}`,
    at: booking.created_at,
    label: "Booking created",
    detail: "The booking request entered Beaura.",
    kind: "created",
  }];

  for (const log of logs) {
    const changes = log.changed_fields || {};
    const status = getFieldChange(log, "status");
    const proof = getFieldChange(log, "payment_proof_status");
    const paymentStatus = getFieldChange(log, "payment_status");
    const cardPaid = getFieldChange(log, "card_paid");
    const walletCharged = getFieldChange(log, "wallet_charged");

    if (status && status.before !== status.after) {
      events.push({
        id: `status-${log.id}`,
        at: log.created_at,
        label: `Status: ${statusText(String(status.after ?? "unknown"))}`,
        detail: `${statusText(String(status.before ?? "not set"))} → ${statusText(String(status.after ?? "not set"))}`,
        kind: "status",
      });
    }
    if (proof && proof.before !== proof.after) {
      events.push({
        id: `proof-${log.id}`,
        at: log.created_at,
        label: "Payment proof updated",
        detail: `${statusText(String(proof.before ?? "not set"))} → ${statusText(String(proof.after ?? "not set"))}`,
        kind: "payment",
      });
    }
    if (paymentStatus && paymentStatus.before !== paymentStatus.after) {
      events.push({
        id: `payment-status-${log.id}`,
        at: log.created_at,
        label: "Payment status updated",
        detail: `${statusText(String(paymentStatus.before ?? "not set"))} → ${statusText(String(paymentStatus.after ?? "not set"))}`,
        kind: "payment",
      });
    }
    if (cardPaid && cardPaid.before !== cardPaid.after && cardPaid.after === true) {
      events.push({
        id: `card-${log.id}`, at: log.created_at, label: "Card payment recorded",
        detail: "Card payment marked as received.", kind: "payment",
      });
    }
    if (walletCharged && walletCharged.before !== walletCharged.after && walletCharged.after === true) {
      events.push({
        id: `wallet-${log.id}`, at: log.created_at, label: "Wallet payment recorded",
        detail: "Wallet charge marked as completed.", kind: "payment",
      });
    }
  }

  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

function durationLabel(milliseconds: number) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "—";
  const hours = Math.floor(milliseconds / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(1, Math.floor(milliseconds / 60_000))}m`;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function Metric({
  label, value, detail, icon: Icon
}: { label: string; value: string | number; detail: string; icon: React.ElementType }) {
  return (
    <article className="rounded-2xl border border-[#eadfe5] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-[0.13em] text-[#887b86]">{label}</p>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f8eff4] text-[#9c6683]"><Icon size={17} /></span>
      </div>
      <p className="mt-3 text-3xl font-light tracking-tight text-[#2b202a]">{value}</p>
      <p className="mt-2 text-xs leading-5 text-[#968995]">{detail}</p>
    </article>
  );
}

export default function AdminBookingJourneyPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [brides, setBrides] = useState<Person[]>([]);
  const [muas, setMuas] = useState<Person[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [auditWarning, setAuditWarning] = useState<string | null>(null);
  const [period, setPeriod] = useState("90");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuditWarning(null);

    const [bookingResult, logResult] = await Promise.all([
      supabase.from("bookings").select("*").order("created_at", { ascending: false }).limit(5000),
      supabase.from("admin_audit_logs")
        .select("id, record_id, action, changed_fields, created_at, actor_id")
        .eq("table_name", "bookings")
        .order("created_at", { ascending: true })
        .limit(20000),
    ]);

    if (bookingResult.error) {
      setError(bookingResult.error.message);
      setLoading(false);
      return;
    }

    const rows = (bookingResult.data || []) as Booking[];
    setBookings(rows);
    if (logResult.error) {
      setAuditWarning("Booking audit history is unavailable. Current booking totals will still load, but historical stage timings and change timelines cannot be shown until the admin audit log is accessible.");
      setLogs([]);
    } else {
      setLogs((logResult.data || []) as AuditLog[]);
    }

    const brideIds = [...new Set(rows.map(row => row.bride_id).filter(Boolean))] as string[];
    const muaIds = [...new Set(rows.map(row => row.mua_id).filter(Boolean))] as string[];
    const serviceIds = [...new Set(rows.map(row => row.service_id).filter(Boolean))] as string[];

    const [brideResult, muaResult, serviceResult] = await Promise.all([
      brideIds.length ? supabase.from("bride_profiles").select("id, first_name, last_name").in("id", brideIds) : Promise.resolve({ data: [] as Person[] }),
      muaIds.length ? supabase.from("mua_profiles").select("id, first_name, last_name").in("id", muaIds) : Promise.resolve({ data: [] as Person[] }),
      serviceIds.length ? supabase.from("mua_services").select("id, name").in("id", serviceIds) : Promise.resolve({ data: [] as Service[] }),
    ]);
    setBrides((brideResult.data || []) as Person[]);
    setMuas((muaResult.data || []) as Person[]);
    setServices((serviceResult.data || []) as Service[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase.channel("admin-booking-journey")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "admin_audit_logs" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const logsByBooking = useMemo(() => {
    const grouped = new Map<string, AuditLog[]>();
    for (const log of logs) {
      if (!log.record_id) continue;
      const list = grouped.get(log.record_id) || [];
      list.push(log);
      grouped.set(log.record_id, list);
    }
    return grouped;
  }, [logs]);

  const periodStart = useMemo(() => {
    if (period === "all") return null;
    const days = Number(period);
    const date = new Date();
    date.setDate(date.getDate() - days);
    return date;
  }, [period]);

  const scopedBookings = useMemo(() => bookings.filter(booking =>
    !periodStart || new Date(booking.created_at) >= periodStart
  ), [bookings, periodStart]);

  const journey = useMemo(() => {
    const counts = { pending: 0, payment: 0, confirmed: 0, completed: 0, cancelled: 0, disputed: 0 };
    const confirmationDurations: number[] = [];
    const completionDurations: number[] = [];
    const cancellationReasons = new Map<string, number>();
    const serviceCounts = new Map<string, number>();
    const artistCounts = new Map<string, number>();
    const dailyCounts = new Map<string, number>();

    for (const booking of scopedBookings) {
      const stage = stageFor(booking);
      counts[stage as keyof typeof counts] += 1;
      if (stage === "cancelled") {
        const reason = (booking.cancellation_reason || "Reason not recorded").trim() || "Reason not recorded";
        cancellationReasons.set(reason, (cancellationReasons.get(reason) || 0) + 1);
      }
      const serviceName = services.find(item => item.id === booking.service_id)?.name || "Unspecified service";
      const artistName = muas.find(item => item.id === booking.mua_id)
        ? [muas.find(item => item.id === booking.mua_id)?.first_name, muas.find(item => item.id === booking.mua_id)?.last_name].filter(Boolean).join(" ")
        : "Artist not found";
      serviceCounts.set(serviceName, (serviceCounts.get(serviceName) || 0) + 1);
      artistCounts.set(artistName, (artistCounts.get(artistName) || 0) + 1);
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(booking.created_at));
      dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);

      const events = getJourneyEvents(booking, logsByBooking.get(booking.id) || []);
      const confirmedEvent = events.find(event => event.kind === "status" && /→ Confirmed$/i.test(event.detail));
      const completedEvent = events.find(event => event.kind === "status" && /→ Completed$/i.test(event.detail));
      if (confirmedEvent) confirmationDurations.push(new Date(confirmedEvent.at).getTime() - new Date(booking.created_at).getTime());
      if (confirmedEvent && completedEvent && new Date(completedEvent.at) >= new Date(confirmedEvent.at)) {
        completionDurations.push(new Date(completedEvent.at).getTime() - new Date(confirmedEvent.at).getTime());
      }
    }

    const total = scopedBookings.length;
    const canceledRate = total ? counts.cancelled / total * 100 : 0;
    const confirmedOrCompleted = counts.confirmed + counts.completed;
    const confirmationRate = total ? confirmedOrCompleted / total * 100 : 0;
    const completionRate = confirmedOrCompleted ? counts.completed / confirmedOrCompleted * 100 : 0;
    const sortedDays = [...dailyCounts.entries()].sort((a,b) => a[0].localeCompare(b[0]));
    const reasons = [...cancellationReasons.entries()].sort((a,b) => b[1]-a[1]).slice(0,5);
    const servicesTop = [...serviceCounts.entries()].sort((a,b) => b[1]-a[1]).slice(0,5);
    const artistsTop = [...artistCounts.entries()].sort((a,b) => b[1]-a[1]).slice(0,5);
    return {
      counts, total, canceledRate, confirmationRate, completionRate,
      avgToConfirm: average(confirmationDurations),
      avgToComplete: average(completionDurations),
      measuredConfirmations: confirmationDurations.length,
      measuredCompletions: completionDurations.length,
      reasons, servicesTop, artistsTop, sortedDays,
    };
  }, [scopedBookings, logsByBooking, services, muas]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedBookings.filter(booking => {
      const stage = stageFor(booking);
      if (stageFilter !== "all" && stage !== stageFilter) return false;
      if (!q) return true;
      const bride = brides.find(person => person.id === booking.bride_id);
      const mua = muas.find(person => person.id === booking.mua_id);
      const service = services.find(item => item.id === booking.service_id);
      const text = [
        booking.booking_reference, booking.id, bride?.first_name, bride?.last_name,
        mua?.first_name, mua?.last_name, service?.name, booking.status,
      ].filter(Boolean).join(" ").toLowerCase();
      return text.includes(q);
    });
  }, [scopedBookings, search, stageFilter, brides, muas, services]);

  const selectedBooking = filteredBookings.find(booking => booking.id === selectedId)
    || scopedBookings.find(booking => booking.id === selectedId)
    || null;
  const selectedEvents = selectedBooking
    ? getJourneyEvents(selectedBooking, logsByBooking.get(selectedBooking.id) || [])
    : [];

  const maxDaily = Math.max(1, ...journey.sortedDays.map(([, count]) => count));
  const maxReason = Math.max(1, ...journey.reasons.map(([, count]) => count));
  const maxService = Math.max(1, ...journey.servicesTop.map(([, count]) => count));
  const maxArtist = Math.max(1, ...journey.artistsTop.map(([, count]) => count));

  return (
    <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
      <header className="rounded-[2rem] border border-[#eadfe5] bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a36f8c]">Beaura · Operations intelligence</p>
            <h1 className="mt-3 text-4xl font-light tracking-[-0.07em] sm:text-5xl">Booking journey</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#756975]">See how bookings move through Beaura, where they get stuck, how quickly they progress and which services or artists drive activity.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={period} onChange={event => setPeriod(event.target.value)} className="h-11 rounded-full border border-[#eadfe5] bg-white px-4 text-sm outline-none">
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
              <option value="all">All time</option>
            </select>
            <button onClick={() => void load()} disabled={loading} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2b202a] px-5 text-sm text-white disabled:opacity-60"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/>Refresh</button>
          </div>
        </div>
      </header>

      {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Could not load booking journey: {error}</div>}
      {auditWarning && <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{auditWarning}</div>}

      {loading ? <div className="rounded-2xl border border-[#eadfe5] bg-white p-10 text-sm text-[#756975]">Loading booking journey…</div> : !error && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Bookings created" value={journey.total.toLocaleString("en-EG")} detail="Based on booking creation date" icon={CalendarDays}/>
          <Metric label="Confirmation rate" value={`${journey.confirmationRate.toFixed(1)}%`} detail={`${journey.counts.confirmed + journey.counts.completed} confirmed or completed`} icon={CheckCircle2}/>
          <Metric label="Cancellation rate" value={`${journey.canceledRate.toFixed(1)}%`} detail={`${journey.counts.cancelled} canceled bookings`} icon={XCircle}/>
          <Metric label="Completion rate" value={`${journey.completionRate.toFixed(1)}%`} detail="Completed out of confirmed or completed" icon={Activity}/>
        </section>

        <section className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-[0.17em] text-[#a36f8c]">Live status distribution</p><h2 className="mt-2 text-2xl font-light tracking-tight">Where bookings stand now</h2></div>
            <Link href="/admin/bookings" className="inline-flex items-center gap-2 text-sm text-[#9b6683]">Open bookings <ArrowRight size={15}/></Link>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {([
              ["pending", "New requests", Clock3, "Awaiting artist action"],
              ["payment", "Awaiting payment", CreditCard, "Payment or proof needs attention"],
              ["confirmed", "Confirmed", CalendarClock, "Ready for the appointment"],
              ["completed", "Completed", CheckCircle2, "Service marked complete"],
              ["cancelled", "Canceled", XCircle, "Booking ended before completion"],
              ["disputed", "Disputed", AlertTriangle, "Needs resolution"],
            ] as const).map(([key, label, Icon, detail]) => (
              <button key={key} onClick={() => setStageFilter(stageFilter === key ? "all" : key)} className={`rounded-2xl border p-4 text-left transition ${stageFilter === key ? "border-[#b98aa3] bg-[#fff7fb]" : "border-[#eee5ec] bg-[#fffdfd] hover:border-[#d9bfd0]"}`}>
                <div className="flex items-center justify-between"><span className="text-xs uppercase tracking-[0.13em] text-[#887b86]">{label}</span><Icon size={17} className="text-[#a16c8a]"/></div>
                <p className="mt-3 text-3xl font-light">{journey.counts[key]}</p>
                <p className="mt-1 text-xs text-[#968995]">{detail}</p>
              </button>
            ))}
          </div>
          <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-[#f1ebef]">
            {(["pending","payment","confirmed","completed","cancelled","disputed"] as const).map(key => (
              <div key={key} title={`${getStageLabel(key)}: ${journey.counts[key]}`} style={{ width: journey.total ? `${journey.counts[key] / journey.total * 100}%` : "0%" }} className={`h-full ${({pending:"bg-[#c8b6c2]",payment:"bg-[#e7bd8b]",confirmed:"bg-[#a88bc0]",completed:"bg-[#86ad9a]",cancelled:"bg-[#d68f9a]",disputed:"bg-[#9b7b7b]"} as Record<string,string>)[key]}`}/>
            ))}
          </div>
          <p className="mt-2 text-xs text-[#968995]">Each booking is counted once, using its current status. The date filter is based on when the booking was created.</p>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2"><Clock3 size={17} className="text-[#a16c8a]"/><h2 className="text-xl font-light">Time to move forward</h2></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#fff8fb] p-4"><p className="text-xs text-[#887b86]">Booking → confirmed</p><p className="mt-2 text-2xl font-light">{journey.avgToConfirm === null ? "Not enough history" : durationLabel(journey.avgToConfirm)}</p><p className="mt-1 text-xs text-[#968995]">Measured from {journey.measuredConfirmations} recorded confirmations</p></div>
              <div className="rounded-2xl bg-[#f8f5fb] p-4"><p className="text-xs text-[#887b86]">Confirmed → completed</p><p className="mt-2 text-2xl font-light">{journey.avgToComplete === null ? "Not enough history" : durationLabel(journey.avgToComplete)}</p><p className="mt-1 text-xs text-[#968995]">Measured from {journey.measuredCompletions} recorded completions</p></div>
            </div>
            <p className="mt-4 text-xs leading-5 text-[#968995]">These averages use recorded booking status changes only. Older transitions that were not logged are excluded rather than estimated.</p>
          </div>
          <div className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2"><Activity size={17} className="text-[#a16c8a]"/><h2 className="text-xl font-light">Booking creation trend</h2></div>
            {journey.sortedDays.length ? <div className="mt-5 flex h-36 items-end gap-1 overflow-x-auto pb-1">{journey.sortedDays.slice(-30).map(([day,count]) => <div key={day} title={`${day}: ${count}`} className="flex min-w-2 flex-1 flex-col items-center justify-end gap-1"><div className="w-full rounded-t bg-[#bd91a9]" style={{height:`${Math.max(4,count/maxDaily*112)}px`}}/><span className="text-[9px] text-[#968995]">{day.slice(8)}</span></div>)}</div> : <p className="mt-6 text-sm text-[#968995]">No bookings in this period.</p>}
            <p className="mt-3 text-xs text-[#968995]">Daily booking requests · latest 30 active dates shown</p>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
            <h2 className="text-lg font-medium">Cancellation reasons</h2>
            {journey.reasons.length ? <div className="mt-4 space-y-3">{journey.reasons.map(([label,count]) => <div key={label}><div className="flex justify-between gap-3 text-xs"><span className="truncate text-[#6f6077]">{label}</span><span className="tabular-nums">{count}</span></div><div className="mt-1 h-2 rounded-full bg-[#f1ebef]"><div className="h-2 rounded-full bg-[#d68f9a]" style={{width:`${count/maxReason*100}%`}}/></div></div>)}</div> : <p className="mt-4 text-sm text-[#968995]">No cancellation reasons recorded in this period.</p>}
          </div>
          <div className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
            <h2 className="text-lg font-medium">Top services</h2>
            {journey.servicesTop.length ? <div className="mt-4 space-y-3">{journey.servicesTop.map(([label,count]) => <div key={label}><div className="flex justify-between gap-3 text-xs"><span className="truncate text-[#6f6077]">{label}</span><span>{count}</span></div><div className="mt-1 h-2 rounded-full bg-[#f1ebef]"><div className="h-2 rounded-full bg-[#ad8bc0]" style={{width:`${count/maxService*100}%`}}/></div></div>)}</div> : <p className="mt-4 text-sm text-[#968995]">No service data available.</p>}
          </div>
          <div className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
            <h2 className="text-lg font-medium">Top makeup artists</h2>
            {journey.artistsTop.length ? <div className="mt-4 space-y-3">{journey.artistsTop.map(([label,count]) => <div key={label}><div className="flex justify-between gap-3 text-xs"><span className="truncate text-[#6f6077]">{label}</span><span>{count}</span></div><div className="mt-1 h-2 rounded-full bg-[#f1ebef]"><div className="h-2 rounded-full bg-[#86ad9a]" style={{width:`${count/maxArtist*100}%`}}/></div></div>)}</div> : <p className="mt-4 text-sm text-[#968995]">No artist data available.</p>}
          </div>
        </section>

        <section className="rounded-[2rem] border border-[#eadfe5] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-[0.17em] text-[#a36f8c]">Booking-level detail</p><h2 className="mt-2 text-2xl font-light">Follow an individual booking</h2><p className="mt-1 text-sm text-[#887b86]">Search by reference, bride, makeup artist or service. Select a booking to inspect its recorded timeline.</p></div>
            <div className="flex flex-wrap gap-2">
              <div className="relative"><Search size={15} className="absolute left-3 top-3 text-[#a99ba7]"/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search bookings…" className="h-10 w-full rounded-full border border-[#eadfe5] pl-9 pr-4 text-sm outline-none sm:w-64"/></div>
              <select value={stageFilter} onChange={event => setStageFilter(event.target.value)} className="h-10 rounded-full border border-[#eadfe5] bg-white px-3 text-sm"><option value="all">All stages</option><option value="pending">New request</option><option value="payment">Awaiting payment</option><option value="confirmed">Confirmed</option><option value="completed">Completed</option><option value="cancelled">Canceled</option><option value="disputed">Disputed</option></select>
            </div>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-[#eee5ec] text-xs uppercase tracking-[0.12em] text-[#968995]"><th className="pb-3 pr-4">Booking</th><th className="pb-3 pr-4">Bride</th><th className="pb-3 pr-4">Artist</th><th className="pb-3 pr-4">Service</th><th className="pb-3 pr-4">Created</th><th className="pb-3 pr-4">Current stage</th><th className="pb-3 text-right">Value</th></tr></thead>
              <tbody>{filteredBookings.slice(0,100).map(booking => {
                const bride = brides.find(person => person.id === booking.bride_id);
                const mua = muas.find(person => person.id === booking.mua_id);
                const service = services.find(item => item.id === booking.service_id);
                const stage = stageFor(booking);
                const selected = selectedId === booking.id;
                return <tr key={booking.id} onClick={() => setSelectedId(selected ? null : booking.id)} className={`cursor-pointer border-b border-[#f2edf1] transition hover:bg-[#fff9fc] ${selected ? "bg-[#fff7fb]" : ""}`}>
                  <td className="py-3 pr-4 font-medium text-[#4b3545]">{booking.booking_reference || booking.id.slice(0,8)}</td>
                  <td className="py-3 pr-4">{[bride?.first_name,bride?.last_name].filter(Boolean).join(" ") || "—"}</td>
                  <td className="py-3 pr-4">{[mua?.first_name,mua?.last_name].filter(Boolean).join(" ") || "—"}</td>
                  <td className="py-3 pr-4">{service?.name || "—"}</td>
                  <td className="py-3 pr-4 text-xs text-[#887b86]">{dateLabel(booking.created_at)}</td>
                  <td className="py-3 pr-4"><span className="rounded-full bg-[#f7eff3] px-3 py-1 text-xs">{getStageLabel(stage)}</span></td>
                  <td className="py-3 text-right tabular-nums">{money(Number(booking.total_price || 0))}</td>
                </tr>;
              })}</tbody>
            </table>
            {!filteredBookings.length && <p className="py-10 text-center text-sm text-[#968995]">No bookings match these filters.</p>}
            {filteredBookings.length > 100 && <p className="pt-3 text-xs text-[#968995]">Showing the first 100 matching bookings. Narrow your search to find a specific record.</p>}
          </div>
        </section>

        {selectedBooking && <section className="rounded-[2rem] border border-[#d9bfd0] bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a36f8c]">Booking timeline</p><h2 className="mt-2 text-xl font-medium">{selectedBooking.booking_reference || selectedBooking.id}</h2><p className="mt-1 text-sm text-[#887b86]">Event: {selectedBooking.booking_date || "Date not set"} · {selectedBooking.booking_time || "Time not set"} · {statusText(selectedBooking.status)}</p></div><button onClick={() => setSelectedId(null)} className="grid h-9 w-9 place-items-center rounded-full border border-[#eadfe5]" aria-label="Close timeline"><XCircle size={17}/></button></div>
          <div className="mt-6 space-y-4">{selectedEvents.map((event,index) => <div key={event.id} className="flex gap-3"><div className="flex flex-col items-center"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#f8eff4] text-[#9c6683]"><CircleDot size={15}/></span>{index < selectedEvents.length-1 && <span className="mt-1 min-h-5 w-px flex-1 bg-[#eadfe5]"/>}</div><div className="min-w-0 flex-1 pb-2"><p className="text-sm font-medium">{event.label}</p><p className="mt-1 text-xs text-[#887b86]">{event.detail}</p><p className="mt-1 text-xs text-[#a99ba7]">{dateLabel(event.at)}</p></div></div>)}</div>
          {!logsByBooking.get(selectedBooking.id)?.length && <p className="mt-4 rounded-xl bg-[#fff8fb] p-3 text-xs text-[#887b86]">No status-change audit entries were found for this booking. Only its creation event is shown.</p>}
          <div className="mt-5 flex flex-wrap gap-3 text-xs"><span className="rounded-full bg-[#f8eff4] px-3 py-2">Payment: {statusText(selectedBooking.payment_status || selectedBooking.payment_proof_status || "Not recorded")}</span><span className="rounded-full bg-[#f8eff4] px-3 py-2">Method: {statusText(selectedBooking.payment_method || "Not recorded")}</span><Link href="/admin/bookings" className="rounded-full border border-[#eadfe5] px-3 py-2">Open booking management</Link></div>
        </section>}
      </>}
    </main>
  );
}
