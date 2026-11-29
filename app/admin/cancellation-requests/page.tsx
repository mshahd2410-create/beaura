"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { AlertCircle, CheckCircle2, Clock3, RefreshCw, Search, ShieldCheck, Sparkles, ExternalLink } from "lucide-react";
import { getBookingNumber } from "@/lib/bookingNumber";

type CancellationRequest = {
  id: string;
  booking_id: string;
  requested_by: string;
  requested_by_role: "bride" | "mua" | "admin";
  admin_decision: "cancel_and_refunded" | "cancel_with_no_refund" | null;
  refund_status: string;
  reason: string;
  requested_at: string;
  event_date: string | null;
  days_before_event: number | null;
  refund_eligible: boolean;
  refund_amount: number;
  platform_fee_refund_amount: number;
  mua_repayment_amount: number;
  repayment_deadline: string | null;
  repayment_status: string;
  request_status: string;
};

type Booking = {
  id: string;
  booking_reference?: string | null;
  bride_id: string;
  mua_id: string;
  service_id?: string | null;
  service_name?: string | null;
  location?: string | null;
  booking_date: string | null;
  booking_time: string | null;
  service_price: number | null;
  deposit_amount: number | null;
  travel_fee: number | null;
  status: string;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  cancellation_reason?: string | null;
  refund_processed?: boolean | null;
  refund_amount?: number | null;
};

type BrideProfile = { id: string; first_name: string | null; last_name: string | null; phone: string | null };
type QueueFilter = "all" | "debt" | "decision";

