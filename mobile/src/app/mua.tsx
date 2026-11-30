import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';

export default function MuaDashboardScreen(){
 const router=useRouter();
 const [profile,setProfile]=useState<any>(null);
 const [counts,setCounts]=useState({pending:0,upcoming:0,completed:0});
 const [loading,setLoading]=useState(true);
 const [refreshing,setRefreshing]=useState(false);
 const [error,setError]=useState('');
 const load=useCallback(async()=>{
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){router.replace('/login');return;}
  const [p,b]=await Promise.all([
   supabase.from('mua_profiles').select('first_name,last_name,verified,status,cities').eq('id',user.id).maybeSingle(),
   supabase.from('bookings').select('id,status,booking_date').eq('mua_id',user.id)
  ]);
  if(p.error)setError(p.error.message);else setProfile(p.data);
  if(b.error)setError(b.error.message);
  const rows=b.data||[];
  setCounts({pending:rows.filter((x:any)=>x.status==='pending').length,upcoming:rows.filter((x:any)=>['confirmed','confirmed_payment_pending'].includes(x.status)).length,completed:rows.filter((x:any)=>x.status==='completed').length});
  setLoading(false);setRefreshing(false);
 },[router]);
 useEffect(()=>{void load();},[load]);
 useFocusEffect(useCallback(()=>{void load();},[load]));
 if(loading)return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{flex:1}}/></SafeAreaView>;
 const name=profile?.first_name||'Artist';
 async function switchToClient(){const{data:{user}}=await supabase.auth.getUser();if(!user)return;const{data:client}=await supabase.from('bride_profiles').select('id').eq('id',user.id).maybeSingle();if(!client){setError('This account does not have a client profile.');return;}await supabase.auth.updateUser({data:{beaura_active_role:'bride'}});router.replace('/client');}
 return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{setRefreshing(true);void load();}} tintColor="#A855F7"/>}>
  <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><Text style={s.logo}>Beaura<Text style={{color:"#A855F7"}}>.</Text></Text><Pressable onPress={()=>router.push("/notifications")} style={{width:42,height:42,borderRadius:21,backgroundColor:"#F7EFFF",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:19}}>🔔</Text></Pressable></View>
  <Text style={s.eyebrow}>MAKEUP ARTIST SPACE</Text>
  <Text style={s.title}>Welcome back, {name}.</Text>
  <Text style={s.sub}>Your business, bookings and availability in one place.</Text>
  {error?<Text style={s.error}>{error}</Text>:null}
  <View style={s.statusCard}><Text style={s.statusTitle}>{profile?.verified?'Verified artist':'Profile under review'}</Text><Text style={s.statusText}>{profile?.verified?'Your artist profile is verified and can be discovered by clients.':'Your profile verification status is pending. Complete your profile and wait for approval.'}</Text></View>
  <View style={s.stats}>
   <View style={s.stat}><Text style={s.statValue}>{counts.pending}</Text><Text style={s.statLabel}>New requests</Text></View>
   <View style={s.stat}><Text style={s.statValue}>{counts.upcoming}</Text><Text style={s.statLabel}>Upcoming</Text></View>
   <View style={s.stat}><Text style={s.statValue}>{counts.completed}</Text><Text style={s.statLabel}>Completed</Text></View>
  </View>
  <Text style={s.sectionTitle}>Manage your business</Text>
  {[
   ['Bookings','Review requests, send travel quotes and manage appointments','/mua-bookings'],
   ['Messages','Chat with your clients','/mua-messages'],
   ['Availability calendar','View bookings and protect unavailable time','/mua-calendar'],
   ['My services','Manage your makeup services and prices','/mua-services'],
   ['Portfolio','Update the looks clients discover','/mua-portfolio'],
   ['My profile','Edit your artist details and service cities','/mua-profile'],
   ['Wallet & payouts','Track your Beaura earnings and payouts','/mua-wallet'],
   ['Client reviews','Read ratings and feedback from clients','/mua-reviews'],
   ['Performance','Bookings, earnings and repeat-client insights','/mua-performance'],
   ['Beaura tier','Your tier, eligibility and progress','/mua-tier'],
   ['Help & support','Get help and contact Beaura','/help'],
   ['Terms & privacy','Review Beaura policies','/terms'],
  ].map(([title,desc,path])=><Pressable key={path} style={s.linkCard} onPress={()=>router.push(path as any)}><View style={{flex:1}}><Text style={s.linkTitle}>{title}</Text><Text style={s.linkDesc}>{desc}</Text></View><Text style={s.arrow}>›</Text></Pressable>)}
  <Pressable style={s.switchRole} onPress={()=>void switchToClient()}><Text style={s.switchRoleText}>Switch to client space</Text></Pressable>
  <Pressable style={s.logout} onPress={async()=>{await supabase.auth.signOut();router.replace('/home');}}><Text style={s.logoutText}>Sign out</Text></Pressable>
 </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:22,paddingBottom:50},logo:{fontSize:24,fontWeight:'800',color:'#171018',marginBottom:28},eyebrow:{fontSize:10,letterSpacing:2,color:'#8B50A9',fontWeight:'700'},title:{fontSize:29,fontWeight:'800',color:'#171018',marginTop:10},sub:{fontSize:13,color:'#6F6077',lineHeight:20,marginTop:8,marginBottom:18},error:{color:'#B42318',fontSize:12,marginBottom:12},statusCard:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:18,padding:16},statusTitle:{fontSize:14,fontWeight:'800',color:'#171018'},statusText:{fontSize:12,color:'#6F6077',lineHeight:18,marginTop:5},stats:{flexDirection:'row',gap:9,marginTop:14},stat:{flex:1,backgroundColor:'#F7EFFF',borderRadius:16,padding:14},statValue:{fontSize:25,fontWeight:'800',color:'#171018'},statLabel:{fontSize:10,color:'#6F6077',marginTop:4},sectionTitle:{fontSize:19,fontWeight:'800',color:'#171018',marginTop:28,marginBottom:12},linkCard:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:16,padding:16,marginBottom:9,flexDirection:'row',alignItems:'center'},linkTitle:{fontSize:14,fontWeight:'800',color:'#171018'},linkDesc:{fontSize:11,color:'#6F6077',marginTop:5,lineHeight:16},arrow:{fontSize:24,color:'#A855F7',marginLeft:12},switchRole:{alignItems:'center',padding:13,marginTop:12,borderWidth:1,borderColor:'#EADFF5',borderRadius:13},switchRoleText:{fontSize:12,color:'#7D42A5',fontWeight:'700'},logout:{alignItems:'center',padding:18,marginTop:8},logoutText:{fontSize:12,color:'#8B50A9',fontWeight:'700'}});
