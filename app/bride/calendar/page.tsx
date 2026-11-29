"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type CalendarEvent = { id: string; title: string; event_date: string; event_time: string | null; event_type: string; notes: string | null };
type Booking = { id: string; booking_date: string | null; booking_time: string | null; status: string };

export default function BrideCalendarPage() {
  const [events,setEvents]=useState<CalendarEvent[]>([]);
  const [bookings,setBookings]=useState<Booking[]>([]);
  const [title,setTitle]=useState("");
  const [date,setDate]=useState("");
  const [time,setTime]=useState("");
  const [type,setType]=useState("personal");
  const [notes,setNotes]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setError("Please sign in again.");setLoading(false);return;}
    const [e,b]=await Promise.all([
      supabase.from("bride_calendar_events").select("id,title,event_date,event_time,event_type,notes").eq("bride_id",user.id).order("event_date"),
      supabase.from("bookings").select("id,booking_date,booking_time,status").eq("bride_id",user.id).in("status",["pending","confirmed","confirmed_payment_pending","paid","accepted"]).order("booking_date"),
    ]);
    if(e.error)setError(e.error.message);
    setEvents((e.data||[]) as CalendarEvent[]);
    setBookings((b.data||[]) as Booking[]);
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  async function addEvent(e:React.FormEvent){
    e.preventDefault();setError("");
    if(!title.trim()||!date){setError("Add a title and date.");return;}
    setSaving(true);
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setError("Please sign in again.");setSaving(false);return;}
    const {error:insertError}=await supabase.from("bride_calendar_events").insert({bride_id:user.id,title:title.trim(),event_date:date,event_time:time||null,event_type:type,notes:notes.trim()||null});
    if(insertError)setError(insertError.message);else{setTitle("");setDate("");setTime("");setType("personal");setNotes("");await load();}
    setSaving(false);
  }
  async function removeEvent(id:string){
    const {error:deleteError}=await supabase.from("bride_calendar_events").delete().eq("id",id);
    if(deleteError)setError(deleteError.message);else setEvents(prev=>prev.filter(item=>item.id!==id));
  }
  const sorted=useMemo(()=>[...events].sort((a,b)=>a.event_date.localeCompare(b.event_date)),[events]);
  return <main className="mx-auto min-h-screen max-w-6xl px-4 pb-20 pt-24 text-[#171018] sm:px-8">
    <div className="rounded-[2rem] bg-[#f1e5ff] p-7 sm:p-10"><p className="text-xs uppercase tracking-[0.2em] text-purple-700">Your plans, in one place</p><h1 className="mt-3 text-5xl font-light tracking-[-0.07em]">My calendar</h1><p className="mt-3 max-w-xl text-sm leading-7 text-[#655968]">Your Beaura bookings and personal beauty-prep milestones together. Only you can see the personal events you add.</p><Link href="/bride/home" className="mt-4 inline-block text-sm text-purple-800 underline">Back to discover</Link></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
      <form onSubmit={addEvent} className="h-fit rounded-[2rem] border border-[#eadff5] bg-white p-6"><div className="flex items-center gap-2 text-sm font-medium"><Plus size={17}/> Add a moment</div>
        <label className="mt-5 block text-xs text-[#6f6077]">Title<input maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Skin prep appointment" className="mt-2 w-full rounded-xl border border-[#eadff5] px-4 py-3 text-sm"/></label>
        <div className="mt-4 grid grid-cols-2 gap-3"><label className="block text-xs text-[#6f6077]">Date<input required type="date" value={date} onChange={e=>setDate(e.target.value)} className="mt-2 w-full rounded-xl border border-[#eadff5] px-3 py-3 text-sm"/></label><label className="block text-xs text-[#6f6077]">Time<input type="time" value={time} onChange={e=>setTime(e.target.value)} className="mt-2 w-full rounded-xl border border-[#eadff5] px-3 py-3 text-sm"/></label></div>
        <label className="mt-4 block text-xs text-[#6f6077]">Type<select value={type} onChange={e=>setType(e.target.value)} className="mt-2 w-full rounded-xl border border-[#eadff5] px-4 py-3 text-sm"><option value="personal">Personal reminder</option><option value="beauty_prep">Beauty preparation</option><option value="trial">Makeup trial</option><option value="wedding">Wedding day</option></select></label>
        <label className="mt-4 block text-xs text-[#6f6077]">Notes<textarea maxLength={1000} rows={3} value={notes} onChange={e=>setNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-[#eadff5] px-4 py-3 text-sm" placeholder="Anything you want to remember…"/></label>
        {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        <button disabled={saving} className="mt-5 w-full rounded-full bg-[#171018] px-5 py-3 text-sm text-white disabled:opacity-50">{saving?"Saving…":"Save to calendar"}</button>
      </form>
      <section className="rounded-[2rem] border border-[#eadff5] bg-white p-6"><div className="flex items-center gap-2"><CalendarDays size={18}/><h2 className="text-2xl font-light">Upcoming</h2></div>
        {loading?<p className="mt-5 text-sm text-[#6f6077]">Loading your calendar…</p>:<div className="mt-5 space-y-3">
          {bookings.map(b=><div key={"b"+b.id} className="flex items-center justify-between gap-4 rounded-2xl bg-[#f7efff] p-4"><div><p className="text-sm font-medium">Beaura booking</p><p className="mt-1 text-xs text-[#6f6077]">{b.booking_date?new Date(b.booking_date+"T12:00:00").toLocaleDateString("en-EG",{day:"numeric",month:"long",year:"numeric"}):"Date to be confirmed"}{b.booking_time?" · "+b.booking_time.slice(0,5):""}</p></div><span className="text-xs capitalize text-purple-800">{b.status.replaceAll("_"," ")}</span></div>)}
          {sorted.map(item=><div key={item.id} className="flex items-start justify-between gap-4 rounded-2xl border border-[#eadff5] p-4"><div><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-xs text-[#6f6077]">{new Date(item.event_date+"T12:00:00").toLocaleDateString("en-EG",{day:"numeric",month:"long",year:"numeric"})}{item.event_time?" · "+item.event_time.slice(0,5):""} · {item.event_type.replaceAll("_"," ")}</p>{item.notes&&<p className="mt-2 text-xs leading-5 text-[#8a7d91]">{item.notes}</p>}</div><button type="button" onClick={()=>void removeEvent(item.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#eadff5] text-[#8a7d91] hover:text-red-600" aria-label={"Delete "+item.title}><Trash2 size={15}/></button></div>)}
          {!bookings.length&&!sorted.length&&<p className="rounded-xl bg-[#fffafc] p-5 text-sm text-[#6f6077]">Nothing scheduled yet. Add a beauty-prep reminder to get started.</p>}
        </div>}
      </section>
    </div>
  </main>;
}
