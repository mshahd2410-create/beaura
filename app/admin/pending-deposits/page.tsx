"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Transfer = { id:string; booking_id:string; mua_id:string; amount:number; status:string; created_at:string; transfer_reference:string|null; bride_funded_amount:number|null; beaura_funded_amount:number|null };
type Booking = { id:string; booking_reference?:string|null; booking_date:string; booking_time:string; travel_fee:number|null; location:string|null; status:string|null };
type Artist = { id:string; first_name:string|null; last_name:string|null };
type TransferPreview = { gross_amount:number; outstanding_debt:number; debt_deduction_amount:number; net_transfer_amount:number };

export default function PendingDepositsPage() {
  const [items,setItems]=useState<Transfer[]>([]);
  const [bookings,setBookings]=useState<Record<string,Booking>>({});
  const [artists,setArtists]=useState<Record<string,Artist>>({});
  const [refs,setRefs]=useState<Record<string,string>>({});
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [previews,setPreviews]=useState<Record<string,TransferPreview>>({});
  const [previewBusy,setPreviewBusy]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [message,setMessage]=useState<string|null>(null);

  const load=useCallback(async()=>{
    setLoading(true); setError(null);
    const {data,error:loadError}=await supabase.from("booking_deposit_transfers")
      .select("id,booking_id,mua_id,amount,status,created_at,transfer_reference,bride_funded_amount,beaura_funded_amount")
      .eq("status","pending").order("created_at",{ascending:true});
    if(loadError){setError(loadError.message);setItems([]);setLoading(false);return;}
    const rows=(data||[]) as Transfer[]; setItems(rows);
    const bookingIds=rows.map(x=>x.booking_id); const muaIds=[...new Set(rows.map(x=>x.mua_id))];
    if(bookingIds.length){
      const result=await supabase.from("bookings").select("id,booking_reference,booking_date,booking_time,travel_fee,location,status").in("id",bookingIds);
      if(result.error)setError(result.error.message); else setBookings(Object.fromEntries((result.data||[]).map((x:any)=>[x.id,x])));
    } else setBookings({});
    if(muaIds.length){
      const result=await supabase.from("mua_profiles").select("id,first_name,last_name").in("id",muaIds);
      if(result.error)setError(result.error.message); else setArtists(Object.fromEntries((result.data||[]).map((x:any)=>[x.id,x])));
    } else setArtists({});
    setLoading(false);
  },[]);
  useEffect(()=>{void load();const channel=supabase.channel("admin-pending-deposits").on("postgres_changes",{event:"*",schema:"public",table:"booking_deposit_transfers"},()=>void load()).subscribe();return()=>{void supabase.removeChannel(channel);};},[load]);

  async function previewTransfer(item:Transfer){
    if(busy||previewBusy)return;
    setPreviewBusy(item.id);setError(null);setMessage(null);
    const {data,error:previewError}=await supabase.rpc("admin_preview_booking_deposit_transfer",{p_transfer_id:item.id});
    if(previewError){setError(previewError.message);setPreviews(old=>{const next={...old};delete next[item.id];return next;});}
    else setPreviews(old=>({...old,[item.id]:data as TransferPreview}));
    setPreviewBusy(null);
  }

  async function markTransferred(item:Transfer){
    if(busy)return;
    const preview=previews[item.id];
    if(!preview){setError("Preview the debt deduction before recording this transfer.");return;}
    const reference=(refs[item.id]||"").trim();
    if(preview.net_transfer_amount>0&&!reference){setError("Enter the transfer reference for the net amount actually sent to the MUA.");return;}
    const confirmation=preview.net_transfer_amount>0
      ? `Confirm you have sent ${money(preview.net_transfer_amount)} to the MUA (after deducting ${money(preview.debt_deduction_amount)} toward outstanding debt)?`
      : `The full ${money(preview.gross_amount)} will be applied to outstanding debt. No money will be sent to the MUA. Continue?`;
    if(!window.confirm(confirmation))return;
    setBusy(item.id);setError(null);setMessage(null);
    const {data,error:updateError}=await supabase.rpc("admin_mark_booking_deposit_transferred",{
      p_transfer_id:item.id,
      p_expected_net_amount:preview.net_transfer_amount,
      p_transfer_reference:reference||null,
      p_admin_notes:(notes[item.id]||"").trim()||null,
    });
    if(updateError)setError(updateError.message);
    else {
      const result=data as {gross_amount:number;debt_deduction_amount:number;net_transfer_amount:number;status:string};
      setMessage(result.net_transfer_amount>0
        ? `Transfer recorded. ${money(result.debt_deduction_amount)} recovered toward debt; ${money(result.net_transfer_amount)} sent to the MUA.`
        : `Deposit fully offset against debt. ${money(result.debt_deduction_amount)} recovered; no transfer was sent to the MUA.`);
      setPreviews(old=>{const next={...old};delete next[item.id];return next;});
      await load();
    }
    setBusy(null);
  }
  const money=(v:number|null|undefined)=>`EGP ${Number(v||0).toLocaleString("en-EG",{maximumFractionDigits:2})}`;

  return <main className="mx-auto max-w-6xl space-y-6 text-[#171018]">
    <header className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm sm:p-8">
      <p className="text-xs uppercase tracking-[0.2em] text-purple-700">Admin · Finance</p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-4xl font-light tracking-[-0.07em] sm:text-5xl">Pending Deposits</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6f6077]">Approved bank-transfer deposits. Preview any outstanding cancellation debt first, send only the net amount shown, then record the transfer here.</p></div>
        <button onClick={()=>void load()} className="rounded-full border border-[#eadff5] px-5 py-3 text-sm">Refresh</button>
      </div>
    </header>
    {error&&<p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {message&&<p role="status" className="rounded-2xl bg-green-50 p-4 text-sm text-green-700">{message}</p>}
    {loading?<div className="rounded-2xl border border-[#eadff5] bg-white p-8 text-sm text-[#6f6077]">Loading pending deposits…</div>
    :items.length===0?<div className="rounded-[2rem] border border-dashed border-[#eadff5] bg-white p-10 text-center"><h2 className="text-xl font-medium">No pending deposits</h2><p className="mt-2 text-sm text-[#6f6077]">Approved bank-transfer deposits will appear here.</p></div>
    :<div className="space-y-4">{items.map(item=>{const booking=bookings[item.booking_id];const isCancelled=!!booking?.status?.startsWith("cancelled");const artist=artists[item.mua_id];const name=`${artist?.first_name||""} ${artist?.last_name||""}`.trim()||"Makeup artist";return <article key={item.id} className={`rounded-[2rem] border p-5 shadow-sm sm:p-7 ${isCancelled ? "border-red-200 bg-slate-50" : "border-[#eadff5] bg-white"}`}>
      {isCancelled&&<div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3"><span className="text-xs font-bold uppercase tracking-[0.14em] text-red-700">Canceled booking</span><span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">CANCELED</span></div> }
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs uppercase tracking-[0.16em] text-[#9876a9]">Order #{booking?.booking_reference || item.booking_id.slice(0,8)}</p><h2 className="mt-2 text-2xl font-medium">{name}</h2><p className="mt-1 text-sm text-[#6f6077]">{booking?`${booking.booking_date} · ${booking.booking_time}`:"Booking details unavailable"}</p>{booking?.location&&<p className="mt-1 text-sm text-[#6f6077]">{booking.location}</p>}</div><div className={`sm:text-right ${isCancelled ? "select-none blur-[3px] opacity-40" : ""}`}><p className="text-xs uppercase tracking-[0.14em] text-[#9876a9]">MUA deposit share</p><p className="mt-1 text-3xl font-semibold">{money(item.amount)}</p></div></div>
      <div className="mt-5 grid gap-3 rounded-2xl bg-[#fffafc] p-4 text-sm sm:grid-cols-3"><p><span className="text-[#8a7d91]">Bride-funded:</span> <strong>{money(item.bride_funded_amount)}</strong></p><p><span className="text-[#8a7d91]">Beaura-funded:</span> <strong>{money(item.beaura_funded_amount)}</strong></p><p><span className="text-[#8a7d91]">Travel fee:</span> <strong>{money(booking?.travel_fee)}</strong></p></div>
      {!isCancelled&&previews[item.id]&&<div className="mt-4 grid gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm sm:grid-cols-3"><p><span className="text-amber-800">Original entitlement:</span> <strong>{money(previews[item.id].gross_amount)}</strong></p><p><span className="text-amber-800">Debt deduction:</span> <strong>{money(previews[item.id].debt_deduction_amount)}</strong></p><p><span className="text-amber-800">Send to MUA:</span> <strong>{money(previews[item.id].net_transfer_amount)}</strong></p><p className="sm:col-span-3 text-xs leading-5 text-amber-900">Send only the net amount shown above. If the amount changes before confirmation, the system will reject the stale preview and you must refresh it.</p></div>}{isCancelled ? <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">This booking was canceled. Deposit transfers are blocked and no money may be sent to this makeup artist for this booking.</div> : <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_1fr_auto]">
        <label className="block"><span className="mb-2 block text-xs font-medium text-[#6f6077]">Transfer reference *</span><input value={refs[item.id]||""} onChange={e=>setRefs(old=>({...old,[item.id]:e.target.value}))} placeholder="Transfer reference" className="w-full rounded-xl border border-[#eadff5] px-4 py-3 text-sm outline-none focus:border-purple-400"/></label>
        <label className="block"><span className="mb-2 block text-xs font-medium text-[#6f6077]">Admin notes</span><input value={notes[item.id]||""} onChange={e=>setNotes(old=>({...old,[item.id]:e.target.value}))} placeholder="Optional note" className="w-full rounded-xl border border-[#eadff5] px-4 py-3 text-sm outline-none focus:border-purple-400"/></label>
        <div className="flex flex-col gap-2 self-end">{!previews[item.id] ? <button onClick={()=>void previewTransfer(item)} disabled={previewBusy===item.id||!!busy} className="rounded-full border border-[#eadff5] px-5 py-3 text-sm font-medium disabled:opacity-50">{previewBusy===item.id?"Calculating…":"Preview debt deduction"}</button> : <button onClick={()=>void markTransferred(item)} disabled={busy===item.id||!!busy} className="rounded-full bg-[#171018] px-6 py-3 text-sm font-medium text-white disabled:opacity-50">{busy===item.id?"Saving…":"Confirm transfer recorded"}</button>}</div>
      </div>}
    </article>})}</div>}
  </main>;
}
