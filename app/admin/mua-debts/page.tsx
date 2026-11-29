"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { RefreshCw, Wallet } from "lucide-react";

type Debt = {
  id:string; mua_id:string; booking_id:string; original_amount:number;
  remaining_amount:number; reason:string; status:string; created_at:string;
};
type Artist = { id:string; first_name:string|null; last_name:string|null };
type Repayment = {
  id:string; debt_id:string; mua_id:string; booking_id:string; amount:number;
  repayment_method:string; transfer_reference:string|null; created_at:string;
  admin_notes:string|null;
};

export default function MuaDebtsPage(){
  const [debts,setDebts]=useState<Debt[]>([]);
  const [artists,setArtists]=useState<Record<string,Artist>>({});
  const [repayments,setRepayments]=useState<Repayment[]>([]);
  const [amounts,setAmounts]=useState<Record<string,string>>({});
  const [refs,setRefs]=useState<Record<string,string>>({});
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [message,setMessage]=useState<string|null>(null);

  const load=useCallback(async()=>{
    setLoading(true);setError(null);
    const [debtRes,repaymentRes]=await Promise.all([
      supabase.from("mua_debts").select("*").order("created_at",{ascending:false}),
      supabase.from("mua_debt_repayments").select("*").order("created_at",{ascending:false}).limit(100)
    ]);
    if(debtRes.error){setError(debtRes.error.message);setLoading(false);return;}
    if(repaymentRes.error){setError(repaymentRes.error.message);setLoading(false);return;}
    const debtRows=(debtRes.data||[]) as Debt[];
    setDebts(debtRows);setRepayments((repaymentRes.data||[]) as Repayment[]);
    const ids=[...new Set(debtRows.map(d=>d.mua_id))];
    if(ids.length){
      const artistRes=await supabase.from("mua_profiles").select("id,first_name,last_name").in("id",ids);
      if(artistRes.error)setError(artistRes.error.message);
      else setArtists(Object.fromEntries(((artistRes.data||[]) as Artist[]).map(a=>[a.id,a])));
    }else setArtists({});
    setLoading(false);
  },[]);

  useEffect(()=>{void load();const channel=supabase.channel("admin-mua-debt-ledger")
    .on("postgres_changes",{event:"*",schema:"public",table:"mua_debts"},()=>void load())
    .on("postgres_changes",{event:"*",schema:"public",table:"mua_debt_repayments"},()=>void load())
    .subscribe();return()=>{void supabase.removeChannel(channel);};},[load]);

  async function recordRepayment(debt:Debt){
    const amount=Number(amounts[debt.id]);
    const reference=(refs[debt.id]||"").trim();
    if(!Number.isFinite(amount)||amount<=0||amount>Number(debt.remaining_amount)){
      setError("Enter an amount greater than zero and no higher than the outstanding debt.");return;
    }
    if(!reference){setError("Enter the transfer reference for the direct repayment.");return;}
    if(!window.confirm(`Record ${money(amount)} as received from this MUA?`))return;
    setBusy(debt.id);setError(null);setMessage(null);
    const {data,error:saveError}=await supabase.rpc("admin_record_mua_debt_repayment",{
      p_debt_id:debt.id,p_amount:amount,p_transfer_reference:reference,
      p_admin_notes:(notes[debt.id]||"").trim()||null
    });
    if(saveError)setError(saveError.message);
    else{
      const result=data as {remaining_amount:number};
      setMessage(result.remaining_amount===0?"Repayment recorded. Debt fully repaid; the historical record remains available.":`Repayment recorded. ${money(result.remaining_amount)} remains outstanding.`);
      setAmounts(old=>({...old,[debt.id]:""}));setRefs(old=>({...old,[debt.id]:""}));setNotes(old=>({...old,[debt.id]:""}));
      await load();
    }
    setBusy(null);
  }

  const money=(v:number|null|undefined)=>`EGP ${Number(v||0).toLocaleString("en-EG",{maximumFractionDigits:2})}`;
  const openDebts=debts.filter(d=>Number(d.remaining_amount)>0);
  const totalOutstanding=openDebts.reduce((sum,d)=>sum+Number(d.remaining_amount||0),0);

  return <main className="mx-auto max-w-6xl space-y-6 text-[#211823]">
    <header className="rounded-[2rem] border border-[#eadfe5] bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-6 shadow-sm sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a36f8c]">Beaura · Finance</p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-4xl font-light tracking-[-0.07em] sm:text-5xl">MUA debts</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#756975]">Track cancellation debts based only on money actually received by the artist. Record direct repayments here; automatic deductions from future pending deposits are recorded in the deposit ledger.</p></div>
        <button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#eadfe5] bg-white px-5 py-3 text-sm"><RefreshCw size={15} className={loading?"animate-spin":""}/>Refresh</button>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#f0e7ed] bg-white p-4"><p className="text-xs text-[#8b7d89]">Open debts</p><p className="mt-1 text-2xl font-semibold">{openDebts.length}</p></div>
        <div className="rounded-2xl border border-[#f0e7ed] bg-white p-4"><p className="text-xs text-[#8b7d89]">Outstanding total</p><p className="mt-1 text-2xl font-semibold">{money(totalOutstanding)}</p></div>
        <div className="rounded-2xl border border-[#f0e7ed] bg-white p-4"><p className="text-xs text-[#8b7d89]">Repayment records</p><p className="mt-1 text-2xl font-semibold">{repayments.length}</p></div>
      </div>
    </header>
    {error&&<p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {message&&<p role="status" className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    {loading?<div className="rounded-2xl border border-[#eadff5] bg-white p-8 text-sm text-[#6f6077]">Loading debt ledger…</div>
    :debts.length===0?<div className="rounded-2xl border border-dashed border-[#eadff5] bg-white p-10 text-center"><Wallet className="mx-auto text-purple-700"/><h2 className="mt-3 text-xl font-medium">No MUA debts recorded</h2><p className="mt-2 text-sm text-[#6f6077]">Debts will appear when an artist cancels after receiving a deposit transfer.</p></div>
    :<div className="space-y-4">{debts.map(debt=>{const artist=artists[debt.mua_id];const name=`${artist?.first_name||""} ${artist?.last_name||""}`.trim()||debt.mua_id;return <article key={debt.id} className="rounded-[1.8rem] border border-[#eadfe5] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs uppercase tracking-[0.14em] text-[#a36f8c]">{debt.status.replaceAll("_"," ")}</p><h2 className="mt-2 text-xl font-medium">{name}</h2><p className="mt-1 text-sm text-[#756975]">Booking #{debt.booking_id.slice(0,8).toUpperCase()}</p><p className="mt-2 text-sm text-[#756975]">{debt.reason}</p><p className="mt-1 text-xs text-[#988b96]">Created {new Date(debt.created_at).toLocaleString()}</p></div><div className="rounded-xl bg-[#fff8fb] px-4 py-3 sm:text-right"><p className="text-xs text-[#a08798]">Original debt</p><p className="text-lg font-semibold">{money(debt.original_amount)}</p><p className="mt-2 text-xs text-[#a08798]">Outstanding</p><p className="text-2xl font-semibold">{money(debt.remaining_amount)}</p></div></div>
      {Number(debt.remaining_amount)>0&&<div className="mt-5 grid gap-3 rounded-2xl bg-[#fffafc] p-4 lg:grid-cols-[0.7fr_1fr_1fr_auto]">
        <label className="text-xs text-[#6f6077]">Amount received<input type="number" min="0.01" max={debt.remaining_amount} step="0.01" value={amounts[debt.id]||""} onChange={e=>setAmounts(old=>({...old,[debt.id]:e.target.value}))} placeholder={String(debt.remaining_amount)} className="mt-2 w-full rounded-xl border border-[#eadff5] bg-white px-3 py-3 text-sm"/></label>
        <label className="text-xs text-[#6f6077]">Transfer reference *<input value={refs[debt.id]||""} onChange={e=>setRefs(old=>({...old,[debt.id]:e.target.value}))} placeholder="InstaPay / bank reference" className="mt-2 w-full rounded-xl border border-[#eadff5] bg-white px-3 py-3 text-sm"/></label>
        <label className="text-xs text-[#6f6077]">Admin notes<input value={notes[debt.id]||""} onChange={e=>setNotes(old=>({...old,[debt.id]:e.target.value}))} placeholder="Optional" className="mt-2 w-full rounded-xl border border-[#eadff5] bg-white px-3 py-3 text-sm"/></label>
        <button onClick={()=>void recordRepayment(debt)} disabled={busy===debt.id||!!busy} className="self-end rounded-full bg-[#211823] px-5 py-3 text-sm text-white disabled:opacity-50">{busy===debt.id?"Saving…":Number(amounts[debt.id]||0)>=Number(debt.remaining_amount)?"Mark as Repaid & Clear Debt":"Record repayment"}</button>
      </div>}
    </article>})}</div>}
    <section className="rounded-[1.8rem] border border-[#eadff5] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-medium">Repayment history</h2><p className="mt-1 text-sm text-[#756975]">A permanent audit trail of direct repayments and future-deposit deductions.</p>
      <div className="mt-4 space-y-2">{repayments.length===0?<p className="rounded-xl border border-dashed border-[#eadff5] p-4 text-sm text-[#756975]">No repayments recorded yet.</p>:repayments.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f0e7ed] p-3 text-sm"><div><p className="font-medium">{money(r.amount)} · {r.repayment_method.replaceAll("_"," ")}</p><p className="mt-1 text-xs text-[#756975]">Booking #{r.booking_id.slice(0,8)} · {new Date(r.created_at).toLocaleString()}</p>{r.transfer_reference&&<p className="mt-1 text-xs text-[#756975]">Reference: {r.transfer_reference}</p>}</div><span className="text-xs text-[#8b7d89]">{r.admin_notes||"Recorded"}</span></div>)}</div>
    </section>
  </main>;
}
