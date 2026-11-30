import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';

type TierStatus = { current_tier?: string | null; recommended_tier?: string | null; evaluated_at?: string; metrics?: Record<string, any>; pending_request?: any; downgrade_grace?: any; history?: any[]; tiers?: any[] };
const pretty = (v: string) => v ? v.charAt(0).toUpperCase() + v.slice(1) : 'Not assigned';
export default function MuaTierScreen() {
  const router = useRouter();
  const [data, setData] = useState<TierStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const { data: result, error: queryError } = await supabase.rpc('get_my_mua_tier_status');
    if (queryError) setError(queryError.message); else { setData(result as TierStatus); setError(''); }
    setLoading(false);
  }, [router]);
  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (loading) return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;
  const metrics = data?.metrics || {};
  return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content}>
    <Pressable onPress={() => router.replace('/mua')}><Text style={s.back}>← Dashboard</Text></Pressable>
    <Text style={s.eyebrow}>ARTIST RECOGNITION</Text><Text style={s.title}>Your Beaura tier</Text><Text style={s.sub}>Your tier is evaluated from your verified profile, completed bookings, reviews and cancellation record.</Text>
    {error ? <Text style={s.error}>{error}</Text> : null}
    <View style={s.current}><Text style={s.label}>CURRENT TIER</Text><Text style={s.currentTier}>{pretty(data?.current_tier || '')}</Text><Text style={s.currentSub}>Recommended next: {pretty(data?.recommended_tier || '')}</Text></View>
    {data?.pending_request ? <View style={s.card}><Text style={s.cardTitle}>Tier request under review</Text><Text style={s.sub}>{pretty(data.pending_request.from_tier || '')} → {pretty(data.pending_request.to_tier || '')} · {data.pending_request.status || 'pending'}</Text></View> : null}
    {data?.downgrade_grace ? <View style={s.notice}><Text style={s.cardTitle}>Improvement period</Text><Text style={s.sub}>Your current tier is in a review period until {data.downgrade_grace.grace_ends_at ? new Date(data.downgrade_grace.grace_ends_at).toLocaleDateString('en-EG') : 'further notice'}.</Text></View> : null}
    <Text style={s.heading}>Your eligibility metrics</Text>
    <View style={s.card}>
      <Metric label="Completed bookings" value={metrics.completed_bookings ?? 0} />
      <Metric label="Average rating" value={metrics.average_rating == null ? '—' : Number(metrics.average_rating).toFixed(1) + ' / 5'} />
      <Metric label="Reviews" value={metrics.review_count ?? 0} />
      <Metric label="Cancellation rate" value={metrics.cancellation_rate == null ? '—' : Number(metrics.cancellation_rate).toFixed(1) + '%'} />
      <Metric label="Profile completion" value={(metrics.profile_completion ?? 0) + '%'} />
      <Metric label="Verification" value={metrics.verified ? 'Verified' : 'Pending'} />
    </View>
    <Text style={s.heading}>Tier levels</Text>
    {(data?.tiers || []).map((tier: any) => <View key={tier.tier_key} style={s.card}><View style={s.tierRow}><Text style={s.cardTitle}>{tier.display_name || pretty(tier.tier_key)}</Text><Text style={s.tierTag}>{tier.tier_key === data?.current_tier ? 'CURRENT' : tier.tier_key === data?.recommended_tier ? 'RECOMMENDED' : ''}</Text></View><Text style={s.sub}>{tier.description}</Text>{Array.isArray(tier.benefits) ? tier.benefits.map((b: string, i: number) => <Text key={i} style={s.benefit}>• {b}</Text>) : null}</View>)}
    <Text style={s.heading}>Recent tier history</Text>
    {(data?.history || []).length ? data!.history!.map((h: any) => <View key={h.id} style={s.history}><Text style={s.cardTitle}>{pretty(h.previous_tier || '')} → {pretty(h.new_tier || '')}</Text><Text style={s.sub}>{h.action} · {h.created_at ? new Date(h.created_at).toLocaleDateString('en-EG') : ''}</Text><Text style={s.sub}>{h.reason}</Text></View>) : <Text style={s.sub}>No tier decisions have been recorded yet.</Text>}
  </ScrollView></SafeAreaView>;
}
function Metric({label,value}:{label:string;value:any}) { return <View style={s.metric}><Text style={s.metricLabel}>{label}</Text><Text style={s.metricValue}>{String(value)}</Text></View>; }
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:20,paddingBottom:45},back:{color:'#8B50A9',fontSize:12,marginBottom:22},eyebrow:{fontSize:10,letterSpacing:1.7,color:'#8B50A9',fontWeight:'700'},title:{fontSize:29,fontWeight:'800',color:'#171018',marginTop:8},sub:{fontSize:12,color:'#6F6077',lineHeight:19,marginTop:6},error:{color:'#B42318',fontSize:12,marginTop:12},current:{backgroundColor:'#171018',borderRadius:19,padding:20,marginTop:20},label:{fontSize:9,color:'#D8C8E4',letterSpacing:1.5,fontWeight:'700'},currentTier:{fontSize:30,fontWeight:'800',color:'#fff',marginTop:8},currentSub:{fontSize:12,color:'#D8C8E4',marginTop:6},heading:{fontSize:18,fontWeight:'800',color:'#171018',marginTop:24,marginBottom:10},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:15,padding:15,marginBottom:9},notice:{backgroundColor:'#F7EFFF',borderRadius:15,padding:15,marginTop:12},cardTitle:{fontSize:14,fontWeight:'800',color:'#171018'},metric:{paddingVertical:9,borderBottomWidth:1,borderBottomColor:'#F2ECF7',flexDirection:'row',justifyContent:'space-between'},metricLabel:{fontSize:12,color:'#6F6077'},metricValue:{fontSize:12,color:'#171018',fontWeight:'800'},tierRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},tierTag:{fontSize:9,color:'#8B50A9',fontWeight:'800'},benefit:{fontSize:11,color:'#6F6077',marginTop:6},history:{borderLeftWidth:2,borderLeftColor:'#A855F7',paddingLeft:12,marginBottom:14}});