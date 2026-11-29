"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { RefreshCw, Search } from "lucide-react";

type TierKey = "bronze" | "silver" | "gold" | "elite";
type Tier = { tier_key: TierKey; display_name: string; description: string; sort_order: number; requirements: Record<string, unknown>; benefits: string[]; is_active: boolean };
type Artist = { id: string; first_name: string | null; last_name: string | null; beaura_tier: string | null; verified: boolean | null; cities: string[] | null };
type Request = { id: string; mua_id: string; request_type: string; from_tier: string | null; to_tier: string | null; status: string; request_reason: string; metrics_snapshot: Record<string, any>; created_at: string; decision_reason?: string | null };
type Grace = { id: string; mua_id: string; current_tier: string; recommended_tier: string | null; grace_started_at: string; grace_ends_at: string; status: string; metrics_snapshot: Record<string, any> };
type History = { id: string; mua_id: string; previous_tier: string | null; new_tier: string | null; action: string; decision: string; reason: string; admin_user_id: string; created_at: string };
const ORDER: TierKey[] = ["bronze","silver","gold","elite"];
const pretty = (s: string | null | undefined) => s ? s.charAt(0).toUpperCase()+s.slice(1) : "Unassigned";
const nameOf = (a?: Artist) => a ? `${a.first_name || ""} ${a.last_name || ""}`.trim() || "Artist" : "Artist";
const badge: Record<TierKey,string> = { bronze:"bg-[#f7eee7] text-[#95613d]", silver:"bg-slate-100 text-slate-700", gold:"bg-amber-50 text-amber-800", elite:"bg-[#eeeaf5] text-[#55436f]" };
const moneylessMetrics = (m: Record<string,any>) => [
  ["Completed bookings",m.completed_bookings ?? 0],["Rating",m.average_rating == null ? "—" : Number(m.average_rating).toFixed(2)],
  ["Reviews",m.review_count ?? 0],["MUA cancellations",m.mua_cancellations ?? 0],
  ["Cancellation rate",m.cancellation_rate == null ? "N/A" : `${m.cancellation_rate}%`],
  ["Profile completion",`${m.profile_completion ?? 0}%`],["Verified",m.verified ? "Yes" : "No"]
];

