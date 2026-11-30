"use client";

import { useEffect, useState } from "react";
import { Heart, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Moment = { id: string; title: string; detail: string; date: string; icon: string };

export default function BrideWeddingHub() {
  const [moments, setMoments] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (active) setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("bookings")
        .select("id, booking_date, status, created_at, completed_at")
        .eq("bride_id", user.id)
        .order("created_at", { ascending: true });
      if (!active) return;

      const rows = data || [];
      const items: Moment[] = [];
      if (rows.length) {
        items.push({
          id: "first-booking",
          title: "Your Beaura journey began",
          detail: "You made your first makeup booking.",
          date: rows[0].created_at,
          icon: "♡",
        });
      }
      rows.filter((booking: any) => String(booking.status).toLowerCase() === "completed").forEach((booking: any) => {
        items.push({
          id: "completed-" + booking.id,
          title: "A glam moment completed",
          detail: "One of your makeup appointments was marked complete.",
          date: booking.completed_at || booking.booking_date || booking.created_at,
          icon: "✦",
        });
      });
      setMoments(items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 3));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <section className="mt-7">
      <div className="rounded-[2rem] border border-[#eadff5] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-purple-700"><Heart size={15} /> Celebration moments</div>
        <h2 className="mt-3 text-2xl font-light tracking-[-0.05em]">Your Beaura story</h2>
        {loading ? (
          <p className="mt-4 text-sm text-[#6f6077]">Loading moments…</p>
        ) : moments.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {moments.map((item) => (
              <div key={item.id} className="flex gap-3 border-b border-[#f1eaf5] pb-3 last:border-0 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f7efff] text-lg text-purple-700">{item.icon}</span>
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs leading-5 text-[#6f6077]">{item.detail}</p>
                  <p className="mt-1 text-[10px] text-[#9a8da2]">{new Date(item.date).toLocaleDateString("en-EG", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm leading-6 text-[#6f6077]">Your celebration story will grow as you book and complete appointments with Beaura.</p>
        )}
        <a href="/bride/moments" className="mt-4 inline-flex text-sm text-purple-800 underline">See all moments</a>
      </div>
    </section>
  );
}
