"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type BookingReschedulePanelProps = {
  booking: {
    id: string;
    bride_id: string;
    mua_id: string;
    status: string;
    booking_date: string | null;
    booking_time: string | null;
  };
  viewerRole: "bride" | "mua";
  onChanged?: () => void | Promise<void>;
};

type RescheduleRequest = {
  id: string;
  booking_id: string;
  requested_by: string;
  requested_by_role: "bride" | "mua";
  original_booking_date: string;
  original_booking_time: string;
  proposed_booking_date: string;
  proposed_booking_time: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  response_note: string | null;
  created_at: string;
};

function cairoToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function displayDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function displayTime(value: string) {
  return value?.slice(0, 5) || "—";
}

export default function BookingReschedulePanel({
  booking,
  viewerRole,
  onChanged,
}: BookingReschedulePanelProps) {
  const [requests, setRequests] = useState<RescheduleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [proposedDate, setProposedDate] = useState(booking.booking_date || "");
  const [proposedTime, setProposedTime] = useState(booking.booking_time?.slice(0, 5) || "");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const pendingRequest = useMemo(
    () => requests.find((request) => request.status === "pending") || null,
    [requests]
  );
  const incomingRequest = pendingRequest?.requested_by_role !== viewerRole ? pendingRequest : null;
  const outgoingRequest = pendingRequest?.requested_by_role === viewerRole ? pendingRequest : null;
  const canReschedule = booking.status.toLowerCase() === "confirmed";

  useEffect(() => {
    setProposedDate(booking.booking_date || "");
    setProposedTime(booking.booking_time?.slice(0, 5) || "");
  }, [booking.booking_date, booking.booking_time]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from("booking_reschedule_requests")
      .select("id, booking_id, requested_by, requested_by_role, original_booking_date, original_booking_time, proposed_booking_date, proposed_booking_time, status, response_note, created_at")
      .eq("booking_id", booking.id)
      .order("created_at", { ascending: false })
      .limit(5);

    if (loadError) {
      setError(loadError.message);
      setRequests([]);
    } else {
      setRequests((data || []) as RescheduleRequest[]);
      setError(null);
    }
    setLoading(false);
  }, [booking.id]);

  useEffect(() => {
    void loadRequests();
    const channel = supabase
      .channel("reschedule-" + booking.id)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "booking_reschedule_requests",
        filter: "booking_id=eq." + booking.id,
      }, () => { void loadRequests(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [booking.id, loadRequests]);

  async function submitRequest() {
    setBusyId("new");
    setError(null);
    setSuccess(null);
    try {
      if (!proposedDate || !proposedTime) throw new Error("Choose both a date and a time.");
      if (proposedDate === booking.booking_date && proposedTime === booking.booking_time?.slice(0, 5)) {
        throw new Error("Choose a date or time that is different from the current appointment.");
      }
      const { error: rpcError } = await supabase.rpc("create_booking_reschedule_request", {
        p_booking_id: booking.id,
        p_proposed_booking_date: proposedDate,
        p_proposed_booking_time: proposedTime,
      });
      if (rpcError) throw new Error(rpcError.message);
      setSuccess("Your request has been sent. The appointment changes only if the other person accepts.");
      setExpanded(false);
      await loadRequests();
      await onChanged?.();
    } catch (err: any) {
      setError(err?.message || "Could not send the reschedule request.");
    } finally {
      setBusyId(null);
    }
  }

  async function respond(request: RescheduleRequest, accept: boolean) {
    setBusyId(request.id);
    setError(null);
    setSuccess(null);
    try {
      const { error: rpcError } = await supabase.rpc("respond_to_booking_reschedule_request", {
        p_request_id: request.id,
        p_accept: accept,
        p_response_note: null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setSuccess(accept
        ? "Reschedule accepted. The booking date and time have been updated."
        : "Request declined. The original appointment remains unchanged.");
      await loadRequests();
      await onChanged?.();
    } catch (err: any) {
      setError(err?.message || "Could not save your response.");
    } finally {
      setBusyId(null);
    }
  }

  async function cancelRequest(request: RescheduleRequest) {
    setBusyId(request.id);
    setError(null);
    setSuccess(null);
    try {
      const { error: rpcError } = await supabase.rpc("cancel_booking_reschedule_request", {
        p_request_id: request.id,
      });
      if (rpcError) throw new Error(rpcError.message);
      setSuccess("Your pending request was cancelled.");
      await loadRequests();
    } catch (err: any) {
      setError(err?.message || "Could not cancel the request.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mt-4 rounded-2xl border border-[#eadff5] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#171018]">Reschedule appointment</p>
          <p className="mt-1 text-xs text-[#6f6077]">Both sides must agree before the appointment changes.</p>
        </div>
        {canReschedule && !pendingRequest && (
          <button type="button" onClick={() => setExpanded((value) => !value)} className="rounded-full border border-[#d9c5ee] px-4 py-2 text-xs font-semibold text-purple-700 hover:bg-[#f7efff]">
            {expanded ? "Close" : "Request new time"}
          </button>
        )}
      </div>

      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {success && <p className="mt-3 rounded-xl bg-green-50 p-3 text-xs text-green-700">{success}</p>}

      {expanded && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-[#6f6077]">
            New date
            <input type="date" min={cairoToday()} value={proposedDate} onChange={(event) => setProposedDate(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#eadff5] bg-white px-3 text-sm text-[#171018]" />
          </label>
          <label className="text-xs font-medium text-[#6f6077]">
            New time
            <input type="time" value={proposedTime} onChange={(event) => setProposedTime(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#eadff5] bg-white px-3 text-sm text-[#171018]" />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="button" onClick={submitRequest} disabled={busyId !== null} className="rounded-full bg-[#171018] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
              {busyId === "new" ? "Sending…" : "Send request"}
            </button>
            <button type="button" onClick={() => setExpanded(false)} disabled={busyId !== null} className="rounded-full border border-[#eadff5] px-5 py-2.5 text-xs font-medium text-[#6f6077] disabled:opacity-50">Cancel</button>
          </div>
          <p className="text-xs leading-5 text-[#8a7d91] sm:col-span-2">The current appointment stays confirmed while the request is pending. Price, deposit and payment status do not change.</p>
        </div>
      )}

      {incomingRequest && (
        <div className="mt-4 rounded-xl border border-purple-100 bg-[#fffaff] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">Action needed · {incomingRequest.requested_by_role === "bride" ? "Bride's request" : "Artist's proposal"}</p>
          <p className="mt-2 text-sm font-medium text-[#171018]">{displayDate(incomingRequest.proposed_booking_date)} at {displayTime(incomingRequest.proposed_booking_time)}</p>
          <p className="mt-1 text-xs text-[#6f6077]">Current appointment: {displayDate(incomingRequest.original_booking_date)} at {displayTime(incomingRequest.original_booking_time)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => respond(incomingRequest, true)} disabled={busyId !== null} className="rounded-full bg-[#171018] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busyId === incomingRequest.id ? "Saving…" : "Accept new time"}</button>
            <button type="button" onClick={() => respond(incomingRequest, false)} disabled={busyId !== null} className="rounded-full border border-[#eadff5] px-4 py-2 text-xs font-semibold text-[#6f6077] disabled:opacity-50">Decline</button>
          </div>
        </div>
      )}

      {outgoingRequest && (
        <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-800">Waiting for the other person to respond</p>
          <p className="mt-1 text-xs text-amber-700">Proposed: {displayDate(outgoingRequest.proposed_booking_date)} at {displayTime(outgoingRequest.proposed_booking_time)}</p>
          <button type="button" onClick={() => cancelRequest(outgoingRequest)} disabled={busyId !== null} className="mt-2 text-xs font-semibold text-amber-900 underline disabled:opacity-50">Cancel request</button>
        </div>
      )}

      {!loading && requests.some((request) => request.status !== "pending") && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-purple-700">Reschedule history</summary>
          <div className="mt-2 space-y-2">
            {requests.filter((request) => request.status !== "pending").slice(0, 3).map((request) => (
              <div key={request.id} className="rounded-xl bg-[#fffafc] p-3 text-xs text-[#6f6077]">
                <span className="font-semibold capitalize text-[#171018]">{request.status}</span>
                {" · "}{displayDate(request.proposed_booking_date)} at {displayTime(request.proposed_booking_time)}
                {request.response_note ? <p className="mt-1">{request.response_note}</p> : null}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