export default function CancellationRequestsPage() {
  const [requests, setRequests] = useState<CancellationRequest[]>([]);
  const [bookings, setBookings] = useState<Record<string, Booking>>({});
  const [directCancellations, setDirectCancellations] = useState<Booking[]>([]);
  const [brides, setBrides] = useState<Record<string, BrideProfile>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: requestError } = await supabase
      .from("booking_cancellation_requests")
      .select("*")
      .order("requested_at", { ascending: true });
    if (requestError) {
      setError(requestError.message);
      setLoading(false);
      return;
    }
    const rows = ((data || []) as CancellationRequest[]).filter((row) => row.request_status !== "closed");
    const ids = [...new Set(rows.map((row) => row.booking_id))];
    const [{ data: bookingRows, error: bookingError }, { data: cancelledRows, error: cancelledError }] = await Promise.all([
      ids.length
        ? supabase
            .from("bookings")
            .select("id, booking_reference, bride_id, mua_id, service_id, location, booking_date, booking_time, service_price, deposit_amount, travel_fee, status")
            .in("id", ids)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("bookings")
        .select("id, booking_reference, bride_id, mua_id, service_id, location, booking_date, booking_time, service_price, deposit_amount, travel_fee, status, cancelled_at, cancelled_by, cancellation_reason, refund_processed, refund_amount")
        .like("status", "cancelled%")
        .order("cancelled_at", { ascending: false }),
    ]);
    if (bookingError || cancelledError) {
      setError(bookingError?.message || cancelledError?.message || "Could not load cancelled bookings.");
      setLoading(false);
      return;
    }
    const requestBookingIds = new Set(ids);
    const directRows = ((cancelledRows || []) as Booking[]).filter((row) => !requestBookingIds.has(row.id));
    const allBookingRows = [...((bookingRows || []) as Booking[]), ...directRows];
    const serviceIds = [...new Set(allBookingRows.map((row) => row.service_id).filter(Boolean))] as string[];
    const { data: serviceRows, error: serviceError } = serviceIds.length
      ? await supabase.from("mua_services").select("id, name").in("id", serviceIds)
      : { data: [], error: null };
    if (serviceError) { setError(serviceError.message); setLoading(false); return; }
    const serviceNames = new Map((serviceRows || []).map((row: any) => [row.id, row.name]));
    const enrichBooking = (row: Booking): Booking => ({ ...row, service_name: row.service_id ? serviceNames.get(row.service_id) || null : null });
    const allBrideIds = [...new Set([
      ...(bookingRows || []).map((row: any) => row.bride_id),
      ...directRows.map((row) => row.bride_id),
    ].filter(Boolean))];
    const { data: brideRows, error: brideError } = allBrideIds.length
      ? await supabase.from("bride_profiles").select("id, first_name, last_name, phone").in("id", allBrideIds)
      : { data: [], error: null };
    if (brideError) {
      setError(brideError.message);
      setLoading(false);
      return;
    }
    setRequests(rows);
    setBookings(Object.fromEntries((bookingRows || []).map((row) => [row.id, enrichBooking(row as Booking)])));
    setDirectCancellations(directRows.map(enrichBooking));
    setBrides(Object.fromEntries(((brideRows || []) as BrideProfile[]).map((row) => [row.id, row])));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel("admin-cancellation-requests")
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_cancellation_requests" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const counts = useMemo(() => ({
    all: requests.length,
    debt: requests.filter((r) => Number(r.mua_repayment_amount || 0) > 0).length,
    decision: requests.filter((r) => r.request_status === "awaiting_admin_decision").length,
  }), [requests]);

  const visibleRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((request) => {
      const booking = bookings[request.booking_id];
      const bride = booking?.bride_id ? brides[booking.bride_id] : undefined;
      const brideName = `${bride?.first_name || ""} ${bride?.last_name || ""}`.trim();
      const matchesSearch = !term || [
        request.booking_id, request.reason, request.requested_by,
        booking?.bride_id, booking?.mua_id, brideName, bride?.phone,
      ].some((value) => String(value || "").toLowerCase().includes(term));
      const matchesFilter =
        filter === "all" ||
        (filter === "debt" && Number(request.mua_repayment_amount || 0) > 0) ||
        (filter === "decision" && request.request_status === "awaiting_admin_decision");
      return matchesSearch && matchesFilter;
    });
  }, [requests, bookings, brides, search, filter]);

  async function decide(request: CancellationRequest, decision: "cancel_and_refunded" | "cancel_with_no_refund") {
    setBusyId(request.id);
    setError(null);
    setMessage(null);
    const { error: decisionError } = await supabase.rpc("admin_decide_booking_cancellation_request", {
      p_request_id: request.id,
      p_decision: decision,
      p_admin_notes: notes[request.id]?.trim() || null,
    });
    if (decisionError) {
      setError(decisionError.message);
    } else {
      setMessage(decision === "cancel_and_refunded"
        ? "Cancellation approved. The refund decision was recorded."
        : "Booking cancelled without a refund.");
      await load();
    }
    setBusyId(null);
  }

  async function markMoneyTransferred(request: CancellationRequest) {
    if (!window.confirm(`Confirm that ${money(request.refund_amount)} has actually been transferred to the bride?`)) return;
    setBusyId(request.id);
    setError(null);
    setMessage(null);
    const { error: transferError } = await supabase.rpc("admin_mark_cancellation_money_transferred", {
      p_request_id: request.id,
      p_admin_notes: notes[request.id]?.trim() || null,
    });
    if (transferError) setError(transferError.message);
    else { setMessage("Refund marked as transferred and recorded as completed."); await load(); }
    setBusyId(null);
  }

  const money = (amount: number | null | undefined) =>
    `EGP ${Number(amount || 0).toLocaleString("en-EG", { maximumFractionDigits: 2 })}`;

  const filters: { id: QueueFilter; label: string; count: number }[] = [
    { id: "all", label: "All requests", count: counts.all },
    { id: "debt", label: "MUA debt created", count: counts.debt },
    { id: "decision", label: "Ready for decision", count: counts.decision },
  ];

  return (
    <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
      <header className="overflow-hidden rounded-[2rem] border border-[#eadfe5] bg-white shadow-sm">
        <div className="flex flex-col gap-5 bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#a36f8c]">Beaura · Admin operations</p>
            <h1 className="mt-3 text-3xl font-light tracking-[-0.06em] sm:text-5xl">Cancellation queue</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#756975]">
              Review cancellation requests and record the bride refund decision. MUA cancellation debts are tracked separately and recovered through future deposit transfers or direct repayment.
            </p>
          </div>
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#eadfe5] bg-white px-5 py-3 text-sm font-medium text-[#4f4050] transition hover:border-[#c9a9ba] disabled:opacity-50 lg:self-auto">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh queue
          </button>
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#f0e7ed] border-t border-[#f0e7ed] sm:grid-cols-4 sm:divide-y-0">
          {[
            { label: "Open requests", value: counts.all, icon: ShieldCheck },
            { label: "MUA debts created", value: counts.debt, icon: Clock3 },
            { label: "Ready for review", value: counts.decision, icon: AlertCircle },
            { label: "Ready for decision", value: counts.decision, icon: CheckCircle2 },
          ].map((item) => {
            const Icon = item.icon;
            return <div key={item.label} className="p-5 sm:px-6"><div className="flex items-center gap-2 text-xs text-[#8b7d89]"><Icon size={15} />{item.label}</div><p className="mt-2 text-3xl font-light tabular-nums text-[#2a2029]">{item.value}</p></div>;
          })}
        </div>
      </header>

      {error && <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}

      <section className="rounded-[1.6rem] border border-[#eadfe5] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a493a1]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order, bride name, phone, ID or reason" className="h-12 w-full rounded-xl border border-[#eee4eb] bg-[#fffafc] pl-11 pr-4 text-sm outline-none transition focus:border-[#c9a9ba]" />
          </div>
          <div className="flex flex-wrap gap-2">
            {filters.map((item) => <button key={item.id} onClick={() => setFilter(item.id)} className={`rounded-full px-4 py-2.5 text-xs font-medium transition ${filter === item.id ? "bg-[#2b202a] text-white" : "border border-[#eee4eb] bg-white text-[#766875] hover:border-[#c9a9ba]"}`}>{item.label} <span className={filter === item.id ? "ml-1 text-white/70" : "ml-1 text-[#a18f9e]"}>{item.count}</span></button>)}
          </div>
        </div>
      </section>

      {!loading && directCancellations.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-medium text-[#332733]">Direct cancellations</h2>
            <p className="mt-1 text-sm text-[#887b86]">Bookings cancelled without a repayment request. These are shown separately and do not automatically require an admin refund decision.</p>
          </div>
          <div className="space-y-3">
            {directCancellations.map((booking) => {
              const bride = brides[booking.bride_id];
              const brideName = `${bride?.first_name || ""} ${bride?.last_name || ""}`.trim() || booking.bride_id;
              return (
                <article key={booking.id} className="rounded-[1.5rem] border border-[#eadfe5] bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#a36f8c]">Cancelled booking · no open request</p>
                      <h3 className="mt-2 text-lg font-medium text-[#2b202a]">Booking #{getBookingNumber(booking.booking_reference)}</h3>
                      <p className="mt-1 text-sm text-[#756975]">Bride: {brideName}</p>
                      <p className="mt-1 text-sm text-[#756975]">Appointment: {booking.booking_date || "Not available"} · {booking.booking_time || "Time not available"}</p>
                      <p className="mt-2 text-sm text-[#756975]">Service: {booking.service_name || "Not recorded"} · {money(booking.service_price)}</p>
                      <p className="mt-1 text-sm text-[#756975]">Location: {booking.location || "Not recorded"}</p>
                      <p className="mt-2 text-sm text-[#756975]">Reason: {booking.cancellation_reason || "No reason recorded"}</p>
                      <p className="mt-1 text-xs text-[#988b96]">Cancelled: {booking.cancelled_at ? new Date(booking.cancelled_at).toLocaleString() : "Timestamp not recorded"}</p>
                      <div className="mt-4"><AlternativeArtistSearch booking={booking} /></div>
                    </div>
                    <div className="rounded-xl bg-[#fff8fb] px-4 py-3 sm:min-w-[180px] sm:text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a08798]">Refund recorded</p>
                      <p className="mt-1 text-lg font-semibold text-[#332733]">{booking.refund_processed ? money(booking.refund_amount) : "No refund recorded"}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {loading ? (
        <div className="rounded-[1.8rem] border border-[#eadfe5] bg-white p-10 text-center text-sm text-[#887b86]">Loading cancellation requests…</div>
      ) : visibleRequests.length === 0 ? (
        <div className="rounded-[1.8rem] border border-dashed border-[#e6d9e2] bg-white p-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#fff4f8] text-[#a36f8c]"><CheckCircle2 size={22} /></div>
          <h2 className="mt-4 text-xl font-medium text-[#332733]">No requests in this view</h2>
          <p className="mt-2 text-sm text-[#887b86]">Try another filter or clear your search.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRequests.map((request) => {
            const booking = bookings[request.booking_id];
            const canDecide = !request.admin_decision && request.request_status === "awaiting_admin_decision";
            const canMarkTransferred = request.admin_decision === "cancel_and_refunded" && request.refund_status === "pending";
            return (
              <article key={request.id} className="overflow-hidden rounded-[1.8rem] border border-[#eadfe5] bg-white shadow-sm">
                <div className="flex flex-col gap-4 border-b border-[#f1e8ee] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#f8eff5] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#976b83]">{request.requested_by_role} request</span>
                      <span className="rounded-full bg-[#f6f3f6] px-3 py-1 text-[11px] font-medium text-[#6e626d]">{request.request_status.replaceAll("_", " ")}</span>
                    </div>
                    <h2 className="mt-3 text-xl font-medium tracking-tight text-[#2b202a]">Booking #{getBookingNumber(booking?.booking_reference)}</h2>
                    <p className="mt-1 text-xs text-[#988b96]">Requested {new Date(request.requested_at).toLocaleString()}</p>
                  </div>
                  <div className="rounded-2xl bg-[#fff8fb] px-5 py-3 sm:min-w-[190px] sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a08798]">MUA debt created</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-[#332733]">{money(request.mua_repayment_amount)}</p>
                  </div>
                </div>

                <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-6">
                  <Info label="Appointment" value={booking?.booking_date ? `${booking.booking_date} ${booking.booking_time || ""}` : request.event_date || "Not available"} />
                  <Info label="Service" value={booking?.service_name || "Not recorded"} />
                  <Info label="Service location" value={booking?.location || "Not recorded"} />
                  <Info label="Bride" value={booking?.bride_id ? (`${brides[booking.bride_id]?.first_name || ""} ${brides[booking.bride_id]?.last_name || ""}`.trim() || booking.bride_id) : "Not available"} />
                  <Info label="Bride phone" value={booking?.bride_id ? brides[booking.bride_id]?.phone || "Not available" : "Not available"} />
                  <Info label="MUA user ID" value={booking?.mua_id || "Not available"} />
                  <Info label="Deposit recorded" value={money(booking?.deposit_amount)} />
                  <Info label="Refund eligible" value={request.refund_eligible ? "Yes" : "No"} />
                  <Info label="Refund amount" value={money(request.refund_amount)} />
                  <Info label="Fee refund" value={money(request.platform_fee_refund_amount)} />
                </div>

                <div className="mx-5 rounded-2xl border border-[#f0e7ed] bg-[#fffafc] p-4 sm:mx-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8e7e8b]">Cancellation details</p>
                  <p className="mt-3 text-sm leading-6 text-[#756975]">{request.reason || "No cancellation reason was provided."}</p>
                  {Number(request.mua_repayment_amount || 0) > 0
                    ? <p className="mt-2 text-sm leading-6 text-[#756975]">A debt has been recorded for the amount transferred to the MUA. It is managed separately in the MUA Debts section.</p>
                    : <p className="mt-2 text-sm leading-6 text-[#756975]">No MUA debt was created for this cancellation.</p>}
                </div>

                <div className="space-y-3 p-5 sm:p-6">
                  {booking && <AlternativeArtistSearch booking={booking} />}
                  <textarea value={notes[request.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))} rows={2} placeholder="Internal admin notes (optional)" className="w-full resize-y rounded-xl border border-[#eee4eb] bg-white p-3 text-sm outline-none transition focus:border-[#c9a9ba]" />
                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                    {!request.admin_decision && <>
                      <button disabled={busyId === request.id || !canDecide} onClick={() => void decide(request, "cancel_and_refunded")} className="rounded-full bg-[#2b202a] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#493747] disabled:cursor-not-allowed disabled:opacity-40">{busyId === request.id ? "Saving…" : "Refund"}</button>
                      <button disabled={busyId === request.id || !canDecide} onClick={() => void decide(request, "cancel_with_no_refund")} className="rounded-full border border-[#e7dce4] px-5 py-3 text-sm font-medium text-[#5f5260] transition hover:bg-[#fff8fb] disabled:cursor-not-allowed disabled:opacity-40">No refund needed</button>
                    </>}
                    {request.admin_decision === "cancel_and_refunded" && request.refund_status === "pending" && <button disabled={busyId === request.id} onClick={() => void markMoneyTransferred(request)} className="rounded-full bg-emerald-700 px-5 py-3 text-sm font-medium text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{busyId === request.id ? "Saving…" : `Money transferred · ${money(request.refund_amount)}`}</button>}
                    {request.refund_status === "refunded" && <span className="inline-flex items-center rounded-full bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">Money transferred</span>}
                    {request.admin_decision === "cancel_with_no_refund" && <span className="inline-flex items-center rounded-full bg-[#f6f3f6] px-4 py-3 text-sm font-medium text-[#6e626d]">No refund needed</span>}
                  </div>
                  {!request.admin_decision && !canDecide && <p className="text-right text-xs text-[#9a8d98]">This request is not yet ready for an admin decision.</p>}
                  {request.admin_decision === "cancel_and_refunded" && request.refund_status === "pending" && <p className="text-right text-xs text-[#8b7d89]">Refund approved. Click “Money transferred” only after you have actually sent the refund.</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl border border-[#f0e7ed] bg-white p-3"><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#a08f9d]">{label}</p><p className="mt-1 break-all text-sm font-medium text-[#413541]">{value}</p></div>;
}


type AlternativeCandidate = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  cities: string[] | null;
  service_price: number;
  phone: string | null;
};

function daysUntilEvent(date: string | null) {
  if (!date) return null;
  const event = new Date(`${date}T00:00:00Z`);
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const today = new Date(`${todayKey}T00:00:00Z`);
  return Math.round((event.getTime() - today.getTime()) / 86400000);
}

function AlternativeArtistSearch({ booking }: { booking: Booking }) {
  const [open, setOpen] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidates, setCandidates] = useState<AlternativeCandidate[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const days = daysUntilEvent(booking.booking_date);
  const eligible = days !== null && days >= 0 && days <= 7;

  async function findCandidates() {
    setOpen(true);
    if (searched) return;
    setLoadingCandidates(true);
    setSearchError(null);
    try {
      if (!eligible) throw new Error(days === null ? "The event date is missing. Check the booking before offering alternatives." : days < 0 ? "The event date has already passed. Alternative booking is not available." : "This event is more than 7 days away. Use the refund-assistance process instead.");
      if (!booking.service_name || !booking.booking_date || !booking.location) {
        throw new Error("This booking is missing its service name, event date, or location. Complete those details before searching.");
      }

      const { data: availableRows, error: availabilityError } = await supabase.rpc("get_available_muas_for_date", { p_date: booking.booking_date });
      if (availabilityError) throw availabilityError;
      const availableIds = (availableRows || []).map((row: any) => row.mua_id).filter((id: string) => id && id !== booking.mua_id);
      if (!availableIds.length) {
        setCandidates([]);
        setSearched(true);
        return;
      }

      const { data: serviceRows, error: servicesError } = await supabase
        .from("mua_services")
        .select("mua_id, name, price")
        .ilike("name", booking.service_name)
        .lte("price", Number(booking.service_price || 0))
        .in("mua_id", availableIds);
      if (servicesError) throw servicesError;

      const matchingMuaIds = [...new Set((serviceRows || []).map((row: any) => row.mua_id))];
      if (!matchingMuaIds.length) {
        setCandidates([]);
        setSearched(true);
        return;
      }

      const [{ data: profiles, error: profilesError }, { data: privateRows, error: privateError }] = await Promise.all([
        supabase.from("mua_profiles").select("id, first_name, last_name, cities").eq("verified", true).eq("status", "active").in("id", matchingMuaIds),
        supabase.from("mua_private").select("id, phone").in("id", matchingMuaIds),
      ]);
      if (profilesError) throw profilesError;
      if (privateError) throw privateError;

      const bookingLocation = booking.location.toLowerCase();
      const contacts = new Map((privateRows || []).map((row: any) => [row.id, row.phone]));
      const results = (profiles || []).flatMap((profile: any) => {
        const cityMatch = (profile.cities || []).some((city: string) => bookingLocation.includes(city.toLowerCase()));
        if (!cityMatch) return [];
        const service = (serviceRows || []).find((row: any) => row.mua_id === profile.id);
        if (!service) return [];
        return [{
          id: profile.id,
          first_name: profile.first_name,
          last_name: profile.last_name,
          cities: profile.cities,
          service_price: Number(service.price),
          phone: contacts.get(profile.id) || null,
        }];
      }).sort((a: AlternativeCandidate, b: AlternativeCandidate) => a.service_price - b.service_price);

      setCandidates(results);
      setSearched(true);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingCandidates(false);
    }
  }

  function whatsapp(phone: string | null) {
    if (!phone) return null;
    let digits = phone.replace(/\\D/g, "");
    if (digits.startsWith("0")) digits = "20" + digits.slice(1);
    if (!digits.startsWith("20")) digits = "20" + digits;
    const text = encodeURIComponent(`Hello! Beaura assistance here. We have a replacement makeup booking request for ${booking.booking_date} in ${booking.location}. Are you available and able to provide ${booking.service_name} for EGP ${booking.service_price} or less? Please confirm your availability and travel details.`);
    return `https://wa.me/${digits}?text=${text}`;
  }

  return (
    <div className="rounded-2xl border border-[#eadfe5] bg-[#fffafc] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#493747]">Alternative artist</p>
          <p className="mt-1 text-xs text-[#887b86]">{eligible ? `Eligible · event in ${days} day${days === 1 ? "" : "s"}` : days !== null && days > 7 ? "More than 7 days away · refund assistance instead" : "Check event date before offering an alternative"}</p>
        </div>
        <button onClick={() => void findCandidates()} disabled={!eligible || loadingCandidates} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2b202a] px-4 py-2.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">
          <Sparkles size={14} /> {loadingCandidates ? "Finding artists…" : "Find alternative artists"}
        </button>
      </div>
      {open && (
        <div className="mt-4 border-t border-[#eee4eb] pt-4">
          {searchError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{searchError}</p>}
          {!searchError && loadingCandidates && <p className="text-sm text-[#756975]">Checking service, price, location and date availability…</p>}
          {!searchError && !loadingCandidates && searched && candidates.length === 0 && <p className="text-sm text-[#756975]">No artists matched all current checks: same service, price no higher than the original, matching city, and date availability. Assistance can widen the search to approved nearby areas and contact artists manually.</p>}
          {!loadingCandidates && candidates.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs text-[#756975]">Suggested matches only. Assistance must contact each artist to confirm availability and travel details. The bride chooses; no replacement is booked automatically.</p>
              {candidates.map((candidate) => {
                const url = whatsapp(candidate.phone);
                return <div key={candidate.id} className="flex flex-col gap-3 rounded-xl border border-[#eee4eb] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="text-sm font-semibold text-[#332733]">{candidate.first_name || ""} {candidate.last_name || ""}</p><p className="mt-1 text-xs text-[#887b86]">EGP {candidate.service_price.toLocaleString("en-EG")} · {(candidate.cities || []).join(", ")}</p></div>
                  {url ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full border border-[#eadfe5] px-4 py-2 text-xs font-medium text-[#5f5260]">Contact on WhatsApp <ExternalLink size={13}/></a> : <span className="text-xs text-[#887b86]">No phone number available</span>}
                </div>;
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
