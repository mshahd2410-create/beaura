"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Award, CheckCircle2, Clock3, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";

type TierKey = "bronze" | "silver" | "gold" | "elite";
type Artist = {
  id: string; first_name: string | null; last_name: string | null;
  verified: boolean | null; status: string | null; beaura_tier: string | null;
  bio: string | null; instagram: string | null; experience: string | null;
  experience_years: number | null; cities: string[] | null;
};
type Tier = {
  tier_key: TierKey; display_name: string; description: string;
  sort_order: number; requirements: Record<string, number | boolean>;
  benefits: string[]; is_active: boolean;
};
type Booking = { id: string; mua_id: string; status: string | null; cancelled_by?: string | null; cancelled_at?: string | null; created_at: string; completed_at?: string | null };
type Review = { id: string; mua_id: string; rating: number; created_at: string };
type Metrics = {
  completed: number; reviews: number; rating: number | null;
  cancellationRate: number | null; profileCompletion: number;
  verified: boolean; confirmedBookings: number;
};
type ArtistRow = { artist: Artist; metrics: Metrics; eligibleTier: TierKey | null; currentTier: TierKey | null };

const ORDER: TierKey[] = ["bronze", "silver", "gold", "elite"];
const LABELS: Record<TierKey, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", elite: "Elite" };
const TIER_STYLE: Record<TierKey, string> = {
  bronze: "bg-[#f7eee7] text-[#95613d]", silver: "bg-slate-100 text-slate-700",
  gold: "bg-amber-50 text-amber-800", elite: "bg-[#eeeaf5] text-[#55436f]"
};
const EMPTY_METRICS: Metrics = { completed: 0, reviews: 0, rating: null, cancellationRate: null, profileCompletion: 0, verified: false, confirmedBookings: 0 };

function getProfileCompletion(a: Artist, phone?: string | null) {
  // Match the six required fields and scoring already shown in MUA Settings.
  const checks = [!!phone, !!a.instagram, !!a.bio, !!a.experience,
    a.experience_years !== null && a.experience_years !== undefined, !!a.cities?.length];
  return Math.round(checks.filter(Boolean).length / checks.length * 100);
}
function getMetrics(a: Artist, bookings: Booking[], reviews: Review[], phone?: string | null): Metrics {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  const cutoffTime = cutoff.getTime();
  const own = bookings.filter(b => b.mua_id === a.id && new Date(b.created_at).getTime() >= cutoffTime);
  const completed = own.filter(b => String(b.status || "").toLowerCase() === "completed").length;
  const eligibleReviews = reviews.filter(r => r.mua_id === a.id && new Date(r.created_at).getTime() >= cutoffTime);
  const cancelled = own.filter(b => {
    const status = String(b.status || "").toLowerCase();
    if (!status.startsWith("cancelled")) return false;
    const actor = String(b.cancelled_by || "").toLowerCase();
    return actor === a.id.toLowerCase() || actor === "mua" || actor === "artist";
  }).length;
  const confirmedBookings = own.filter(b => ["confirmed", "completed"].includes(String(b.status || "").toLowerCase()) || String(b.status || "").toLowerCase().startsWith("cancelled")).length;
  return {
    completed, reviews: eligibleReviews.length,
    rating: eligibleReviews.length ? eligibleReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / eligibleReviews.length : null,
    cancellationRate: confirmedBookings ? cancelled / confirmedBookings * 100 : null,
    profileCompletion: getProfileCompletion(a, phone), verified: !!a.verified, confirmedBookings
  };
}
function meets(tier: Tier, m: Metrics) {
  const r = tier.requirements || {};
  if (r.verified === true && !m.verified) return false;
  if (m.completed < Number(r.completed_bookings || 0)) return false;
  if (m.reviews < Number(r.minimum_reviews || 0)) return false;
  if (Number(r.minimum_rating || 0) > 0 && (m.rating === null || m.rating < Number(r.minimum_rating))) return false;
  if (Number(r.maximum_cancellation_rate ?? 100) < 100 && (m.cancellationRate === null || m.cancellationRate > Number(r.maximum_cancellation_rate))) return false;
  if (m.profileCompletion < Number(r.profile_completion || 0)) return false;
  return true;
}
function tierIndex(t: string | null): number { return ORDER.indexOf(String(t || "").toLowerCase() as TierKey); }
function fullName(a: Artist) { return `${a.first_name || ""} ${a.last_name || ""}`.trim() || "Unnamed artist"; }
function MetricCard({ label, value, note }: { label: string; value: string | number; note: string }) {
  return <div className="rounded-2xl border border-[#eee5ec] bg-white p-4"><p className="text-xs text-[#897b87]">{label}</p><p className="mt-2 text-3xl font-light text-[#211823]">{value}</p><p className="mt-1 text-xs text-[#a195a0]">{note}</p></div>;
}

