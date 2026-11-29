"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarDays, MapPin, Search, Sparkles, ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { getBookingNumber } from "@/lib/bookingNumber";

type Booking = { id:string; booking_reference:string|null; booking_date:string|null; booking_time:string|null; location:string|null; service_price:number|null; service_id:string|null; mua_id:string; service_name:string|null };
type Profile = { id:string; first_name:string|null; last_name:string|null; bio:string|null; cities:string[]|null; instagram:string|null; experience:string|null; beaura_tier:string|null; verified:boolean|null; status:string|null };
type ArtistService = { mua_id:string; name:string; price:number };
type ArtistCard = Profile & { phone:string|null; services:ArtistService[]; available:boolean; recommended:boolean };

function daysUntilEvent(date:string|null) {
  if(!date)return null;
  const event=new Date(date+"T00:00:00Z");
  const todayKey=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo"}).format(new Date());
  return Math.round((event.getTime()-new Date(todayKey+"T00:00:00Z").getTime())/86400000);
}
function money(v:number|null|undefined){return "EGP "+Number(v||0).toLocaleString("en-EG");}

export default function AlternativeArtistsPage(){
  const params=useParams<{bookingId:string}>();
  const bookingId=params.bookingId;
  const [booking,setBooking]=useState<Booking|null>(null);
  const [artists,setArtists]=useState<ArtistCard[]>([]);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState<"all"|"recommended"|"available">("all");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState<string|null>(null);
  const [availabilityWarning,setAvailabilityWarning]=useState<string|null>(null);

  useEffect(()=>{void load();},[bookingId]);
  async function load(){
    setLoading(true);setError(null);setAvailabilityWarning(null);
    const {data:bookingRow,error:bookingError}=await supabase.from("bookings")
      .select("id,booking_reference,booking_date,booking_time,location,service_price,service_id,mua_id,status")
      .eq("id",bookingId).single();
    if(bookingError||!bookingRow){setError(bookingError?.message||"Booking not found.");setLoading(false);return;}
    const {data:service,error:serviceError}=bookingRow.service_id
      ? await supabase.from("mua_services").select("id,name").eq("id",bookingRow.service_id).maybeSingle()
      : {data:null,error:null};
    if(serviceError){setError(serviceError.message);setLoading(false);return;}
    const currentBooking:Booking={...bookingRow,service_name:service?.name||null};
    setBooking(currentBooking);
    const [{data:profiles,error:profilesError},{data:serviceRows,error:servicesError},{data:privateRows,error:privateError},{data:availabilityRows,error:availabilityError}]=await Promise.all([
      supabase.from("mua_profiles").select("id,first_name,last_name,bio,cities,instagram,experience,beaura_tier,verified,status").eq("verified",true).eq("status","active").order("created_at",{ascending:false}),
      supabase.from("mua_services").select("mua_id,name,price"),
      supabase.from("mua_private").select("id,phone"),
      currentBooking.booking_date ? supabase.rpc("get_available_muas_for_date",{p_date:currentBooking.booking_date}) : Promise.resolve({data:[],error:null})
    ]);
    if(profilesError||servicesError||privateError){setError(profilesError?.message||servicesError?.message||privateError?.message||"Could not load artist profiles.");setLoading(false);return;}
    if(availabilityError)setAvailabilityWarning("Date availability could not be checked. Treat every profile as unconfirmed until assistance contacts the artist.");
    const availableIds=new Set((availabilityRows||[]).map((row:any)=>row.mua_id));
    const contacts=new Map((privateRows||[]).map((row:any)=>[row.id,row.phone]));
    const allServices=(serviceRows||[]) as ArtistService[];
    const location=(currentBooking.location||"").toLowerCase();
    const normalized=(v:string)=>v.trim().toLowerCase().replace(/[^a-z0-9]+/g," ");
    const cards=((profiles||[]) as Profile[]).filter(p=>p.id!==currentBooking.mua_id).map(profile=>{
      const services=allServices.filter(s=>s.mua_id===profile.id);
      const matching=services.some(s=>normalized(s.name)===normalized(currentBooking.service_name||"")&&Number(s.price)<=Number(currentBooking.service_price||0));
      const cityMatch=(profile.cities||[]).some(city=>location.includes(city.toLowerCase())||city.toLowerCase().includes(location));
      return {...profile,phone:contacts.get(profile.id)||null,services,available:availableIds.has(profile.id),recommended:matching&&cityMatch&&availableIds.has(profile.id)};
    });
    setArtists(cards);
    setLoading(false);
  }

  const filtered=useMemo(()=>{
    const term=search.trim().toLowerCase();
    return artists.filter(a=>{
      const name=((a.first_name||"")+" "+(a.last_name||"")).toLowerCase();
      const city=(a.cities||[]).join(" ").toLowerCase();
      const searchMatch=!term||name.includes(term)||city.includes(term)||a.services.some(s=>s.name.toLowerCase().includes(term));
      const filterMatch=filter==="all"||(filter==="recommended"&&a.recommended)||(filter==="available"&&a.available);
      return searchMatch&&filterMatch;
    }).sort((a,b)=>Number(b.recommended)-Number(a.recommended));
  },[artists,search,filter]);

  const days=daysUntilEvent(booking?.booking_date||null);
  const eligible=days!==null&&days>=0&&days<=7;
  const whatsapp=(phone:string|null)=>{
    if(!phone)return null;
    let digits=phone.replace(/\D/g,"");if(digits.startsWith("0"))digits="20"+digits.slice(1);if(!digits.startsWith("20"))digits="20"+digits;
    const msg=encodeURIComponent("Hello! Beaura assistance here. We have a possible replacement makeup booking for "+booking?.booking_date+" in "+booking?.location+". Are you available for "+booking?.service_name+"? Please confirm your availability and final travel-inclusive price.");
    return "https://wa.me/"+digits+"?text="+msg;
  };

  return <main className="mx-auto max-w-7xl space-y-6 text-[#211823]">
    <Link href="/admin/cancellation-requests" className="inline-flex items-center gap-2 text-sm text-[#756975] hover:text-[#332733]"><ArrowLeft size={16}/>Back to canceled bookings</Link>
    <header className="rounded-[2rem] border border-[#eadfe5] bg-gradient-to-br from-[#fff8fb] via-white to-[#f8f2fb] p-6 shadow-sm sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a36f8c]">Beaura · Booking recovery</p>
      <h1 className="mt-3 text-3xl font-light tracking-[-0.06em] sm:text-5xl">Alternative makeup artists</h1>
      {booking&&<div className="mt-5 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#f0e7ed] bg-white p-3"><p className="text-[10px] uppercase text-[#a08f9d]">Booking</p><p className="mt-1 text-sm font-semibold">#{getBookingNumber(booking.booking_reference)}</p></div>
        <div className="rounded-xl border border-[#f0e7ed] bg-white p-3"><p className="flex items-center gap-1 text-[10px] uppercase text-[#a08f9d]"><CalendarDays size={12}/>Event</p><p className="mt-1 text-sm font-semibold">{booking.booking_date||"—"} · {booking.booking_time||"—"}</p></div>
        <div className="rounded-xl border border-[#f0e7ed] bg-white p-3"><p className="flex items-center gap-1 text-[10px] uppercase text-[#a08f9d]"><MapPin size={12}/>Location</p><p className="mt-1 text-sm font-semibold">{booking.location||"—"}</p></div>
        <div className="rounded-xl border border-[#f0e7ed] bg-white p-3"><p className="text-[10px] uppercase text-[#a08f9d]">Original service price</p><p className="mt-1 text-sm font-semibold">{money(booking.service_price)}</p></div>
      </div>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className={eligible?"rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800":"rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"}>{eligible?"Eligible for alternative artist":days!==null&&days>7?"More than 7 days · refund assistance":"Not eligible / check event date"}</span>
        {days!==null&&<span className="text-xs text-[#887b86]">{days} days until event</span>}
      </div>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-[#756975]">All verified active makeup artist profiles are listed below. Recommended artists meet the current service, price, city and availability checks. Assistance must still contact the artist to confirm availability and travel price; the bride chooses and no replacement is booked automatically.</p>
    </header>
    {error&&<p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {availabilityWarning&&<p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{availabilityWarning}</p>}
    {!eligible&&booking&&<p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">This booking is outside the 7-day alternative window. Use refund assistance instead; profiles are visible for reference only.</p>}
    <section className="rounded-2xl border border-[#eadfe5] bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#988b96]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search artists, services or cities" className="h-12 w-full rounded-full border border-[#eee4eb] bg-[#fffafc] pl-11 pr-4 text-sm outline-none focus:border-[#c9a9ba]"/></div>
        <div className="flex flex-wrap gap-2">{(["all","recommended","available"] as const).map(value=><button key={value} onClick={()=>setFilter(value)} className={filter===value?"rounded-full bg-[#2b202a] px-4 py-2 text-xs text-white":"rounded-full border border-[#eee4eb] px-4 py-2 text-xs text-[#756975]"}>{value==="all"?"All profiles":value==="recommended"?"Best matches":"Available on date"}</button>)}</div>
      </div>
    </section>
    {loading?<div className="rounded-2xl border border-[#eadfe5] bg-white p-10 text-center text-sm text-[#756975]">Loading artist profiles…</div>
    :filtered.length===0?<div className="rounded-2xl border border-dashed border-[#eadfe5] bg-white p-10 text-center"><h2 className="text-xl font-medium">No profiles match this view</h2><p className="mt-2 text-sm text-[#756975]">Try All profiles or change your search.</p></div>
    :<section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map(artist=>{
      const wa=whatsapp(artist.phone);
      return <article key={artist.id} className="rounded-[1.7rem] border border-[#eadfe5] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-medium">{artist.first_name||"Artist"} {artist.last_name||""}</h2><p className="mt-1 text-xs text-[#887b86]">{artist.beaura_tier||"Standard"} tier · {artist.experience||"Experience not listed"}</p></div><span className={artist.recommended?"rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800":"rounded-full bg-[#f6f3f6] px-2.5 py-1 text-[10px] font-semibold text-[#6e626d]"}>{artist.recommended?"Recommended":"Other profile"}</span></div>
        <p className="mt-3 min-h-12 text-sm leading-5 text-[#756975]">{artist.bio||"No artist bio provided."}</p>
        <p className="mt-3 text-xs text-[#887b86]">Cities: {(artist.cities||[]).join(", ")||"Not listed"}</p>
        <p className="mt-2 text-xs text-[#887b86]">Instagram: {artist.instagram?("@"+artist.instagram):"Not listed"}</p>
        <div className="mt-4 space-y-2 border-t border-[#f0e7ed] pt-3">{artist.services.slice(0,3).map((service,i)=><p key={i} className="flex justify-between gap-2 text-xs"><span className="text-[#756975]">{service.name}</span><strong>{money(service.price)}</strong></p>)}{artist.services.length===0&&<p className="text-xs text-[#887b86]">No services listed.</p>}</div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><span className={artist.available?"text-xs font-medium text-emerald-700":"text-xs text-[#887b86]"}>{artist.available?"Available in date lookup":"Availability not confirmed"}</span>{wa?<a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-[#eadfe5] px-3 py-2 text-xs font-medium">Contact artist <ExternalLink size={12}/></a>:<span className="text-xs text-[#887b86]">No phone on file</span>}</div>
      </article>;
    })}</section>}
  </main>;
}
