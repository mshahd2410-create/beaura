import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';

type Profile = { first_name: string | null; last_name: string | null };
type Booking = { id: string; booking_date: string | null; status: string; total_price: number | null; mua_id: string };

export default function ClientScreen() {
  const router = useRouter();
  const [name, setName] = useState('Beautiful');
  const [upcoming, setUpcoming] = useState<Booking[]>([]);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const [{ data: profile }, { data: bookings }, { count }] = await Promise.all([
      supabase.from('bride_profiles').select('first_name,last_name').eq('id', user.id).maybeSingle(),
      supabase.from('bookings').select('id,booking_date,status,total_price,mua_id').eq('bride_id', user.id).order('created_at', { ascending: false }).limit(3),
      supabase.from('favorites').select('id', { count: 'exact', head: true }).eq('bride_id', user.id),
    ]);
    const p = profile as Profile | null;
    setName(p?.first_name || user.user_metadata?.first_name || 'Beautiful');
    setUpcoming((bookings || []) as Booking[]);
    setFavoriteCount(count || 0);
    setLoading(false);
    setRefreshing(false);
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/home');
  }

  if (loading) return <SafeAreaView style={styles.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#A855F7" />}>
        <View style={styles.header}>
          <View><Text style={styles.logo}>Beaura<Text style={{ color: '#A855F7' }}>.</Text></Text><Text style={styles.kicker}>YOUR BEAUTY, YOUR WAY</Text></View>
          <Pressable style={styles.avatar} onPress={() => router.push('/profile')}><Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text></Pressable>
        </View>
        <Text style={styles.greeting}>Welcome back, {name}.</Text>
        <Text style={styles.subtitle}>Your beauty plans, all in one place.</Text>
        <Pressable style={styles.search} onPress={() => router.push('/explore')}><Text style={styles.searchText}>⌕   Find your perfect makeup artist</Text></Pressable>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Your Beaura</Text><Text style={styles.sectionNote}>Everything you need</Text></View>
        <View style={styles.grid}>
          <QuickCard title="Explore artists" detail="Discover verified MUAs" symbol="⌕" onPress={() => router.push('/explore')} />
          <QuickCard title="Favorites" detail={favoriteCount + ' saved artists'} symbol="♡" onPress={() => router.push('/favorites')} />
          <QuickCard title="My bookings" detail="Requests and appointments" symbol="▤" onPress={() => router.push('/bookings')} />
          <QuickCard title="Messages" detail="Chat with your artists" symbol="✉" onPress={() => router.push('/messages')} />
          <QuickCard title="Wallet" detail="Your Beaura balance" symbol="◈" onPress={() => router.push('/wallet')} />
          <QuickCard title="Moments" detail="Your Beaura story" symbol="✧" onPress={() => router.push('/moments')} />
        </View>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Recent bookings</Text><Pressable onPress={() => router.push('/bookings')}><Text style={styles.link}>See all</Text></Pressable></View>
        {upcoming.length ? upcoming.map((b) => <Pressable key={b.id} style={styles.booking} onPress={() => router.push('/bookings')}><View><Text style={styles.bookingDate}>{b.booking_date || 'Date to be confirmed'}</Text><Text style={styles.bookingStatus}>{b.status.replaceAll('_', ' ')}</Text></View><Text style={styles.arrow}>›</Text></Pressable>) : <View style={styles.empty}><Text style={styles.emptyTitle}>Your next beautiful moment starts here.</Text><Text style={styles.emptyText}>Explore artists and find the right one for your occasion.</Text><Pressable style={styles.darkButton} onPress={() => router.push('/explore')}><Text style={styles.darkButtonText}>Explore artists</Text></Pressable></View>}
        <Pressable onPress={logout} style={styles.logout}><Text style={styles.logoutText}>Sign out</Text></Pressable>
      </ScrollView>
      <BottomNav active="Home" />
    </SafeAreaView>
  );
}

