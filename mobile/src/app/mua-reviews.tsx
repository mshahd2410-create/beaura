import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';

type Review = { rating: number; review_text: string | null; comment: string | null; created_at: string | null; bride_id: string };
export default function MuaReviewsScreen() {
  const router = useRouter();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const { data, error: queryError } = await supabase.from('mua_reviews').select('rating,review_text,comment,created_at,bride_id').eq('mua_id', user.id).order('created_at', { ascending: false });
    if (queryError) setError(queryError.message); else { setReviews((data || []) as Review[]); setError(''); }
    setLoading(false);
  }, [router]);
  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const average = useMemo(() => reviews.length ? reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length : 0, [reviews]);
  if (loading) return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;
  return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content}>
    <Pressable onPress={() => router.replace('/mua')}><Text style={s.back}>← Dashboard</Text></Pressable>
    <Text style={s.eyebrow}>YOUR CLIENT FEEDBACK</Text><Text style={s.title}>Client reviews</Text><Text style={s.sub}>Feedback from clients after completed Beaura bookings.</Text>
    <View style={s.summary}><Text style={s.stars}>★ {average ? average.toFixed(1) : '—'}</Text><Text style={s.summaryText}>{reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</Text></View>
    {error ? <Text style={s.error}>{error}</Text> : null}
    {reviews.length ? reviews.map((r, i) => <View key={r.bride_id + '-' + i} style={s.card}><View style={s.row}><Text style={s.rating}>{'★'.repeat(Math.max(0, Math.min(5, Number(r.rating) || 0)))}{'☆'.repeat(5 - Math.max(0, Math.min(5, Number(r.rating) || 0)))}</Text><Text style={s.date}>{r.created_at ? new Date(r.created_at).toLocaleDateString('en-EG') : ''}</Text></View><Text style={s.comment}>{(r.review_text || r.comment || '').trim() || 'Star rating only — no written comment.'}</Text></View>) : <View style={s.card}><Text style={s.cardTitle}>No reviews yet</Text><Text style={s.sub}>When clients review completed bookings, their ratings and feedback will appear here.</Text></View>}
  </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:20,paddingBottom:45},back:{color:'#8B50A9',fontSize:12,marginBottom:22},eyebrow:{fontSize:10,letterSpacing:1.7,color:'#8B50A9',fontWeight:'700'},title:{fontSize:29,fontWeight:'800',color:'#171018',marginTop:8},sub:{fontSize:13,color:'#6F6077',lineHeight:20,marginTop:7},summary:{backgroundColor:'#171018',borderRadius:18,padding:19,marginTop:20,marginBottom:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},stars:{fontSize:27,fontWeight:'800',color:'#fff'},summaryText:{fontSize:12,color:'#EADFF5'},error:{color:'#B42318',fontSize:12,marginBottom:12},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:16,padding:16,marginBottom:10},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},rating:{color:'#B78A34',fontSize:17,letterSpacing:1},date:{color:'#8B7C91',fontSize:10},comment:{color:'#51465A',fontSize:13,lineHeight:21,marginTop:13},cardTitle:{fontSize:15,fontWeight:'800',color:'#171018'}});