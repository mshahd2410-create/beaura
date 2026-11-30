import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import BookingReschedulePanel from '@/components/booking-reschedule-panel';
import { createBookingNotification } from '@/lib/notifications';

type Booking = {
  id:string; bride_id:string; mua_id:string; service_id:string|null; booking_date:string|null; booking_time:string|null;
  status:string; total_price:number|null; service_price:number|null; location:string|null; location_type:string|null;
  travel_fee:number|null; travel_fee_quote_status:string|null; payment_method:string|null; payment_proof_status:string|null;
  payment_status:string|null; cancellation_reason:string|null; completed_by_mua:boolean|null; completed_by_bride:boolean|null;
  bride?:{first_name:string|null;last_name:string|null}|null; service?:{name:string|null;duration_minutes:number|null}|null;
};
const TABS=['all','pending','confirmed','confirmed_payment_pending','completed','cancelled','disputed'];

export default function MuaBookingsScreen(){
 const router=useRouter();
 const [rows,setRows]=useState<Booking[]>([]);
 const [loading,setLoading]=useState(true);
 const [active,setActive]=useState('all');
 const [busy,setBusy]=useState('');
 const [error,setError]=useState('');
 const [quoteBooking,setQuoteBooking]=useState<Booking|null>(null);
 const [quote,setQuote]=useState('');
 const [issueBooking,setIssueBooking]=useState<Booking|null>(null);
 const [issueReason,setIssueReason]=useState('');

 const load=useCallback(async()=>{
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){router.replace('/login');return;}
  const {data,error:loadError}=await supabase.from('bookings').select('*').eq('mua_id',user.id).order('created_at',{ascending:false});
  if(loadError){setError(loadError.message);setLoading(false);return;}
  const list=data||[];
  const brideIds=[...new Set(list.map((b:any)=>b.bride_id).filter(Boolean))];
  const serviceIds=[...new Set(list.map((b:any)=>b.service_id).filter(Boolean))];
  const [brides,services]=await Promise.all([
   brideIds.length?supabase.rpc('get_mua_client_names',{p_bride_ids:brideIds}):Promise.resolve({data:[] as any[]}),
   serviceIds.length?supabase.from('mua_services').select('id,name,duration_minutes').in('id',serviceIds):Promise.resolve({data:[] as any[]})
  ]);
  setRows(list.map((b:any)=>({...b,bride:brides.data?.find((x:any)=>x.bride_id===b.bride_id)||null,service:services.data?.find((x:any)=>x.id===b.service_id)||null})) as Booking[]);
  setError('');setLoading(false);
 },[router]);
 useEffect(()=>{void load();},[load]);
 useFocusEffect(useCallback(()=>{void load();},[load]));

 const filtered=useMemo(()=>rows.filter(b=>active==='all'||(active==='confirmed'?['confirmed','confirmed_payment_pending'].includes(b.status):b.status===active)),[rows,active]);

 async function update(status:'confirmed'|'cancelled',b:Booking){
  setBusy(b.id);setError('');
  try{
   if(status==='confirmed'){
    if(b.location_type==='own_studio'){
     const {error:e}=await supabase.rpc('confirm_booking_and_handle_payment',{p_booking_id:b.id});if(e)throw e;
    }else{
     const amount=Number(quote);
     if(!Number.isFinite(amount)||amount<0||quote.trim()==='')throw new Error('Enter a valid travel quote in EGP.');
     const {error:e}=await supabase.rpc('mua_submit_travel_fee_quote',{p_booking_id:b.id,p_travel_fee:amount});if(e)throw e;
    }
    setQuoteBooking(null);setQuote('');
   }else{
    const {error:e}=await supabase.rpc('mua_cancel_booking_and_refund_bride',{p_booking_id:b.id,p_reason:b.status==='pending'?'Booking declined by MUA':'Booking cancelled by MUA'});if(e)throw e;
   }
   await load();
  }catch(e:any){setError(e?.message||'Could not update booking.');}
  finally{setBusy('');}
 }

 async function complete(b:Booking){
  Alert.alert('Confirm completion?','Only confirm after you have completed the appointment.',[
   {text:'Not yet',style:'cancel'},
   {text:'Confirm',onPress:()=>{void(async()=>{setBusy(b.id);const {error:e}=await supabase.rpc('complete_booking_and_credit_mua',{p_booking_id:b.id,p_completion_photo_url:null});if(e)setError(e.message);else await createBookingNotification({userId:b.bride_id,bookingId:b.id,type:'completion_pending',title:'Your makeup artist confirmed completion',message:'Your artist confirmed that the appointment is complete. Please confirm your side in Beaura.',href:'/bookings'});await load();setBusy('');})();}}
  ]);
 }
 async function reportIssue(){
  if(!issueBooking||!issueReason.trim()){setError('Describe the issue first.');return;}
  setBusy(issueBooking.id);const {error:e}=await supabase.rpc('report_booking_issue',{p_booking_id:issueBooking.id,p_reason:issueReason.trim()});
  if(e)setError(e.message);else{await createBookingNotification({userId:issueBooking.bride_id,bookingId:issueBooking.id,type:'dispute_opened',title:'Your artist reported an issue',message:'Your makeup artist reported a problem with this booking.',href:'/bookings'});setIssueBooking(null);setIssueReason('');}
  await load();setBusy('');
 }

 if(loading)return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{flex:1}}/></SafeAreaView>;
 return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content}>
  <Text style={s.logo}>Beaura<Text style={{color:'#A855F7'}}>.</Text></Text>
  <Text style={s.title}>Your bookings</Text><Text style={s.sub}>Review requests, send travel quotes and manage your appointments.</Text>
  {error?<Text style={s.error}>{error}</Text>:null}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
   {TABS.map(t=><Pressable key={t} onPress={()=>setActive(t)} style={[s.chip,active===t&&s.activeChip]}><Text style={[s.chipText,active===t&&s.activeChipText]}>{t.replaceAll('_',' ')} ({t==='all'?rows.length:rows.filter(b=>t==='confirmed'?['confirmed','confirmed_payment_pending'].includes(b.status):b.status===t).length})</Text></Pressable>)}
  </ScrollView>
  <Text style={s.sectionTitle}>{filtered.length} appointments</Text>
  {filtered.length?filtered.map(b=>{
   const status=(b.status||'pending').toLowerCase();
   const client=`${b.bride?.first_name||'Client'} ${b.bride?.last_name||''}`.trim();
   return <View key={b.id} style={s.card}>
    <Text style={s.client}>{client}</Text><Text style={s.service}>{b.service?.name||'Makeup service'}</Text>
    <Text style={s.date}>{b.booking_date||'Date pending'}{b.booking_time?' · '+b.booking_time.slice(0,5):''}</Text>
    <Text style={s.status}>{status.replaceAll('_',' ')}</Text>
    {b.location?<Text style={s.detail}>Location: {b.location}</Text>:null}
    {b.total_price!=null||b.service_price!=null?<Text style={s.detail}>Booking amount: EGP {Number(b.total_price||b.service_price||0).toLocaleString('en-EG')}</Text>:null}
    {status==='pending'?<View style={s.actions}>
      <Pressable style={s.primary} onPress={()=>{if(b.location_type==='own_studio')void update('confirmed',b);else{setQuoteBooking(b);setQuote('');}}} disabled={busy===b.id}><Text style={s.primaryText}>{b.location_type==='own_studio'?'Accept studio booking':'Send travel quote'}</Text></Pressable>
      <Pressable style={s.danger} onPress={()=>void update('cancelled',b)} disabled={busy===b.id}><Text style={s.dangerText}>Decline request</Text></Pressable>
     </View>:null}
    {status==='confirmed'?<View style={s.actions}>
      {!b.completed_by_mua?<Pressable style={s.primary} onPress={()=>complete(b)} disabled={busy===b.id}><Text style={s.primaryText}>Confirm completion</Text></Pressable>:<Text style={s.detail}>You confirmed completion</Text>}
      <Pressable style={s.secondary} onPress={()=>{setIssueBooking(b);setIssueReason('');}}><Text style={s.secondaryText}>Report a problem</Text></Pressable>
      <Pressable style={s.danger} onPress={()=>void update('cancelled',b)} disabled={busy===b.id}><Text style={s.dangerText}>Cancel booking</Text></Pressable>
     </View>:null}
    {status==='confirmed_payment_pending'?<View style={s.actions}><Text style={s.detail}>{b.payment_proof_status==='pending_review'?'Client payment proof is under review':'Waiting for client deposit'}</Text><Pressable style={s.secondary} onPress={()=>{setIssueBooking(b);setIssueReason('');}}><Text style={s.secondaryText}>Report a problem</Text></Pressable><Pressable style={s.danger} onPress={()=>void update('cancelled',b)} disabled={busy===b.id}><Text style={s.dangerText}>Cancel booking</Text></Pressable></View>:null}
    {status==='completed'?<Text style={s.detail}>Appointment completed</Text>:null}
    {status.includes('cancelled')?<Text style={s.detail}>Cancelled{b.cancellation_reason?': '+b.cancellation_reason:''}</Text>:null}
    {busy===b.id?<Text style={s.loading}>Updating…</Text>:null}
    <BookingReschedulePanel booking={b} viewerRole="mua" onChanged={load} />
   </View>;
  }):<View style={s.card}><Text style={s.client}>No bookings in this section</Text></View>}
 </ScrollView>
 <Modal visible={!!quoteBooking} transparent animationType="slide" onRequestClose={()=>setQuoteBooking(null)}><View style={s.backdrop}><View style={s.modal}><Text style={s.modalTitle}>Travel fee quote</Text><Text style={s.sub}>Enter the travel fee for this client’s selected location.</Text><Text style={s.label}>TRAVEL FEE (EGP)</Text><TextInput value={quote} onChangeText={setQuote} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#A99EAE" style={s.input}/><Pressable style={s.primary} onPress={()=>quoteBooking&&void update('confirmed',quoteBooking)}><Text style={s.primaryText}>Send quote</Text></Pressable><Pressable style={s.modalCancel} onPress={()=>setQuoteBooking(null)}><Text style={s.secondaryText}>Go back</Text></Pressable></View></View></Modal>
 <Modal visible={!!issueBooking} transparent animationType="slide" onRequestClose={()=>setIssueBooking(null)}><View style={s.backdrop}><View style={s.modal}><Text style={s.modalTitle}>Report a problem</Text><TextInput multiline value={issueReason} onChangeText={setIssueReason} placeholder="Describe the issue…" placeholderTextColor="#A99EAE" style={[s.input,{height:110,textAlignVertical:'top'}]}/><Pressable style={s.primary} onPress={()=>void reportIssue()}><Text style={s.primaryText}>Submit report</Text></Pressable><Pressable style={s.modalCancel} onPress={()=>setIssueBooking(null)}><Text style={s.secondaryText}>Go back</Text></Pressable></View></View></Modal>
 </SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:20,paddingBottom:40},logo:{fontSize:24,fontWeight:'800',color:'#171018',marginBottom:24},title:{fontSize:30,fontWeight:'800',color:'#171018'},sub:{fontSize:13,color:'#6F6077',lineHeight:20,marginTop:7,marginBottom:18},error:{color:'#B42318',backgroundColor:'#FEF3F2',padding:12,borderRadius:12,marginBottom:12},chips:{gap:8,paddingVertical:8},chip:{borderWidth:1,borderColor:'#EADFF5',borderRadius:24,paddingHorizontal:13,paddingVertical:9,backgroundColor:'#fff'},activeChip:{backgroundColor:'#171018',borderColor:'#171018'},chipText:{fontSize:11,color:'#6F6077',textTransform:'capitalize'},activeChipText:{color:'#fff'},sectionTitle:{fontSize:18,fontWeight:'800',color:'#171018',marginVertical:14},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:18,padding:16,marginBottom:12},client:{fontSize:16,fontWeight:'800',color:'#171018'},service:{fontSize:12,color:'#6F6077',marginTop:4},date:{fontSize:12,color:'#6F6077',marginTop:8},status:{fontSize:11,fontWeight:'700',color:'#8B50A9',textTransform:'capitalize',marginTop:7,marginBottom:8},detail:{fontSize:12,color:'#6F6077',marginTop:7},actions:{gap:8,marginTop:14},primary:{backgroundColor:'#171018',borderRadius:13,padding:13,alignItems:'center'},primaryText:{color:'#fff',fontSize:12,fontWeight:'700'},secondary:{borderWidth:1,borderColor:'#EADFF5',borderRadius:13,padding:12,alignItems:'center'},secondaryText:{color:'#7D42A5',fontSize:12,fontWeight:'700'},danger:{borderWidth:1,borderColor:'#F2C8C8',borderRadius:13,padding:12,alignItems:'center'},dangerText:{color:'#B42318',fontSize:12,fontWeight:'700'},loading:{fontSize:11,color:'#8B50A9',marginTop:8},backdrop:{flex:1,backgroundColor:'rgba(23,16,24,0.3)',justifyContent:'center',padding:20},modal:{backgroundColor:'#fffafc',borderRadius:22,padding:20},modalTitle:{fontSize:21,fontWeight:'800',color:'#171018'},label:{fontSize:10,fontWeight:'700',letterSpacing:1.3,color:'#8B50A9',marginTop:16,marginBottom:8},input:{height:48,borderWidth:1,borderColor:'#EADFF5',borderRadius:13,paddingHorizontal:13,color:'#171018',backgroundColor:'#fff'},modalCancel:{alignItems:'center',padding:14}});
