"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Copy, ExternalLink, RefreshCw, Share2, Users, Eye, MousePointerClick, CalendarCheck } from "lucide-react";

type ReferralStats = {
  profile_views: number;
  unique_visitors: number;
  referral_visits: number;
  referred_registrations: number;
  referred_bookings: number;
};

function Metric({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Eye }) {
  return <div className="rounded-2xl border border-[#eadff5] bg-white p-4">
    <div className="flex items-center justify-between text-[#8b7b91]"><span className="text-xs">{label}</span><Icon size={16}/></div>
    <p className="mt-2 text-2xl font-light tabular-nums text-[#171018]">{value.toLocaleString("en-EG")}</p>
  </div>;
}

export default function MuaReferralCard() {
  const [muaId, setMuaId] = useState("");
  const [stats, setStats] = useState<ReferralStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const shareUrl = typeof window !== "undefined" && muaId
    ? `${window.location.origin}/bride/mua/${muaId}?ref=${muaId}`
    : "";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("Please sign in to view your referral insights.");
      setLoading(false);
      return;
    }
    setMuaId(user.id);
    const { data, error: rpcError } = await supabase.rpc("get_mua_referral_analytics", { p_mua_id: user.id });
    if (rpcError) setError(rpcError.message);
    else setStats((data?.[0] || null) as ReferralStats | null);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Couldn't copy automatically. Select and copy your link below.");
    }
  }

  return <section className="rounded-[2rem] border border-[#eadff5] bg-gradient-to-br from-[#fff8fc] via-white to-[#f8f2ff] p-5 shadow-sm sm:p-7">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-purple-700">Grow with Beaura</p>
        <h2 className="mt-2 text-2xl font-light tracking-tight text-[#171018]">Your artist referral link</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6077]">Share your profile with clients. We’ll track visits from your link and registrations attributed to you within 30 days.</p>
      </div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-full border border-[#eadff5] bg-white px-4 py-2.5 text-sm text-[#6f6077] disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""}/>Refresh</button>
    </div>
    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
      <input readOnly value={shareUrl} aria-label="Your artist referral link" className="min-w-0 flex-1 rounded-xl border border-[#eadff5] bg-white px-4 py-3 text-xs text-[#6f6077]" />
      <button onClick={() => void copyLink()} disabled={!shareUrl} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#171018] px-5 py-3 text-sm text-white disabled:opacity-50"><Copy size={15}/>{copied ? "Copied!" : "Copy link"}</button>
      {shareUrl && <a href={shareUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full border border-[#eadff5] bg-white px-5 py-3 text-sm text-[#6f6077]"><ExternalLink size={15}/>Preview</a>}
    </div>
    {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{error}</p>}
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Metric label="Profile views" value={stats?.profile_views || 0} icon={Eye}/>
      <Metric label="Unique visitors" value={stats?.unique_visitors || 0} icon={Users}/>
      <Metric label="Referral visits" value={stats?.referral_visits || 0} icon={Share2}/>
      <Metric label="Referred sign-ups" value={stats?.referred_registrations || 0} icon={MousePointerClick}/>
      <Metric label="Referred bookings" value={stats?.referred_bookings || 0} icon={CalendarCheck}/>
    </div>
    <p className="mt-3 text-[11px] leading-5 text-[#8b7b91]">Views are counted once per browser session. Referral sign-ups are attributed to the first qualifying visit within 30 days. Your own profile visits are excluded.</p>
    {loading && <p className="mt-2 text-xs text-[#8b7b91]">Loading referral insights…</p>}
  </section>;
}
