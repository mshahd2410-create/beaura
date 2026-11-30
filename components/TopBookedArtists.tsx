"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Artist = { id: string; first_name: string | null; last_name: string | null; cities: string[] | null; bookings: number; image: string | null };

function toTitleCase(value: string | null) {
  return (value || "")
    .trim()
    .toLocaleLowerCase()
    .replace(/(^|[\s'-])([\p{L}])/gu, (_match, prefix, letter) => prefix + letter.toLocaleUpperCase());
}

export default function TopBookedArtists() {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingCountsAvailable, setBookingCountsAvailable] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [{ data: profiles, error: profileError }, { data: bookings, error: bookingError }] = await Promise.all([
          supabase.from("mua_profiles").select("id, first_name, last_name, cities, mua_portfolio(image_path)").eq("verified", true).eq("status", "active"),
          supabase.from("bookings").select("mua_id").eq("status", "completed"),
        ]);
        if (profileError || !profiles) {
          console.error("Unable to load public MUA profiles:", profileError);
          if (active) setArtists([]);
          return;
        }
        if (bookingError) console.error("Unable to load completed booking counts:", bookingError);
        if (active) setBookingCountsAvailable(!bookingError);
        const counts = new Map<string, number>();
        (bookings || []).forEach((b: { mua_id: string | null }) => { if (b.mua_id) counts.set(b.mua_id, (counts.get(b.mua_id) || 0) + 1); });
        const ranked: Artist[] = profiles.map((p: any) => ({
          id: p.id, first_name: p.first_name, last_name: p.last_name, cities: p.cities || [],
          bookings: counts.get(p.id) || 0,
          image: p.mua_portfolio?.[0]?.image_path ? supabase.storage.from("mua-portfolio").getPublicUrl(p.mua_portfolio[0].image_path).data.publicUrl : null,
        })).sort((a: Artist, b: Artist) => b.bookings - a.bookings).slice(0, 5);
        if (active) setArtists(ranked);
      } catch (error) { console.error("Unable to load top booked artists:", error); if (active) { setArtists([]); setBookingCountsAvailable(false); } }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, []);

  if (loading || artists.length === 0) return null;
  return (
    <section id="top-artists" className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
      <div className="mx-auto max-w-[1360px]">
        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end sm:mb-10">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8056c7]">{bookingCountsAvailable ? "Popular on Beaura" : "Discover Beaura artists"}</p>
            <h2 className="mt-3 max-w-3xl font-serif text-[clamp(2.2rem,5vw,3.8rem)] font-normal leading-[1.05] tracking-[-0.04em] text-[#261b31]">Meet the makeup artists.</h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-[#6f6077]">Explore their work, locations and services before you book.</p>
          </div>
          <Link href="/bride/home" className="inline-flex w-fit items-center gap-2 border-b border-[#8056c7] pb-2 text-[13px] font-semibold text-[#34283d] transition hover:text-[#8056c7]">Meet all artists <ArrowUpRight size={16} /></Link>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4 xl:grid-cols-5">
          {artists.map((artist, index) => {
            const name = [toTitleCase(artist.first_name), toTitleCase(artist.last_name)].filter(Boolean).join(" ") || "Makeup Artist";
            const bookingLabel = bookingCountsAvailable
              ? artist.bookings > 0
                ? `${artist.bookings} completed ${artist.bookings === 1 ? "booking" : "bookings"}`
                : "New on Beaura"
              : "Booking info unavailable";
            return (
              <Link key={artist.id} href={`/bride/mua/${artist.id}`} className="group min-w-0">
                <article className="h-full overflow-hidden">
                  <div className="relative aspect-[3/4] overflow-hidden bg-[#f3eff6]">
                    {artist.image ? <img src={artist.image} alt={`${name} makeup portfolio`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]" /> : <div className="grid h-full place-items-center text-sm text-[#7a6b82]">Beaura artist</div>}
                    
                  </div>
                  <div className="pt-3 sm:pt-4">
                    <h3 className="truncate text-sm font-semibold leading-tight text-[#302637] sm:text-base">{name}</h3>
                    <p className="mt-2 flex items-center gap-1 truncate text-[11px] leading-tight text-[#746b79] sm:gap-1.5 sm:text-xs"><MapPin size={13} className="shrink-0" /> {(artist.cities || []).slice(0, 2).join(", ") || "Egypt"}</p>
                    <p className="mt-2 min-h-[1.25rem] text-[10px] font-medium leading-snug text-[#8056c7] sm:text-[11px]">{bookingLabel}</p>
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
