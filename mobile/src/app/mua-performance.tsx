import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';

type Booking = { id: string; bride_id: string | null; service_id: string | null; booking_date: string | null; created_at: string | null; status: string | null; completed_by_mua: boolean | null; mua_payout: number | null; service_price: number | null; platform_fee: number | null };
type Review = { rating: number | null };
type Service = { id: string; name: string };
const money = (n: number) => 'EGP ' + Math.round(n).toLocaleString('en-EG');
export default function MuaPerformanceScreen() {
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const [b, r, sv] = await Promise.all([
      supabase.from('bookings').select('id,bride_id,service_id,booking_date,created_at,status,completed_by_mua,mua_payout,service_price,platform_fee').eq('mua_id', user.id).order('created_at', { ascending: false }),
      supabase.from('mua_reviews').select('rating').eq('mua_id', user.id),
      supabase.from('mua_services').select('id,name').eq('mua_id', user.id),
    ]);
    const problems = [b.error?.message, r.error?.message, sv.error?.message].filter(Boolean);
    setError(problems.join(' · '));
    setBookings((b.data || []) as Booking[]); setReviews((r.data || []) as Review[]); setServices((sv.data || []) as Service[]);
    setLoading(false);
  }, [router]);
  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const stats = useMemo(() => {
    const completed = bookings.filter(b => b.completed_by_mua === true || (b.status || '').toLowerCase() === 'completed');
    const cancelled = bookings.filter(b => (b.status || '').toLowerCase().includes('cancelled'));
    const pending = bookings.filter(b => ['pending', 'confirmed_payment_pending'].includes((b.status || '').toLowerCase()));
    const earnings = completed.reduce((sum, b) => sum + (b.mua_payout == null ? Math.max(Number(b.service_price || 0) - Number(b.platform_fee ?? Math.round(Number(b.service_price || 0) * .1)), 0) : Math.max(Number(b.mua_payout), 0)), 0);
    const clientCounts = new Map<string, number>(); bookings.forEach(b => { if (b.bride_id) clientCounts.set(b.bride_id, (clientCounts.get(b.bride_id) || 0) + 1); });
    const ratings = reviews.map(r => Number(r.rating)).filter(n => Number.isFinite(n) && n >= 1 && n <= 5);
    const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    return { completed: completed.length, cancelled: cancelled.length, pending: pending.length, earnings, repeat: [...clientCounts.values()].filter(n => n > 1).length, avg, reviewCount: ratings.length };
  }, [bookings, reviews]);
  const popular = useMemo(() => {
    const counts = new Map<string, number>(); bookings.forEach(b => { if (b.service_id) counts.set(b.service_id, (counts.get(b.service_id) || 0) + 1); });
    const names = new Map(services.map(s => [s.id, s.name]));
    return [...counts].map(([id, count]) => ({ name: names.get(id) || 'Service', count })).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [bookings, services]);
  if (loading) return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;
  return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content}>
    <Pressable onPress={() => router.replace('/mua')}><Text style={s.back}>← Dashboard</Text></Pressable>
    <Text style={s.eyebrow}>BEAURA · YOUR BUSINESS</Text><Text style={s.title}>My performance</Text><Text style={s.sub}>Understand your bookings, earnings and client feedback.</Text>
    {error ? <Text style={s.error}>{error}</Text> : null}
    <View style={s.grid}>
      <Metric label="Total bookings" value={String(bookings.length)} /><Metric label="Completed" value={String(stats.completed)} /><Metric label="Total earned" value={money(stats.earnings)} /><Metric label="Repeat clients" value={String(stats.repeat)} />
      <Metric label="Pending requests" value={String(stats.pending)} /><Metric label="Cancelled" value={String(stats.cancelled)} /><Metric label="Average rating" value={stats.avg ? stats.avg.toFixed(1) + ' / 5' : '—'} /><Metric label="Reviews" value={String(stats.reviewCount)} />
    </View>
    <Text style={s.heading}>Most booked services</Text>
    {popular.length ? popular.map(item => <View key={item.name} style={s.listRow}><Text style={s.listName}>{item.name}</Text><Text style={s.listValue}>{item.count} bookings</Text></View>) : <View style={s.card}><Text style={s.sub}>Service statistics will appear when you receive bookings.</Text></View>}
    <Text style={s.note}>Earnings are calculated from completed bookings using the saved MUA payout when available, otherwise service price less platform fee.</Text>
  </ScrollView></SafeAreaView>;
}
function Metric({label,value}:{label:string;value:string}) { return <View style={s.metric}><Text style={s.metricLabel}>{label.toUpperCase()}</Text><Text style={s.metricValue}>{value}</Text></View>; }
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:20,paddingBottom:45},back:{color:'#8B50A9',fontSize:12,marginBottom:22},eyebrow:{fontSize:10,letterSpacing:1.7,color:'#8B50A9',fontWeight:'700'},title:{fontSize:29,fontWeight:'800',color:'#171018',marginTop:8},sub:{fontSize:13,color:'#6F6077',lineHeight:20,marginTop:7,marginBottom:18},error:{color:'#B42318',fontSize:12,marginBottom:12},grid:{flexDirection:'row',flexWrap:'wrap',gap:9},metric:{width:'48%',minHeight:100,backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:16,padding:14,justifyContent:'space-between'},metricLabel:{fontSize:9,color:'#8B7C91',letterSpacing:1,fontWeight:'700'},metricValue:{fontSize:20,color:'#171018',fontWeight:'800',marginTop:12},heading:{fontSize:18,color:'#171018',fontWeight:'800',marginTop:25,marginBottom:11},listRow:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:13,padding:14,marginBottom:8,flexDirection:'row',justifyContent:'space-between'},listName:{fontSize:13,color:'#171018',fontWeight:'700',flex:1},listValue:{fontSize:12,color:'#6F6077'},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:15,padding:15},note:{fontSize:11,color:'#8B7C91',lineHeight:17,marginTop:18}});