export default function TierManagementPage() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<ArtistRow | null>(null);
  const [newTier, setNewTier] = useState<TierKey>("bronze");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"overview" | "artists" | "history" | "settings">("overview");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const [tierRes, artistRes, bookingRes, reviewRes, privateRes, historyRes] = await Promise.all([
      supabase.from("beaura_tier_definitions").select("*").order("sort_order"),
      supabase.from("mua_profiles").select("id,first_name,last_name,verified,status,beaura_tier,bio,instagram,experience,experience_years,cities").order("created_at", { ascending: false }),
      supabase.from("bookings").select("id,mua_id,status,cancelled_by,cancelled_at,created_at,completed_at"),
      supabase.from("mua_reviews").select("id,mua_id,rating,created_at"),
      supabase.from("mua_private").select("id,phone"),
      supabase.from("mua_tier_history").select("*").order("created_at", { ascending: false }).limit(100)
    ]);
    const failures = [tierRes.error, artistRes.error, bookingRes.error, reviewRes.error, privateRes.error, historyRes.error].filter(Boolean);
    if (failures.length) setError(failures.map(e => e?.message).join(" · "));
    setTiers((tierRes.data || []) as Tier[]);
    setArtists((artistRes.data || []) as Artist[]);
    setBookings((bookingRes.data || []) as Booking[]);
    setReviews((reviewRes.data || []) as Review[]);
    setPhones(Object.fromEntries((privateRes.data || []).map((p: any) => [p.id, p.phone || ""])));
    setHistory(historyRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase.channel("admin-tier-management")
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_profiles" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_reviews" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_tier_history" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const rows = useMemo<ArtistRow[]>(() => artists.map(artist => {
    const metrics = getMetrics(artist, bookings, reviews, phones[artist.id]);
    const eligible = [...tiers].filter(t => t.is_active && meets(t, metrics)).sort((a,b) => b.sort_order-a.sort_order)[0];
    return { artist, metrics, eligibleTier: eligible?.tier_key || null, currentTier: ORDER.includes(String(artist.beaura_tier || "").toLowerCase() as TierKey) ? String(artist.beaura_tier).toLowerCase() as TierKey : null };
  }), [artists, bookings, reviews, phones, tiers]);

  const filtered = rows.filter(row => {
    const term = search.trim().toLowerCase();
    const matches = fullName(row.artist).toLowerCase().includes(term) || (row.artist.cities || []).join(" ").toLowerCase().includes(term);
    const f = filter === "all" || (filter === "unassigned" && !row.currentTier) || (filter === "eligible" && row.eligibleTier && tierIndex(row.eligibleTier) > tierIndex(row.currentTier)) || row.currentTier === filter;
    return matches && f;
  });
  const counts = Object.fromEntries(ORDER.map(t => [t, rows.filter(r => r.currentTier === t).length])) as Record<TierKey, number>;
  const upgrades = rows.filter(r => r.eligibleTier && tierIndex(r.eligibleTier) > tierIndex(r.currentTier)).length;
  const unassigned = rows.filter(r => !r.currentTier).length;

  async function decideTier() {
    if (!selected || !reason.trim()) return;
    setSaving(true);
    const { error: rpcError } = await supabase.rpc("admin_set_mua_tier", {
      p_mua_id: selected.artist.id, p_new_tier: newTier, p_reason: reason.trim(),
      p_metrics_snapshot: selected.metrics as unknown as Record<string, unknown>
    });
    setSaving(false);
    if (rpcError) { setError(rpcError.message); return; }
    setSelected(null); setReason(""); await load();
  }

  return <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
    <header className="rounded-[2rem] border border-[#eadff5] bg-gradient-to-br from-[#fff8fc] via-white to-[#f8f2ff] p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a16c8a]">Beaura · Artist growth</p><h1 className="mt-3 text-4xl font-light tracking-[-0.07em] sm:text-6xl">Tier Management</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#6f6077]">Review artist performance, approve tier changes, and manage Beaura's recognition program.</p></div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#211823] px-5 py-3 text-sm text-white disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/>Refresh</button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
    <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-[#eee5ec] bg-white p-2">
      {(["overview","artists","history","settings"] as const).map(v => <button key={v} onClick={() => setTab(v)} className={`rounded-full px-4 py-2 text-sm capitalize ${tab===v?"bg-[#211823] text-white":"text-[#716572] hover:bg-[#faf7f9]"}`}>{v === "history" ? "Tier history" : v === "settings" ? "Tier settings" : v === "artists" ? "All artists" : "Overview"}</button>)}
    </nav>
    {loading ? <div className="rounded-2xl border bg-white p-10 text-center text-sm text-[#6f6077]">Loading tier data…</div> : <>
      {tab === "overview" && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <MetricCard label="Artists" value={rows.length} note="All artist profiles"/>
          {ORDER.map(t => <MetricCard key={t} label={LABELS[t]} value={counts[t]} note="Currently assigned"/> )}
          <MetricCard label="Upgrade eligible" value={upgrades} note="Awaiting admin decision"/>
          <MetricCard label="Unassigned" value={unassigned} note="No recognized tier"/>
        </section>
        <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-medium">Needs admin review</h2><p className="mt-1 text-sm text-[#897b87]">Artists who currently qualify for a higher tier.</p></div><button onClick={() => setTab("artists")} className="text-sm text-purple-700">View all artists</button></div>
          <div className="mt-4 divide-y divide-[#f0e8f2]">
            {rows.filter(r => r.eligibleTier && tierIndex(r.eligibleTier)>tierIndex(r.currentTier)).slice(0,8).map(r => <ArtistListRow key={r.artist.id} row={r} onReview={() => {setSelected(r);setNewTier(r.eligibleTier || "bronze");}} />)}
            {!upgrades && <p className="py-8 text-center text-sm text-[#897b87]">No upgrade recommendations right now.</p>}
          </div>
        </section>
      </>}
      {tab === "artists" && <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a99ba7]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search artist or city…" className="h-11 w-full rounded-full border border-[#eee5ec] bg-[#fffafc] pl-10 pr-4 text-sm outline-none focus:border-[#bd8ca7]"/></div>
          <select value={filter} onChange={e=>setFilter(e.target.value)} className="h-11 rounded-full border border-[#eee5ec] bg-white px-4 text-sm"><option value="all">All artists</option><option value="unassigned">Unassigned</option><option value="eligible">Upgrade eligible</option>{ORDER.map(t=><option key={t} value={t}>{LABELS[t]}</option>)}</select>
        </div>
        <div className="mt-4 divide-y divide-[#f0e8f2]">{filtered.map(r=><ArtistListRow key={r.artist.id} row={r} onReview={()=>{setSelected(r);setNewTier(r.eligibleTier || r.currentTier || "bronze");}} />)}{!filtered.length&&<p className="py-10 text-center text-sm text-[#897b87]">No artists match this filter.</p>}</div>
      </section>}
      {tab === "history" && <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Tier decision history</h2><div className="mt-4 divide-y divide-[#f0e8f2]">{history.map(item=><div key={item.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{item.previous_tier || "Unassigned"} → {item.new_tier}</p><span className="text-xs text-[#897b87]">{new Date(item.created_at).toLocaleString()}</span></div><p className="mt-1 text-xs text-[#897b87]">{item.action} · {item.reason}</p><p className="mt-1 text-[11px] text-[#a195a0]">Artist ID: {item.mua_id} · Admin: {item.admin_user_id}</p></div>)}{!history.length&&<p className="py-8 text-sm text-[#897b87]">No tier decisions have been recorded yet.</p>}</div></section>}
      {tab === "settings" && <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Tier requirements & benefits</h2><p className="mt-1 text-sm text-[#897b87]">Current rules are stored in the database. Editing them will be enabled after the eligibility definitions and profile-completion checklist are reviewed.</p><div className="mt-5 grid gap-4 md:grid-cols-2">{tiers.map(t=><article key={t.tier_key} className="rounded-2xl border border-[#eee5ec] p-4"><div className="flex items-center justify-between"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${TIER_STYLE[t.tier_key]}`}>{t.display_name}</span><span className="text-xs text-[#897b87]">{t.is_active?"Active":"Inactive"}</span></div><p className="mt-3 text-sm text-[#6f6077]">{t.description}</p><ul className="mt-3 space-y-1 text-xs text-[#716572]">{Object.entries(t.requirements).map(([k,v])=><li key={k}>{k.replaceAll("_"," ")}: {String(v)}</li>)}</ul><p className="mt-3 text-xs font-medium">Benefits</p><ul className="mt-1 space-y-1 text-xs text-[#716572]">{t.benefits.map(b=><li key={b}>• {b}</li>)}</ul></article>)}</div></section>}
    </>}
    {selected && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#211823]/45 p-3 sm:items-center"><div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[2rem] bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-[0.16em] text-purple-700">Admin tier decision</p><h2 className="mt-2 text-2xl font-light">{fullName(selected.artist)}</h2></div><button onClick={()=>setSelected(null)} className="rounded-full border px-3 py-1 text-sm">Close</button></div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"><SmallMetric label="Completed" value={selected.metrics.completed}/><SmallMetric label="Rating" value={selected.metrics.rating?.toFixed(2) || "No rating"}/><SmallMetric label="Reviews" value={selected.metrics.reviews}/><SmallMetric label="MUA cancellation" value={selected.metrics.cancellationRate===null?"N/A":selected.metrics.cancellationRate.toFixed(1)+"%"}/><SmallMetric label="Profile completion" value={selected.metrics.profileCompletion+"%"}/><SmallMetric label="Verified" value={selected.metrics.verified?"Yes":"No"}/></div>
      <label className="mt-5 block text-xs font-medium text-[#716572]">Assign tier</label><select value={newTier} onChange={e=>setNewTier(e.target.value as TierKey)} className="mt-2 h-12 w-full rounded-xl border border-[#eee5ec] bg-white px-3 text-sm">{ORDER.map(t=><option key={t} value={t}>{LABELS[t]}</option>)}</select>
      <label className="mt-4 block text-xs font-medium text-[#716572]">Decision reason (required)</label><textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} placeholder="Explain why this tier is being assigned…" className="mt-2 w-full rounded-xl border border-[#eee5ec] p-3 text-sm outline-none focus:border-[#bd8ca7]"/>
      <button onClick={()=>void decideTier()} disabled={saving||!reason.trim()} className="mt-5 h-12 w-full rounded-full bg-[#211823] text-sm font-medium text-white disabled:opacity-50">{saving?"Saving decision…":"Confirm tier change"}</button>
      <p className="mt-3 text-[11px] leading-5 text-[#9a8d98]">This action changes the artist's active tier and writes an immutable admin decision record.</p>
    </div></div>}
  </main>;
}

function ArtistListRow({row,onReview}:{row:ArtistRow;onReview:()=>void}) {
  const upgrade = row.eligibleTier && tierIndex(row.eligibleTier)>tierIndex(row.currentTier);
  return <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-medium">{fullName(row.artist)}</p><p className="mt-1 text-xs text-[#897b87]">{row.metrics.completed} completed · {row.metrics.rating?.toFixed(1) || "No rating"} rating · {row.metrics.profileCompletion}% profile</p><div className="mt-2 flex flex-wrap gap-2"><span className={`rounded-full px-2.5 py-1 text-[11px] ${row.currentTier?TIER_STYLE[row.currentTier]:"bg-slate-50 text-slate-500"}`}>{row.currentTier?LABELS[row.currentTier]:"Unassigned"}</span>{upgrade&&<span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] text-emerald-700">Eligible for {LABELS[row.eligibleTier!]}</span>}</div></div><button onClick={onReview} className="rounded-full border border-[#e7dce4] px-4 py-2 text-xs font-medium hover:bg-[#faf7f9]">Review / change tier</button></div>;
}
function SmallMetric({label,value}:{label:string;value:string|number}){return <div className="rounded-xl bg-[#faf7f9] p-3"><p className="text-[10px] uppercase text-[#95879a]">{label}</p><p className="mt-1 text-lg">{value}</p></div>}
