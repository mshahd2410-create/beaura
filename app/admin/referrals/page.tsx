"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users, Eye, MousePointerClick, CalendarCheck, Share2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Row = {
  mua_id: string;
  artist_name: string | null;
  profile_views: number;
  unique_visitors: number;
  referral_visits: number;
  referred_registrations: number;
  referred_bookings: number;
};

function Metric({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Eye }) {
  return <div className="rounded-2xl border border-[#eadfe5] bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-xs text-[#887b86]"><span>{label}</span><Icon size={16}/></div><p className="mt-2 text-2xl font-light tabular-nums text-[#2b202a]">{value.toLocaleString("en-EG")}</p></div>;
}

export default function AdminReferralAnalyticsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("get_admin_mua_referral_analytics");
    if (rpcError) {
      setError(rpcError.message);
      setRows([]);
    } else {
      setRows((data || []) as Row[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totals = rows.reduce((a, r) => ({
    views: a.views + Number(r.profile_views || 0),
    unique: a.unique + Number(r.unique_visitors || 0),
    referrals: a.referrals + Number(r.referral_visits || 0),
    registrations: a.registrations + Number(r.referred_registrations || 0),
    bookings: a.bookings + Number(r.referred_bookings || 0),
  }), { views: 0, unique: 0, referrals: 0, registrations: 0, bookings: 0 });

  return <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
    <header className="rounded-[2rem] border border-[#eadfe5] bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-7 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a36f8c]">Beaura · Growth</p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-4xl font-light tracking-[-0.06em] sm:text-5xl">MUA referral analytics</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#756975]">See which artists are sharing Beaura and bringing new brides to the marketplace.</p></div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#eadfe5] bg-white px-4 py-3 text-sm disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/>Refresh</button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Could not load referral analytics: {error}. Make sure the Beaura referral migration has been applied in Supabase.</p>}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Metric label="Profile views" value={totals.views} icon={Eye}/>
      <Metric label="Unique visitors" value={totals.unique} icon={Users}/>
      <Metric label="Referral visits" value={totals.referrals} icon={Share2}/>
      <Metric label="Referred sign-ups" value={totals.registrations} icon={MousePointerClick}/>
      <Metric label="Referred bookings" value={totals.bookings} icon={CalendarCheck}/>
    </section>
    <section className="overflow-hidden rounded-2xl border border-[#eadfe5] bg-white shadow-sm">
      <div className="border-b border-[#f0e8ee] px-5 py-4"><h2 className="font-medium">Artist leaderboard</h2><p className="mt-1 text-xs text-[#887b86]">Sorted by attributed bride registrations, then referral visits</p></div>
      {loading ? <p className="p-8 text-sm text-[#887b86]">Loading referral performance…</p> : rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#fffafc] text-xs text-[#887b86]"><tr>{["Artist","Profile views","Unique visitors","Referral visits","Sign-ups","Bookings"].map(h=><th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.mua_id} className="border-t border-[#f2edf1]"><td className="px-5 py-4"><span className="mr-2 text-xs text-[#a99aa6]">{i+1}.</span><span className="font-medium">{r.artist_name || "Makeup artist"}</span></td><td className="px-5 py-4 tabular-nums">{r.profile_views}</td><td className="px-5 py-4 tabular-nums">{r.unique_visitors}</td><td className="px-5 py-4 tabular-nums">{r.referral_visits}</td><td className="px-5 py-4 font-medium tabular-nums">{r.referred_registrations}</td><td className="px-5 py-4 tabular-nums">{r.referred_bookings}</td></tr>)}</tbody></table></div> : <p className="p-8 text-center text-sm text-[#887b86]">No referral activity yet. Once artists share their links, their results will appear here.</p>}
    </section>
    <p className="text-xs leading-5 text-[#887b86]">Referral attribution is first-touch, lasts 30 days, and counts a bride once. Profile views are deduplicated by browser session. Unique visitor counts are aggregate and are not shown as identifiable visitor records.</p>
  </main>;
}
