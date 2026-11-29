"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { ArrowLeft, CreditCard, CalendarDays, BookOpen, MonitorCog, X } from "lucide-react";

type SupportHelpButtonProps = { userType: "bride" | "mua" };
type Category = "payment" | "booking" | "how_to_book" | "technical";
type IssueOption = { label: string; value: string; urgent?: boolean };

const PAYMENT_ISSUES: IssueOption[] = [
  { label: "My payment was deducted but my booking is not confirmed", value: "Payment deducted but booking not confirmed", urgent: true },
  { label: "I was charged more than once", value: "Duplicate payment / charged more than once", urgent: true },
  { label: "I paid the wrong amount", value: "Incorrect payment amount" },
  { label: "I need an update about a refund", value: "Refund question" },
  { label: "I am having trouble paying", value: "Payment failed or payment method issue" },
  { label: "Something else went wrong with my payment", value: "Other payment issue" },
];
const BOOKING_ISSUES: IssueOption[] = [
  { label: "My appointment is today and there is a problem", value: "Problem with an appointment scheduled today", urgent: true },
  { label: "The artist has not arrived", value: "Artist has not arrived for the appointment", urgent: true },
  { label: "My booking is missing or showing the wrong status", value: "Booking missing or incorrect status" },
  { label: "I need to change my booking", value: "Change booking request" },
  { label: "I need to cancel my booking", value: "Booking cancellation question" },
  { label: "The artist cancelled or is not responding", value: "Artist cancelled or is not responding" },
  { label: "Something else is wrong with my booking", value: "Other booking issue" },
];

