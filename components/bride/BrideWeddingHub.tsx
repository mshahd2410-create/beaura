"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, Heart, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

function daysUntil(dateValue: string) {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }) + "T00:00:00");
  const target = new Date(dateValue + "T00:00:00");
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export default function BrideWeddingHub() {
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [eventLocation, setEventLocation] = useState<string | null>(null);
  const [moments, setMoments] = useState<Array<{ id: string; title: string; detail: string; date: string; icon: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (active) setLoading(false); return; }
      const [profileRes, bookingRes] = await Promise.all([
        supabase.from("bride_profiles").select("event_date, event_location").eq("id", user.id).maybeSingle(),
        supabase.from("bookings").select("id, booking_date, status, created_at, completed_at").eq("bride_id", user.id).order("created_at", { ascending: true }),
      ]);
      if (!active) return;
      setEventDate(profileRes.data?.event_date || null);
      setEventLocation(profileRes.data?.event_location || null);
      const rows = bookingRes.data || [];
      const items: Array<{ id: string; title: string; detail: string; date: string; icon: string }> = [];
      if (rows.length) {
        items.push({ id: "first-booking", title: "Your Beaura journey began", detail: "You made your first makeup booking.", date: rows[0].created_at, icon: "♡" });
      }
      rows.filter((b: any) => String(b.status).toLowerCase() === "completed").forEach((b: any) => {
        items.push({ id: "completed-" + b.id, title: "A glam moment completed", detail: "One of your makeup appointments was marked complete.", date: b.completed_at || b.booking_date || b.created_at, icon: "✦" });
      });
      setMoments(items.sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,3));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  const days = eventDate ? daysUntil(eventDate) : null;
  return (
    <section className="mt-7 grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
      <div className="overflow-hidden rounded-[2rem] border border-[#eadff5] bg-[#f1e5ff] p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-purple-700"><Sparkles size={15}/> Your wedding countdown</div>
        {loading ? <p className="mt-5 text-sm text-[#6f6077]">Loading your wedding details…</p> : eventDate ? (
          <>
            <div className="mt-4 flex items-end gap-3"><span className="text-6xl font-light tracking-[-0.08em] sm:text-7xl">{days !== null && days >= 0 ? days : "—"}</span><span className="pb-2 text-sm text-[#655968]">{days === 1 ? "day to go" : days !== null && days >= 0 ? "days to go" : "date has passed"}</span></div>
            <p className="mt-2 text-sm text-[#655968]">{new Date(eventDate + "T12:00:00").toLocaleDateString("en-EG",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}{eventLocation ? " · " + eventLocation : ""}</p>
            <p className="mt-3 text-xs leading-6 text-[#655968]">Your date is taken from the event details on your account.</p>
          </>
        ) : (
          <>
            <h2 className="mt-4 text-2xl font-light">Your big day deserves a plan.</h2>
            <p className="mt-2 text-sm leading-6 text-[#655968]">Add your wedding date to your account to start the countdown.</p>
            <Link href="/bride/account" className="mt-4 inline-flex rounded-full bg-[#171018] px-5 py-3 text-sm text-white">Add wedding date</Link>
          </>
        )}
        <Link href="/bride/calendar" className="mt-5 inline-flex items-center gap-2 text-sm text-purple-800 underline"><CalendarDays size={16}/> Open my calendar</Link>
      </div>
      <div className="rounded-[2rem] border border-[#eadff5] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-purple-700"><Heart size={15}/> Celebration moments</div>
        <h2 className="mt-3 text-2xl font-light tracking-[-0.05em]">Your Beaura story</h2>
        {loading ? <p className="mt-4 text-sm text-[#6f6077]">Loading moments…</p> : moments.length ? <div className="mt-4 space-y-4">{moments.map(item=><div key={item.id} className="flex gap-3 border-b border-[#f1eaf5] pb-3 last:border-0"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f7efff] text-lg text-purple-700">{item.icon}</span><div><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-xs leading-5 text-[#6f6077]">{item.detail}</p><p className="mt-1 text-[10px] text-[#9a8da2]">{new Date(item.date).toLocaleDateString("en-EG",{day:"numeric",month:"short",year:"numeric"})}</p></div></div>)}</div> : <p className="mt-4 text-sm leading-6 text-[#6f6077]">Your celebration story will grow as you book and complete appointments with Beaura.</p>}
        <Link href="/bride/moments" className="mt-4 inline-flex text-sm text-purple-800 underline">See all moments</Link>
      </div>
    </section>
  );
}