export default function TierManagementPage() {
  const [tiers,setTiers]=useState<Tier[]>([]);
  const [artists,setArtists]=useState<Artist[]>([]);
  const [requests,setRequests]=useState<Request[]>([]);
  const [graces,setGraces]=useState<Grace[]>([]);
  const [history,setHistory]=useState<History[]>([]);
  const [evaluations,setEvaluations]=useState<Record<string,any>>({});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [tab,setTab]=useState("overview");
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState<Request|null>(null);
  const [decision,setDecision]=useState<"approve"|"reject">("approve");
  const [reason,setReason]=useState("");
  const [overrideArtist,setOverrideArtist]=useState<Artist|null>(null);
  const [overrideTier,setOverrideTier]=useState<string>("bronze");
  const [overrideReason,setOverrideReason]=useState("");
  const [editingTier,setEditingTier]=useState<TierKey|null>(null);
  const [requirementsText,setRequirementsText]=useState("");
  const [benefitsText,setBenefitsText]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    const { error: refreshError } = await supabase.rpc("admin_refresh_mua_tier_evaluations");
    if (refreshError) setError(refreshError.message);
    const [t,a,r,g,h,e]=await Promise.all([
      supabase.from("beaura_tier_definitions").select("*").order("sort_order"),
      supabase.from("mua_profiles").select("id,first_name,last_name,beaura_tier,verified,cities").order("created_at",{ascending:false}),
      supabase.from("mua_tier_change_requests").select("*").order("created_at",{ascending:false}).limit(300),
      supabase.from("mua_tier_downgrade_grace").select("*").in("status",["grace_period","review_due"]).order("grace_ends_at"),
      supabase.from("mua_tier_history").select("*").order("created_at",{ascending:false}).limit(200),
      supabase.from("mua_tier_evaluations").select("mua_id,current_tier,recommended_tier,metrics_snapshot,evaluated_at")
    ]);
    const errors=[t.error,a.error,r.error,g.error,h.error,e.error].filter(Boolean);
    if(errors.length)setError(errors.map(x=>x?.message).join(" · "));
    setTiers((t.data||[]) as Tier[]);setArtists((a.data||[]) as Artist[]);
    setRequests((r.data||[]) as Request[]);setGraces((g.data||[]) as Grace[]);
    setHistory((h.data||[]) as History[]);
    setEvaluations(Object.fromEntries((e.data||[]).map((x:any)=>[x.mua_id,x])));
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  const artistMap=Object.fromEntries(artists.map(a=>[a.id,a]));
  const pending=requests.filter(r=>r.status==="pending");
  const upgrades=pending.filter(r=>r.request_type!=="downgrade");
  const downgrades=pending.filter(r=>r.request_type==="downgrade");
  const unassigned=artists.filter(a=>!a.beaura_tier || !ORDER.includes(a.beaura_tier.toLowerCase() as TierKey)).length;
  const filteredArtists=artists.filter(a=>nameOf(a).toLowerCase().includes(search.toLowerCase()) || (a.cities||[]).join(" ").toLowerCase().includes(search.toLowerCase()));

  async function refreshEvaluations(){
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("admin_refresh_mua_tier_evaluations");
    if(e)setError(e.message);
    await load();setBusy(false);
  }
  async function submitDecision(){
    if(!selected||!reason.trim())return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("admin_decide_mua_tier_change",{p_request_id:selected.id,p_decision:decision,p_reason:reason.trim()});
    if(e)setError(e.message);else{setSelected(null);setReason("");}
    await load();setBusy(false);
  }
  async function submitOverride(){
    if(!overrideArtist||!overrideReason.trim())return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("admin_override_mua_tier",{p_mua_id:overrideArtist.id,p_new_tier:overrideTier||null,p_reason:overrideReason.trim()});
    if(e)setError(e.message);else{setOverrideArtist(null);setOverrideReason("");}
    await load();setBusy(false);
  }
  async function saveTier(tier:Tier){
    let requirements:Record<string,unknown>;let benefits:string[];
    try{requirements=JSON.parse(requirementsText);benefits=JSON.parse(benefitsText);if(!Array.isArray(benefits)||!benefits.every(x=>typeof x==="string"))throw new Error("Benefits must be a JSON array of strings.");}
    catch(e){setError(e instanceof Error?e.message:"Invalid settings JSON.");return;}
    setBusy(true);setError("");
    const {error:e}=await supabase.from("beaura_tier_definitions").update({requirements,benefits,updated_at:new Date().toISOString()}).eq("tier_key",tier.tier_key);
    if(e)setError(e.message);else setEditingTier(null);
    await load();setBusy(false);
  }
  const metricCard=(label:string,value:number|string,note:string)=><div key={label} className="rounded-2xl border border-[#eee5ec] bg-white p-4"><p className="text-xs text-[#897b87]">{label}</p><p className="mt-2 text-3xl font-light">{value}</p><p className="mt-1 text-xs text-[#a195a0]">{note}</p></div>;

  return <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
    <header className="rounded-[2rem] border border-[#eadff5] bg-gradient-to-br from-[#fff8fc] via-white to-[#f8f2ff] p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a16c8a]">Beaura · Artist growth</p><h1 className="mt-3 text-4xl font-light tracking-[-0.07em] sm:text-6xl">Tier Management</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#6f6077]">Server-calculated eligibility, admin decisions, downgrade grace periods and tier history.</p></div><button onClick={()=>void refreshEvaluations()} disabled={busy||loading} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#211823] px-5 py-3 text-sm text-white disabled:opacity-50"><RefreshCw size={15} className={busy?"animate-spin":""}/>Recalculate eligibility</button></div>
    </header>
    {error&&<p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
    <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-[#eee5ec] bg-white p-2">{["overview","upgrade requests","downgrade reviews","all artists","tier settings","tier history"].map(x=><button key={x} onClick={()=>setTab(x)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm capitalize ${tab===x?"bg-[#211823] text-white":"text-[#716572] hover:bg-[#faf7f9]"}`}>{x}</button>)}</nav>
    {loading?<div className="rounded-2xl border bg-white p-10 text-center text-sm">Loading tier data…</div>:<>
      {tab==="overview"&&<><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{metricCard("Total artists",artists.length,"All MUA profiles")}{metricCard("Upgrade / assignment requests",upgrades.length,"Awaiting approval")}{metricCard("Downgrade reviews",downgrades.length,"Grace period elapsed")}{metricCard("In grace period",graces.filter(g=>g.status==="grace_period").length,"30-day recovery window")}{metricCard("Unassigned artists",unassigned,"No tier assigned yet")}</section>
        <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Pending admin decisions</h2><div className="mt-4 divide-y divide-[#f0e8f2]">{pending.slice(0,12).map(r=><RequestRow key={r.id} request={r} artist={artistMap[r.mua_id]} onReview={()=>{setSelected(r);setDecision("approve");setReason("");}}/>)}{!pending.length&&<p className="py-8 text-center text-sm text-[#897b87]">No pending tier decisions. Run a fresh eligibility calculation when needed.</p>}</div></section>
      </>}
      {tab==="upgrade requests"&&<RequestList requests={upgrades} artistMap={artistMap} onReview={r=>{setSelected(r);setDecision("approve");setReason("");}} empty="No pending upgrade or Bronze assignment requests."/>}
      {tab==="downgrade reviews"&&<section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Downgrade reviews</h2><p className="mt-1 text-sm text-[#897b87]">Artists remain on their current tier during the 30-day grace period. Admin review appears after the grace period, or immediately if verification is revoked.</p><div className="mt-4 divide-y divide-[#f0e8f2]">{graces.map(g=><div key={g.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{nameOf(artistMap[g.mua_id])}</p><p className="mt-1 text-xs text-[#897b87]">{pretty(g.current_tier)} → {pretty(g.recommended_tier)} · {g.status==="review_due"?"Review due":`Grace ends ${new Date(g.grace_ends_at).toLocaleDateString()}`}</p></div><span className="rounded-full bg-[#f7f3fa] px-3 py-1 text-xs">{g.status}</span></div><div className="mt-3 grid gap-2 sm:grid-cols-3">{moneylessMetrics(g.metrics_snapshot).map(([l,v])=><p key={String(l)} className="rounded-xl bg-[#faf7f9] p-2 text-xs"><span className="text-[#897b87]">{l}</span><br/><strong>{v}</strong></p>)}</div></div>)}{!graces.length&&<p className="py-8 text-center text-sm text-[#897b87]">No active downgrade grace periods.</p>}</div><div className="mt-6 border-t pt-5"><h3 className="font-medium">Downgrade requests awaiting decision</h3><div className="mt-3 divide-y">{downgrades.map(r=><RequestRow key={r.id} request={r} artist={artistMap[r.mua_id]} onReview={()=>{setSelected(r);setDecision("approve");setReason("");}}/>)}{!downgrades.length&&<p className="py-5 text-sm text-[#897b87]">No downgrade decisions pending.</p>}</div></div></section>}
      {tab==="all artists"&&<section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-medium">All makeup artists</h2><div className="relative w-full sm:max-w-sm"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a99ba7]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search artist or city…" className="h-11 w-full rounded-full border pl-10 pr-4 text-sm"/></div></div><div className="mt-4 divide-y">{filteredArtists.map(a=>{const ev=evaluations[a.id];const current=a.beaura_tier as TierKey|null;return <div key={a.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{nameOf(a)}</p><p className="mt-1 text-xs text-[#897b87]">{(a.cities||[]).join(", ")||"No service areas"} · {a.verified?"Verified":"Not verified"}</p><div className="mt-2 flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1 text-xs ${current&&badge[current]?badge[current]:"bg-slate-50 text-slate-500"}`}>{pretty(current)}</span>{ev?.recommended_tier&&ev.recommended_tier!==current&&<span className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800">Recommended: {pretty(ev.recommended_tier)}</span>}</div></div><div className="flex items-center gap-2"><span className="text-xs text-[#897b87]">{ev?.metrics_snapshot?.profile_completion??"—"}% profile</span><button onClick={()=>{setOverrideArtist(a);setOverrideTier(current||"bronze");setOverrideReason("");}} className="rounded-full border px-4 py-2 text-xs">Manual override</button></div></div>})}</div></section>}
      {tab==="tier settings"&&<section className="grid gap-4 md:grid-cols-2">{tiers.map(t=><article key={t.tier_key} className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><div className="flex items-center justify-between"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge[t.tier_key]}`}>{t.display_name}</span><button onClick={()=>{setEditingTier(t.tier_key);setRequirementsText(JSON.stringify(t.requirements,null,2));setBenefitsText(JSON.stringify(t.benefits,null,2));}} className="text-sm text-purple-700">Edit rules & benefits</button></div><p className="mt-3 text-sm text-[#6f6077]">{t.description}</p><pre className="mt-3 overflow-auto rounded-xl bg-[#faf7f9] p-3 text-xs">{JSON.stringify(t.requirements,null,2)}</pre><ul className="mt-3 list-disc pl-5 text-xs text-[#716572]">{t.benefits.map(b=><li key={b}>{b}</li>)}</ul></article>)}</section>}
      {tab==="tier history"&&<section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Tier decision audit</h2><div className="mt-4 divide-y">{history.map(h=><div key={h.id} className="py-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-medium">{nameOf(artistMap[h.mua_id])} · {pretty(h.previous_tier)} → {pretty(h.new_tier)}</p><span className="text-xs text-[#897b87]">{new Date(h.created_at).toLocaleString()}</span></div><p className="mt-1 text-xs text-[#897b87]">{h.action} · {h.decision} · {h.reason}</p><p className="mt-1 text-[11px] text-[#a195a0]">Admin ID: {h.admin_user_id}</p></div>)}{!history.length&&<p className="py-8 text-sm text-[#897b87]">No tier decisions recorded yet.</p>}</div></section>}
    </>}
    {selected&&<Modal title={`${decision==="approve"?"Approve":"Reject"} ${selected.request_type} · ${nameOf(artistMap[selected.mua_id])}`} close={()=>setSelected(null)}><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{moneylessMetrics(selected.metrics_snapshot).map(([l,v])=><p key={String(l)} className="rounded-xl bg-[#faf7f9] p-3 text-xs"><span className="text-[#897b87]">{l}</span><br/><strong>{v}</strong></p>)}</div><p className="mt-4 text-sm">Requested tier: <strong>{pretty(selected.from_tier)} → {pretty(selected.to_tier)}</strong></p><label className="mt-4 block text-xs font-medium">Decision</label><select value={decision} onChange={e=>setDecision(e.target.value as "approve"|"reject")} className="mt-2 h-11 w-full rounded-xl border px-3 text-sm"><option value="approve">Approve</option><option value="reject">Reject</option></select><label className="mt-4 block text-xs font-medium">Reason (required)</label><textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border p-3 text-sm" placeholder="Record the reason for this decision…"/><button disabled={busy||!reason.trim()} onClick={()=>void submitDecision()} className="mt-4 h-11 w-full rounded-full bg-[#211823] text-sm text-white disabled:opacity-50">{busy?"Saving…":"Save admin decision"}</button></Modal>}
    {overrideArtist&&<Modal title={`Manual tier override · ${nameOf(overrideArtist)}`} close={()=>setOverrideArtist(null)}><label className="block text-xs font-medium">New tier</label><select value={overrideTier} onChange={e=>setOverrideTier(e.target.value)} className="mt-2 h-11 w-full rounded-xl border px-3 text-sm"><option value="">Remove tier assignment</option>{ORDER.map(t=><option key={t} value={t}>{pretty(t)}</option>)}</select><label className="mt-4 block text-xs font-medium">Reason (required)</label><textarea value={overrideReason} onChange={e=>setOverrideReason(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border p-3 text-sm" placeholder="Explain the override…"/><button disabled={busy||!overrideReason.trim()} onClick={()=>void submitOverride()} className="mt-4 h-11 w-full rounded-full bg-[#211823] text-sm text-white disabled:opacity-50">Save override</button></Modal>}
    {editingTier&&<Modal title={`Edit ${pretty(editingTier)} tier`} close={()=>setEditingTier(null)}><label className="block text-xs font-medium">Requirements (JSON)</label><textarea value={requirementsText} onChange={e=>setRequirementsText(e.target.value)} rows={8} className="mt-2 w-full rounded-xl border p-3 font-mono text-xs"/><label className="mt-4 block text-xs font-medium">Benefits (JSON array of strings)</label><textarea value={benefitsText} onChange={e=>setBenefitsText(e.target.value)} rows={5} className="mt-2 w-full rounded-xl border p-3 font-mono text-xs"/><button disabled={busy} onClick={()=>{const t=tiers.find(x=>x.tier_key===editingTier);if(t)void saveTier(t);}} className="mt-4 h-11 w-full rounded-full bg-[#211823] text-sm text-white disabled:opacity-50">Save tier settings</button></Modal>}
  </main>;
}

function RequestList({requests,artistMap,onReview,empty}:{requests:Request[];artistMap:Record<string,Artist>;onReview:(r:Request)=>void;empty:string}){
 return <section className="rounded-[1.7rem] border border-[#eee5ec] bg-white p-5"><h2 className="text-xl font-medium">Pending requests</h2><div className="mt-4 divide-y">{requests.map(r=><RequestRow key={r.id} request={r} artist={artistMap[r.mua_id]} onReview={()=>onReview(r)}/>)}{!requests.length&&<p className="py-8 text-center text-sm text-[#897b87]">{empty}</p>}</div></section>;
}
function RequestRow({request,artist,onReview}:{request:Request;artist?:Artist;onReview:()=>void}){
 return <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{nameOf(artist)}</p><p className="mt-1 text-xs text-[#897b87]">{pretty(request.from_tier)} → {pretty(request.to_tier)} · {request.request_type} · {new Date(request.created_at).toLocaleDateString()}</p><p className="mt-1 text-xs text-[#897b87]">{moneylessMetrics(request.metrics_snapshot).map(([l,v])=>`${l}: ${v}`).join(" · ")}</p></div><button onClick={onReview} className="rounded-full border px-4 py-2 text-xs">Review decision</button></div>;
}
function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 return <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#211823]/45 p-3 sm:items-center"><div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[2rem] bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-3"><h2 className="text-xl font-medium">{title}</h2><button onClick={close} className="rounded-full border px-3 py-1 text-sm">Close</button></div>{children}</div></div>;
}
