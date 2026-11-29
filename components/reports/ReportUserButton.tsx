"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Props = {
  reportedUserId: string;
  reportedUserLabel: string;
  bookingId?: string | null;
  buttonLabel?: string;
};

const REPORT_TYPES = [
  { value: "harassment", label: "Harassment or abusive behavior" },
  { value: "fake_or_misleading_profile", label: "Fake or misleading profile" },
  { value: "inappropriate_behavior", label: "Inappropriate behavior" },
  { value: "booking_conduct", label: "Problem with booking conduct" },
  { value: "payment_concern", label: "Payment concern" },
  { value: "other", label: "Other" },
];

export default function ReportUserButton({
  reportedUserId,
  reportedUserLabel,
  bookingId = null,
  buttonLabel = "Report user",
}: Props) {
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState("other");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function submitReport() {
    if (!description.trim()) {
      setError("Please tell us what happened.");
      return;
    }
    if (description.trim().length < 10) {
      setError("Please add a little more detail (at least 10 characters).");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Please sign in again to submit a report.");
      if (user.id === reportedUserId) throw new Error("You cannot report your own account.");

      const { error: submitError } = await supabase.rpc("submit_platform_report", {
        p_reported_user_id: reportedUserId,
        p_report_type: reportType,
        p_description: description.trim(),
        p_booking_id: bookingId,
      });
      if (submitError) throw new Error(submitError.message);

      setSuccess(true);
      setDescription("");
    } catch (err: any) {
      setError(err?.message || "We couldn't submit your report. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setSuccess(false); setError(null); }}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-[#eadff5] bg-white px-5 py-3 text-sm font-medium text-[#6f6077] transition hover:border-red-200 hover:text-red-600"
      >
        <Flag size={15} />
        {buttonLabel}
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-purple-700">Beaura safety</p>
                <h2 className="mt-2 text-3xl font-light tracking-[-0.06em] text-[#171018]">Report {reportedUserLabel}</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close report form" className="rounded-full border border-[#eadff5] p-2 text-[#6f6077] hover:bg-[#fffafc]">
                <X size={18} />
              </button>
            </div>

            {success ? (
              <div className="mt-6 rounded-2xl border border-green-100 bg-green-50 p-5 text-sm leading-6 text-green-800">
                Thank you. Your report has been sent to the Beaura team for review. We’ll handle it as privately as possible.
                <button type="button" onClick={() => setOpen(false)} className="mt-4 block rounded-full bg-[#171018] px-5 py-2.5 text-sm font-medium text-white">Done</button>
              </div>
            ) : (
              <>
                <p className="mt-4 text-sm leading-6 text-[#6f6077]">
                  Choose the closest reason and explain what happened. This goes to Beaura’s admin Reports queue, not the public profile.
                </p>
                <label className="mt-5 block text-sm font-medium text-[#171018]">Reason</label>
                <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-[#eadff5] bg-[#fffafc] px-4 text-sm text-[#171018] outline-none focus:border-purple-400">
                  {REPORT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
                <label className="mt-5 block text-sm font-medium text-[#171018]">What happened?</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} maxLength={2000} placeholder="Share the details that will help our team review this report…" className="mt-2 w-full resize-y rounded-2xl border border-[#eadff5] bg-[#fffafc] p-4 text-sm text-[#171018] outline-none focus:border-purple-400" />
                <p className="mt-1 text-right text-xs text-[#8a7d91]">{description.length}/2000</p>
                {error && <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => setOpen(false)} disabled={saving} className="rounded-full border border-[#eadff5] px-5 py-3 text-sm font-medium text-[#6f6077]">Cancel</button>
                  <button type="button" onClick={submitReport} disabled={saving} className="rounded-full bg-[#171018] px-6 py-3 text-sm font-medium text-white disabled:opacity-60">{saving ? "Submitting…" : "Submit report"}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
