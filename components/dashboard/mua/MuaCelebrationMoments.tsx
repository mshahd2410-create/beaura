"use client";

import { useEffect,useState } from "react";
import { Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Moment={id:string;title:string;detail:string;date:string};
export default function MuaCelebrationMoments(){
 const [items,setItems]=useState<Moment[]>([]);
 const [tier,setTier]=useState("");
 useEffect(()=>{let active=true;async function load(){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const [profile,bookings]=await Promise.all([supabase.from("mua_profiles").select("beaura_tier").eq("id",user.id).maybeSingle(),supabase.from("bookings").select("id,status,created_at,completed_at,booking_date").eq("mua_id",user.id).order("created_at",{ascending:true})]);if(!active)return;setTier(profile.data?.beaura_tier||"");const rows=bookings.data||[];const result:Moment[]=[];if(rows[0])result.push({id:"first",title:"Your first Beaura booking",detail:"A bride chose you for her glam moment.",date:rows[0].created_at});rows.filter((b:any)=>String(b.status).toLowerCase()==="completed").forEach((b:any)=>result.push({id:b.id,title:"Another beautiful service completed",detail:"A completed appointment added to your artist journey.",date:b.completed_at||b.booking_date||b.created_at}));setItems(result.sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,3));}void load();return()=>{active=false;};},[]);
 if(!items.length&&!tier)return null;
 return <section className="rounded-[2rem] border border-[#eadff5] bg-[#f7efff] p-5 sm:p-6"><div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-purple-700"><Sparkles size={15}/> Celebration moments</div><div className="mt-4 flex flex-wrap gap-3">{tier&&<span className="rounded-full border border-purple-200 bg-white px-4 py-2 text-xs text-purple-800">Beaura {tier.charAt(0).toUpperCase()+tier.slice(1)} artist</span>}{items.map(item=><div key={item.id} className="rounded-2xl border border-[#eadff5] bg-white px-4 py-3"><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-xs text-[#6f6077]">{item.detail}</p><p className="mt-1 text-[10px] text-[#9a8da2]">{new Date(item.date).toLocaleDateString("en-EG",{day:"numeric",month:"short",year:"numeric"})}</p></div>)}</div></section>;
}