export default function SupportHelpButton({ userType }: SupportHelpButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);
  const [issue, setIssue] = useState<IssueOption | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (loading) return;
    setOpen(false); setCategory(null); setIssue(null); setMessage(""); setError(null); setSuccess(false);
  }
  function openFaqs() {
    setOpen(false);
    router.push("/faqs#clients");
  }
  function isUrgentTicket(selectedCategory: Category, selectedIssue: IssueOption, details: string) {
    if (selectedIssue.urgent) return true;
    const text = details.toLowerCase();
    const timeSensitive = /(today|tonight|tomorrow|within 24 hours|in a few hours|right now|already at the venue|appointment is starting|appointment has started)/i.test(text);
    const blockingIssue = selectedCategory === "technical" && /(cannot|can't|unable to).{0,35}(book|pay|checkout|upload)|payment page|booking page|checkout.{0,20}(error|not working)/i.test(text);
    return timeSensitive || blockingIssue;
  }
  async function submitTicket() {
    if (!category || (!issue && category !== "technical")) return;
    if (!message.trim()) { setError("Please describe what happened so our team can help."); return; }
    setLoading(true); setError(null);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (!user || userError) { setError("Please log in again before contacting support."); setLoading(false); return; }
    const selectedIssue = issue || { label: "Website technical issue", value: "Website technical issue" };
    const urgent = isUrgentTicket(category, selectedIssue, message);
    const categoryLabel = category === "payment" ? "Payment" : category === "booking" ? "Booking" : "Technical";
    const { error: insertError } = await supabase.from("support_tickets").insert({
      user_id: user.id,
      user_type: userType,
      subject: "[" + categoryLabel + "] " + selectedIssue.value,
      message: "Issue type: " + selectedIssue.value + "\nCategory: " + categoryLabel + "\n\nCustomer details:\n" + message.trim(),
      priority: urgent ? "urgent" : "medium",
      status: "open",
    });
    setLoading(false);
    if (insertError) { setError("We couldn't submit your ticket. Please try again."); console.error("SUPPORT TICKET SUBMISSION ERROR:", insertError); return; }
    setSuccess(true); setIssue(null); setMessage("");
  }

  const issueOptions = category === "payment" ? PAYMENT_ISSUES : category === "booking" ? BOOKING_ISSUES : [];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full bg-purple-600 px-5 py-3 text-sm text-white shadow-sm transition hover:bg-purple-700">Need help?</button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/35 px-4 py-6">
          <div className="my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-purple-700">Beaura support</p>
                <h2 className="mt-2 text-2xl font-semibold text-[#171018]">{success ? "We've got your message!" : "How can we help?"}</h2>
                {!success && <p className="mt-2 text-sm leading-6 text-[#6f6077]">Choose the topic that best describes what you need.</p>}
              </div>
              <button type="button" onClick={close} disabled={loading} aria-label="Close support" className="rounded-full p-2 text-gray-400 hover:bg-gray-100 disabled:opacity-50"><X size={19} /></button>
            </div>
            {success ? (
              <div className="rounded-2xl border border-purple-100 bg-[#faf6ff] p-5">
                <p className="text-sm leading-7 text-[#51435a]">Your support ticket has been submitted successfully. Our support team will respond within <strong>2 hours</strong>.</p>
                <button type="button" onClick={close} className="mt-5 w-full rounded-full bg-purple-600 px-5 py-3 text-sm font-medium text-white hover:bg-purple-700">Done</button>
              </div>
            ) : (
              <>
                {!category && <div className="grid gap-3">
                  <CategoryButton icon={<CreditCard size={19} />} title="Payment" description="Payments, charges, refunds or payment methods" onClick={() => setCategory("payment")} />
                  <CategoryButton icon={<CalendarDays size={19} />} title="Booking issue" description="An existing booking, appointment or artist" onClick={() => setCategory("booking")} />
                  <CategoryButton icon={<BookOpen size={19} />} title="How do I book?" description="Learn how to find an artist and book a service" onClick={() => setCategory("how_to_book")} />
                  <CategoryButton icon={<MonitorCog size={19} />} title="Website technical issue" description="Something on Beaura isn't working properly" onClick={() => setCategory("technical")} />
                </div>}
                {category === "how_to_book" && <div className="rounded-2xl border border-[#eadff5] bg-[#fffafc] p-5">
                  <p className="text-sm leading-7 text-[#6f6077]">We'll guide you through finding an artist, choosing a service, sending a booking request and completing the payment steps.</p>
                  <button type="button" onClick={openFaqs} className="mt-5 w-full rounded-full bg-purple-600 px-5 py-3 text-sm font-medium text-white hover:bg-purple-700">Read the booking guide</button>
                </div>}
                {(category === "payment" || category === "booking") && !issue && <div className="space-y-3">
                  <button type="button" onClick={() => setCategory(null)} className="inline-flex items-center gap-2 text-sm text-[#806f85] hover:text-purple-700"><ArrowLeft size={15} /> All help topics</button>
                  <p className="text-sm font-medium text-[#251a2b]">{category === "payment" ? "What do you need help with?" : "What is happening with your booking?"}</p>
                  <button type="button" onClick={openFaqs} className="w-full rounded-2xl border border-purple-200 bg-[#faf6ff] p-4 text-left transition hover:border-purple-400">
                    <span className="block text-sm font-medium text-purple-800">I have a general question</span>
                    <span className="mt-1 block text-xs leading-5 text-[#6f6077]">Read the FAQs first — no ticket needed.</span>
                  </button>
                  {issueOptions.map(option => <button key={option.value} type="button" onClick={() => setIssue(option)} className="w-full rounded-2xl border border-[#eadff5] p-4 text-left text-sm text-[#51435a] transition hover:border-purple-400 hover:bg-[#fffafc]">{option.label}</button>)}
                </div>}
                {(category === "technical" || ((category === "payment" || category === "booking") && issue)) && <div className="space-y-4">
                  <button type="button" onClick={() => category === "technical" ? setCategory(null) : setIssue(null)} className="inline-flex items-center gap-2 text-sm text-[#806f85] hover:text-purple-700"><ArrowLeft size={15} /> Back</button>
                  <div>
                    <p className="text-sm font-medium text-[#251a2b]">{category === "technical" ? "Tell us what went wrong" : issue?.label}</p>
                    <p className="mt-1 text-xs leading-5 text-[#806f85]">Include helpful details, such as the booking reference or the page where the problem happened. Don't include your password or full card details.</p>
                  </div>
                  <textarea value={message} onChange={event => { setMessage(event.target.value); setError(null); }} rows={5} maxLength={2000} placeholder={category === "technical" ? "Describe what you were trying to do, what happened, and any error message you saw..." : "Add a few details so our team can investigate..."} className="w-full rounded-2xl border border-[#eadff5] p-4 text-sm leading-6 text-[#251a2b] outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-100" />
                  <p className="text-right text-xs text-[#9a8da2]">{message.length}/2000</p>
                  {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                  <p className="text-xs leading-5 text-[#806f85]">Our support team will respond within <strong>2 hours</strong>. We'll automatically prioritise urgent issues.</p>
                  <button type="button" onClick={submitTicket} disabled={loading || !message.trim()} className="w-full rounded-full bg-purple-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Submitting..." : "Submit support ticket"}</button>
                </div>}
                {error && !((category === "technical" || ((category === "payment" || category === "booking") && issue))) && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function CategoryButton({ icon, title, description, onClick }: { icon: React.ReactNode; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-4 rounded-2xl border border-[#eadff5] bg-white p-4 text-left transition hover:border-purple-400 hover:bg-[#fffafc]">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f7efff] text-purple-700">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-[#251a2b]">{title}</span><span className="mt-1 block text-xs leading-5 text-[#806f85]">{description}</span></span>
      <span className="text-lg text-[#a18ba9]">›</span>
    </button>
  );
}
