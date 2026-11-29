"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, CalendarCheck, CreditCard, RefreshCw, Users, Wallet } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Booking={id:string;created_at:string;status:string|null;total_price:number|null;platform_fee:number|null;payment_status:string|null;payment_proof_status:string|null;booking_date:string|null};
function money(v:number){return "EGP "+v.toLocaleString("en-EG",{maximumFractionDigits:2});}
function Metric({label,value,detail}:{label:string;value:string|number;detail:string}){return <article className="rounded-2xl border border-[#eadfe5] bg-white p-5 shadow-sm"><p className="text-xs text-[#887b86]">{label}</p><p className="mt-2 text-3xl font-light tracking-tight text-[#2b202a]">{value}</p><p className="mt-2 text-xs text-[#9a8d98]">{detail}</p></article>}

export default function AdminKpiMatrixPage(){
 const [bookings,setBookings]=useState<Booking[]>([]);
 const [brides,setBrides]=useState(0);const [muas,setMuas]=useState(0);const [pendingMuas,setPendingMuas]=useState(0);
 const [deposits,setDeposits]=useState(0);const [debts,setDebts]=useState(0);const [support,setSupport]=useState(0);const [reports,setReports]=useState(0);
 const [loading,setLoading]=useState(true);const [error,setError]=useState<string|null>(null);
 const load=useCallback(async()=>{
  setLoading(true);setError(null);
  const [b,br,m,pm,d,db,s,r]=await Promise.all([
   supabase.from("bookings").select("id,created_at,status,total_price,platform_fee,payment_status,payment_proof_status,booking_date").order("created_at",{ascending:false}),
   supabase.from("bride_profiles").select("*",{count:"exact",head:true}),
   supabase.from("mua_profiles").select("*",{count:"exact",head:true}).eq("verified",true).eq("status","active"),
   supabase.from("mua_profiles").select("*",{count:"exact",head:true}).eq("verified",false).eq("status","active"),
   supabase.from("booking_deposit_transfers").select("*",{count:"exact",head:true}).eq("status","pending"),
   supabase.from("mua_debts").select("*",{count:"exact",head:true}).gt("remaining_amount",0),
   supabase.from("support_tickets").select("*",{count:"exact",head:true}).eq("status","open"),
   supabase.from("reports").select("*",{count:"exact",head:true}).neq("status","resolved")
  ]);
  const errors=[b.error,br.error,m.error,pm.error,d.error,db.error,s.error,r.error].filter(Boolean);
  if(errors.length)setError(errors.map(e=>e?.message).join(" · "));
  setBookings((b.data||[]) as Booking[]);setBrides(br.count||0);setMuas(m.count||0);setPendingMuas(pm.count||0);setDeposits(d.count||0);setDebts(db.count||0);setSupport(s.count||0);setReports(r.count||0);setLoading(false);
 },[]);
 useEffect(()=>{void load();const ch=supabase.channel("admin-kpi-matrix").on("postgres_changes",{event:"*",schema:"public",table:"bookings"},()=>void load()).on("postgres_changes",{event:"*",schema:"public",table:"mua_profiles"},()=>void load()).on("postgres_changes",{event:"*",schema:"public",table:"booking_deposit_transfers"},()=>void load()).on("postgres_changes",{event:"*",schema:"public",table:"mua_debts"},()=>void load()).subscribe();return()=>{void supabase.removeChannel(ch);};},[load]);
 const activeBookings=bookings.filter(b=>!String(b.status||"").startsWith("cancelled")&&b.status!=="completed");
 const cancelled=bookings.filter(b=>String(b.status||"").startsWith("cancelled"));
 const completed=bookings.filter(b=>b.status==="completed");
 const gross=bookings.filter(b=>!String(b.status||"").startsWith("cancelled")).reduce((n,b)=>n+Number(b.total_price||0),0);
 const platform=bookings.filter(b=>!String(b.status||"").startsWith("cancelled")).reduce((n,b)=>n+Number(b.platform_fee||0),0);
 const pendingProofs=bookings.filter(b=>b.payment_proof_status==="pending_review").length;
 const cairoMonth=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit"}).format(new Date());
 const monthBookings=bookings.filter(b=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit"}).format(new Date(b.created_at))===cairoMonth).length;
 return <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
  <header className="rounded-[2rem] border border-[#eadfe5] bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-7 shadow-sm"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a36f8c]">Beaura · Performance</p><div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="text-4xl font-light tracking-[-0.06em] sm:text-5xl">KPI matrix</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#756975]">A live operating snapshot across marketplace activity, customers, artists, finance and customer care.</p></div><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#eadfe5] bg-white px-4 py-3 text-sm"><RefreshCw size={15} className={loading?"animate-spin":""}/>Refresh</button></div></header>
  {error&&<p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
  {loading?<div className="rounded-2xl border bg-white p-10 text-sm">Loading KPI matrix…</div>:<>
   <section><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Activity size={16}/>Marketplace & bookings</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Total bookings" value={bookings.length} detail="All booking records"/><Metric label="Active bookings" value={activeBookings.length} detail="Not canceled or completed"/><Metric label="Completed bookings" value={completed.length} detail="Marked completed"/><Metric label="Canceled bookings" value={cancelled.length} detail="Require recovery review"/></div></section>
   <section><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users size={16}/>Marketplace community</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Bride accounts" value={brides} detail="Registered customers"/><Metric label="Active verified MUAs" value={muas} detail="Approved artist profiles"/><Metric label="Pending artist approvals" value={pendingMuas} detail="Waiting for review"/><Metric label="Bookings this month" value={monthBookings} detail="Created in Cairo calendar month"/></div></section>
   <section><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Wallet size={16}/>Finance & care</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Booking value (non-canceled)" value={money(gross)} detail="Sum of booking total_price"/><Metric label="Recorded platform fees" value={money(platform)} detail="Sum of booking platform_fee"/><Metric label="Pending deposit transfers" value={deposits} detail="Awaiting admin transfer"/><Metric label="Outstanding MUA debts" value={debts} detail="Debt records with balance due"/><Metric label="Pending payment proofs" value={pendingProofs} detail="Awaiting review"/><Metric label="Open support tickets" value={support} detail="Customer care queue"/><Metric label="Unresolved reports" value={reports} detail="Reports not marked resolved"/></div></section>
   <section className="rounded-2xl border border-[#eadfe5] bg-white p-5"><div className="flex flex-wrap gap-3 text-sm"><Link href="/admin/bookings" className="rounded-full bg-[#f8f1f5] px-4 py-2">Bookings</Link><Link href="/admin/cancellation-requests" className="rounded-full bg-[#f8f1f5] px-4 py-2">Canceled bookings</Link><Link href="/admin/finance" className="rounded-full bg-[#f8f1f5] px-4 py-2">Finance</Link><Link href="/admin/support" className="rounded-full bg-[#f8f1f5] px-4 py-2">Support</Link></div></section>
  </>}
 </main>;
}