function QuickCard({ title, detail, symbol, onPress }: { title: string; detail: string; symbol: string; onPress: () => void }) {
  return <Pressable style={styles.quickCard} onPress={onPress}><Text style={styles.quickSymbol}>{symbol}</Text><Text style={styles.quickTitle}>{title}</Text><Text style={styles.quickDetail}>{detail}</Text><Text style={styles.arrow}>↗</Text></Pressable>;
}
export function BottomNav({ active }: { active: string }) {
  const router = useRouter();
  const items = [{ label: 'Home', route: '/client', icon: '⌂' }, { label: 'Explore', route: '/explore', icon: '⌕' }, { label: 'Bookings', route: '/bookings', icon: '▤' }, { label: 'Profile', route: '/profile', icon: '♡' }];
  return <View style={styles.bottom}>{items.map(item => <Pressable key={item.label} style={styles.navItem} onPress={() => router.replace(item.route as any)}><Text style={[styles.navIcon, active === item.label && styles.navActive]}>{item.icon}</Text><Text style={[styles.navText, active === item.label && styles.navTextActive]}>{item.label}</Text></Pressable>)}</View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF8FF' }, content: { padding: 21, paddingBottom: 30 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  logo: { color: '#171018', fontSize: 25, fontWeight: '800', letterSpacing: -1 }, kicker: { color: '#8B7C91', fontSize: 9, letterSpacing: 1.6, marginTop: 3 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#F1EAF8', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#7D45A5', fontWeight: '800', fontSize: 17 },
  greeting: { fontSize: 29, fontWeight: '800', color: '#171018', letterSpacing: -0.8 }, subtitle: { color: '#6F6077', fontSize: 14, marginTop: 7, marginBottom: 22 },
  search: { borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EADFF5', padding: 17, marginBottom: 30 }, searchText: { color: '#8B7C91', fontSize: 14 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, marginTop: 5 }, sectionTitle: { color: '#171018', fontSize: 18, fontWeight: '800' }, sectionNote: { color: '#8B7C91', fontSize: 11 }, link: { color: '#8B50B6', fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 11 }, quickCard: { width: '48%', minHeight: 126, borderRadius: 17, borderWidth: 1, borderColor: '#EADFF5', backgroundColor: '#FFFFFF', padding: 14 }, quickSymbol: { color: '#A855F7', fontSize: 22 }, quickTitle: { color: '#171018', fontSize: 14, fontWeight: '800', marginTop: 10 }, quickDetail: { color: '#8B7C91', fontSize: 11, marginTop: 4, paddingRight: 5 }, arrow: { position: 'absolute', right: 13, top: 12, color: '#A98EB8', fontSize: 17 },
  booking: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#EADFF5', padding: 16, marginBottom: 9, flexDirection: 'row', justifyContent: 'space-between' }, bookingDate: { color: '#171018', fontWeight: '700', fontSize: 13 }, bookingStatus: { color: '#8B7C91', fontSize: 11, marginTop: 5, textTransform: 'capitalize' },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#EADFF5', padding: 22 }, emptyTitle: { color: '#171018', fontWeight: '800', fontSize: 15 }, emptyText: { color: '#6F6077', fontSize: 12, lineHeight: 19, marginTop: 6 }, darkButton: { alignSelf: 'flex-start', backgroundColor: '#171018', borderRadius: 12, paddingHorizontal: 17, paddingVertical: 11, marginTop: 15 }, darkButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  logout: { alignSelf: 'center', padding: 14, marginTop: 20 }, logoutText: { color: '#8B7C91', fontSize: 12 }, bottom: { height: 68, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#EADFF5', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }, navItem: { alignItems: 'center', minWidth: 60 }, navIcon: { fontSize: 22, color: '#9A8E9F' }, navActive: { color: '#A855F7' }, navText: { fontSize: 10, color: '#9A8E9F', marginTop: 3 }, navTextActive: { color: '#A855F7', fontWeight: '800' },
});
