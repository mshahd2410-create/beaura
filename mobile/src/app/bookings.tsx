import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { BottomNav } from './client';
import DateTimeField from '@/components/date-time-field';
import BookingReschedulePanel from '@/components/booking-reschedule-panel';
import { createBookingNotification } from '@/lib/notifications';

type Booking = {
  id: string; booking_reference?: string | null; bride_id: string; mua_id: string; service_id: string | null;
  booking_date: string | null; booking_time: string | null; status: string; total_price: number | null;
  service_price?: number | null; location?: string | null; location_type?: string | null; notes?: string | null;
  travel_fee?: number | null; travel_fee_quote_status?: string | null; payment_status?: string | null; deposit_amount?: number | null; payment_proof_status?: string | null;
  payment_method?: string | null; cancellation_reason?: string | null; created_at: string;
  mua?: { first_name: string | null; last_name: string | null } | null;
  service?: { name: string | null; duration_minutes?: number | null } | null;
};

const TABS = ['all', 'pending', 'confirmed', 'completed', 'cancelled', 'disputed'];

export default function BookingsScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState('all');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [error, setError] = useState('');
  const [issueBooking, setIssueBooking] = useState<Booking | null>(null);
  const [issueReason, setIssueReason] = useState('');
  const [rescheduleBooking, setRescheduleBooking] = useState<Booking | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace('/login'); return; }
    const { data, error: loadError } = await supabase.from('bookings').select('*').eq('bride_id', user.id).order('created_at', { ascending: false });
    if (loadError) { setError(loadError.message); setLoading(false); return; }
    const bookings = data || [];
    const muaIds = [...new Set(bookings.map((b: any) => b.mua_id).filter(Boolean))];
    const serviceIds = [...new Set(bookings.map((b: any) => b.service_id).filter(Boolean))];
    const [muas, services] = await Promise.all([
      muaIds.length ? supabase.from('mua_profiles').select('id,first_name,last_name').in('id', muaIds) : Promise.resolve({ data: [] as any[] }),
      serviceIds.length ? supabase.from('mua_services').select('id,name,duration_minutes').in('id', serviceIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const { data: existingReviews } = await supabase.from('mua_reviews').select('booking_id').eq('bride_id', user.id).not('booking_id', 'is', null);
    setReviewedIds((existingReviews || []).map((r: any) => r.booking_id));
    setRows(bookings.map((b: any) => ({
      ...b,
      mua: muas.data?.find((m: any) => m.id === b.mua_id) || null,
      service: services.data?.find((s: any) => s.id === b.service_id) || null,
    })) as Booking[]);
    setError('');
    setLoading(false);
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { let channel: ReturnType<typeof supabase.channel> | null = null; (async () => { const { data: { user } } = await supabase.auth.getUser(); if (!user) return; channel = supabase.channel('bride-mobile-bookings-' + user.id).on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: 'bride_id=eq.' + user.id }, () => { void load(); }).subscribe(); })(); return () => { if (channel) void supabase.removeChannel(channel); }; }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => rows.filter((b) => {
    const status = (b.status || 'pending').toLowerCase();
    const matchesStatus = active === 'all' || (active === 'confirmed' ? ['confirmed', 'confirmed_payment_pending'].includes(status) : active === 'cancelled' ? status.includes('cancelled') : status === active);
    const name = `${b.mua?.first_name || ''} ${b.mua?.last_name || ''}`.toLowerCase();
    const q = search.trim().toLowerCase();
    return matchesStatus && (!q || name.includes(q) || (b.service?.name || '').toLowerCase().includes(q) || (b.location || '').toLowerCase().includes(q) || (b.booking_reference || '').toLowerCase().includes(q));
  }).sort((a, b) => {
    if (sort === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (sort === 'date-soonest') return new Date(a.booking_date || '9999-12-31').getTime() - new Date(b.booking_date || '9999-12-31').getTime();
    if (sort === 'date-latest') return new Date(b.booking_date || '').getTime() - new Date(a.booking_date || '').getTime();
    if (sort === 'price-low') return Number(a.total_price || 0) - Number(b.total_price || 0);
    if (sort === 'price-high') return Number(b.total_price || 0) - Number(a.total_price || 0);
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  }), [rows, active, sort, search]);

  async function cancelBooking(booking: Booking) {
    Alert.alert('Cancel booking?', 'Your cancellation will follow Beaura’s cancellation and refund rules.', [
      { text: 'Keep booking', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: () => { void (async () => {
        setBusyId(booking.id); setError('');
        const { error: rpcError } = await supabase.rpc('bride_cancel_booking_and_refund', { p_booking_id: booking.id, p_reason: 'Cancelled by client from Beaura mobile app' });
        if (rpcError) setError(rpcError.message);
        else await createBookingNotification({ userId: booking.mua_id, bookingId: booking.id, type: 'booking_cancelled', title: 'Client cancelled a booking', message: 'A client cancelled their booking request.', href: '/mua-bookings' });
        await load(); setBusyId('');
      })(); } },
    ]);
  }

  async function completeBooking(booking: Booking) {
    Alert.alert('Confirm appointment completed?', 'Confirm only after your appointment has taken place.', [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Confirm', onPress: () => { void (async () => {
        setBusyId(booking.id);
        const { error: rpcError } = await supabase.rpc('bride_confirm_booking_completed', { p_booking_id: booking.id, p_completion_photo_url: null });
        if (rpcError) setError(rpcError.message);
        else await createBookingNotification({ userId: booking.mua_id, bookingId: booking.id, type: 'completion_pending', title: 'Client confirmed completion', message: 'The client confirmed that the appointment is complete.', href: '/mua-bookings' });
        await load(); setBusyId('');
      })(); } },
    ]);
  }


  async function respondToTravelQuote(booking: Booking, accept: boolean) {
    setBusyId(booking.id); setError('');
    const { error: rpcError } = await supabase.rpc('bride_respond_to_travel_fee_quote', { p_booking_id: booking.id, p_accept: accept });
    if (rpcError) setError(rpcError.message);
    else await createBookingNotification({ userId: booking.mua_id, bookingId: booking.id, type: accept ? 'travel_fee_accepted' : 'travel_fee_declined', title: accept ? 'Travel quote accepted' : 'Travel quote declined', message: accept ? 'The client accepted your travel quote.' : 'The client declined your travel quote.', href: '/mua-bookings' });
    await load(); setBusyId('');
  }

  async function submitIssue() {
    if (!issueBooking || !issueReason.trim()) { setError('Please describe the issue first.'); return; }
    setBusyId(issueBooking.id);
    const { error: rpcError } = await supabase.rpc('report_booking_issue', { p_booking_id: issueBooking.id, p_reason: issueReason.trim() });
    if (rpcError) {
      setError(rpcError.message);
    } else {
      await createBookingNotification({ userId: issueBooking.mua_id, bookingId: issueBooking.id, type: 'dispute_opened', title: 'Client reported an issue', message: 'The client reported a problem with this booking.', href: '/mua-bookings' });
      setIssueBooking(null);
      setIssueReason('');
    }
    await load(); setBusyId('');
  }

  async function submitReview() {
    if (!reviewBooking) return;
    setBusyId(reviewBooking.id); setError('');
    const { error: reviewError } = await supabase.rpc('submit_mua_booking_review', { p_booking_id: reviewBooking.id, p_rating: reviewRating, p_review_text: reviewText.trim() || null });
    if (reviewError) setError(reviewError.message);
    else { setReviewedIds(old => [...old, reviewBooking.id]); setReviewBooking(null); setReviewText(''); setReviewRating(5); }
    await load(); setBusyId('');
  }

  async function sendReschedule() {
    if (!rescheduleBooking || !newDate || !newTime) { setError('Choose a new date and time.'); return; }
    setBusyId(rescheduleBooking.id);
    const { error: rpcError } = await supabase.rpc('create_booking_reschedule_request', {
      p_booking_id: rescheduleBooking.id,
      p_proposed_booking_date: newDate,
      p_proposed_booking_time: newTime,
    });
    if (rpcError) setError(rpcError.message);
    else { setRescheduleBooking(null); setNewDate(''); setNewTime(''); }
    await load(); setBusyId('');
  }

  if (loading) return <SafeAreaView style={s.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text style={s.logo}>Beaura<Text style={{ color: '#A855F7' }}>.</Text></Text>
        <Text style={s.title}>My bookings</Text>
        <Text style={s.sub}>Track your requests, manage appointments and stay in control.</Text>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <TextInput style={s.search} value={search} onChangeText={setSearch} placeholder="Search artist, service or location" placeholderTextColor="#A99EAE" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {TABS.map(tab => <Pressable key={tab} onPress={() => setActive(tab)} style={[s.chip, active === tab && s.chipActive]}><Text style={[s.chipText, active === tab && s.chipTextActive]}>{tab === 'all' ? 'All' : tab.replaceAll('_', ' ') } ({tab === 'all' ? rows.length : rows.filter(b => tab === 'cancelled' ? b.status.includes('cancelled') : tab === 'confirmed' ? ['confirmed','confirmed_payment_pending'].includes(b.status) : b.status === tab).length})</Text></Pressable>)}
        </ScrollView>
        <Text style={s.label}>SORT BOOKINGS</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          { [['newest','Newest'],['oldest','Oldest'],['date-soonest','Upcoming date'],['date-latest','Latest date'],['price-low','Price: low'],['price-high','Price: high']].map(([v,l]) => <Pressable key={v} onPress={() => setSort(v)} style={[s.chip, sort === v && s.chipActive]}><Text style={[s.chipText, sort === v && s.chipTextActive]}>{l}</Text></Pressable>)}
        </ScrollView>
        <View style={s.sectionHead}><Text style={s.sectionTitle}>Your appointments</Text><Text style={s.count}>{filtered.length} found</Text></View>
        {filtered.length ? filtered.map(b => {
          const status = (b.status || 'pending').toLowerCase();
          const canCancel = !['completed','disputed'].includes(status) && !status.includes('cancelled');
          const canReschedule = status === 'confirmed';
          const canComplete = status === 'confirmed';
          const expanded = expandedId === b.id;
          const artistName = `${b.mua?.first_name || 'Makeup'} ${b.mua?.last_name || 'artist'}`;
          return <View key={b.id} style={s.card}>
            <Pressable onPress={() => setExpandedId(expanded ? '' : b.id)} style={s.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={s.artist}>{artistName}</Text>
                <Text style={s.service}>{b.service?.name || 'Makeup service'}</Text>
                <Text style={s.date}>{b.booking_date || 'Date pending'}{b.booking_time ? ' · ' + b.booking_time.slice(0,5) : ''}</Text>
                <Text style={s.status}>{status.replaceAll('_',' ')}</Text>
              </View>
              <View style={s.priceBox}><Text style={s.price}>EGP {Number(b.total_price || b.service_price || 0).toLocaleString('en-EG')}</Text><Text style={s.chevron}>{expanded ? '−' : '+'}</Text></View>
            </Pressable>
            {expanded ? <View style={s.details}>
              {b.location ? <Text style={s.detail}>Location: {b.location}</Text> : null}
              {b.travel_fee_quote_status ? <Text style={s.detail}>Travel quote: {b.travel_fee_quote_status}{b.travel_fee != null ? ' · EGP ' + b.travel_fee : ''}</Text> : null}
              {b.travel_fee_quote_status === 'pending_bride_approval' ? <View style={s.quoteBox}><Text style={s.detail}>Your artist sent a travel fee quote of EGP {Number(b.travel_fee || 0).toLocaleString('en-EG')}. Accept it to continue to payment, or decline to cancel the request.</Text><Pressable style={s.primary} disabled={busyId === b.id} onPress={() => void respondToTravelQuote(b, true)}><Text style={s.primaryText}>Accept travel quote</Text></Pressable><Pressable style={s.danger} disabled={busyId === b.id} onPress={() => void respondToTravelQuote(b, false)}><Text style={s.dangerText}>Decline & cancel</Text></Pressable></View> : null}
              {status === 'confirmed_payment_pending' ? <Pressable style={s.primary} onPress={() => router.push(('/booking-payment/' + b.id) as any)}><Text style={s.primaryText}>{b.payment_proof_status === 'pending_review' ? 'View payment proof status' : 'Pay deposit / upload receipt'}</Text></Pressable> : null}
              {b.payment_status ? <Text style={s.detail}>Payment: {b.payment_status}</Text> : null}
              {b.cancellation_reason ? <Text style={s.detail}>Cancellation: {b.cancellation_reason}</Text> : null}
              <Text style={s.detail}>Booking reference: {b.booking_reference || b.id.slice(0,8)}</Text>
              {canReschedule ? <Pressable style={s.secondary} onPress={() => { setRescheduleBooking(b); setNewDate(b.booking_date || ''); setNewTime(b.booking_time?.slice(0,5) || ''); }}><Text style={s.secondaryText}>Request new date or time</Text></Pressable> : null}
              {canComplete ? <Pressable style={s.secondary} onPress={() => completeBooking(b)}><Text style={s.secondaryText}>Confirm appointment completed</Text></Pressable> : null}
              {status === 'completed' && !reviewedIds.includes(b.id) ? <Pressable style={s.primary} onPress={() => { setReviewBooking(b); setReviewRating(5); setReviewText(''); }}><Text style={s.primaryText}>Rate your makeup artist</Text></Pressable> : null}
              {status === 'completed' && reviewedIds.includes(b.id) ? <Text style={s.detail}>You have reviewed this artist for this booking.</Text> : null}
              {!['cancelled','completed'].includes(status) ? <Pressable style={s.secondary} onPress={() => { setIssueBooking(b); setIssueReason(''); }}><Text style={s.secondaryText}>Report a problem</Text></Pressable> : null}
              {canCancel ? <Pressable style={s.danger} disabled={busyId === b.id} onPress={() => cancelBooking(b)}><Text style={s.dangerText}>{busyId === b.id ? 'Please wait…' : 'Cancel booking'}</Text></Pressable> : null}
              <BookingReschedulePanel booking={b} viewerRole="bride" onChanged={load} />
            </View> : null}
          </View>;
        }) : <View style={s.empty}><Text style={s.emptyTitle}>No bookings found</Text><Text style={s.sub}>Try changing your filters or discover an artist to get started.</Text><Pressable style={s.primary} onPress={() => router.push('/explore')}><Text style={s.primaryText}>Explore artists</Text></Pressable></View>}
      </ScrollView>
      <BottomNav active="Bookings" />

      <Modal visible={!!issueBooking} transparent animationType="slide" onRequestClose={() => setIssueBooking(null)}>
        <View style={s.modalBackdrop}><View style={s.modal}><Text style={s.modalTitle}>Report a problem</Text><Text style={s.sub}>Tell Beaura what happened with this appointment.</Text><TextInput multiline value={issueReason} onChangeText={setIssueReason} style={s.textArea} placeholder="Describe the issue…" placeholderTextColor="#A99EAE" /><Pressable style={s.primary} onPress={() => void submitIssue()}><Text style={s.primaryText}>Submit report</Text></Pressable><Pressable onPress={() => setIssueBooking(null)} style={s.modalCancel}><Text style={s.secondaryText}>Go back</Text></Pressable></View></View>
      </Modal>

      <Modal visible={!!reviewBooking} transparent animationType="slide" onRequestClose={() => setReviewBooking(null)}>
        <View style={s.modalBackdrop}><View style={s.modal}><Text style={s.modalTitle}>Rate your experience</Text><Text style={s.sub}>Your feedback helps other clients discover great artists.</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 16 }}>{[1,2,3,4,5].map(n => <Pressable key={n} onPress={() => setReviewRating(n)}><Text style={{ fontSize: 32, color: n <= reviewRating ? '#C49A45' : '#D8D1DC' }}>★</Text></Pressable>)}</View>
          <TextInput multiline maxLength={1000} value={reviewText} onChangeText={setReviewText} style={s.textArea} placeholder="Share a few words about your experience (optional)…" placeholderTextColor="#A99EAE" />
          <Pressable style={s.primary} disabled={busyId === reviewBooking?.id} onPress={() => void submitReview()}><Text style={s.primaryText}>{busyId === reviewBooking?.id ? 'Submitting…' : 'Submit review'}</Text></Pressable>
          <Pressable onPress={() => setReviewBooking(null)} style={s.modalCancel}><Text style={s.secondaryText}>Not now</Text></Pressable>
        </View></View>
      </Modal>

      <Modal visible={!!rescheduleBooking} transparent animationType="slide" onRequestClose={() => setRescheduleBooking(null)}>
        <View style={s.modalBackdrop}><View style={s.modal}><Text style={s.modalTitle}>Request a new time</Text><Text style={s.sub}>The artist must accept before your appointment changes.</Text><Text style={s.label}>NEW DATE</Text><DateTimeField mode="date" value={newDate} onChange={setNewDate} minimumDate={new Date()} /><Text style={s.label}>NEW TIME</Text><DateTimeField mode="time" value={newTime} onChange={setNewTime} /><Pressable style={s.primary} onPress={() => void sendReschedule()}><Text style={s.primaryText}>Send request</Text></Pressable><Pressable onPress={() => setRescheduleBooking(null)} style={s.modalCancel}><Text style={s.secondaryText}>Cancel</Text></Pressable></View></View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:20,paddingBottom:110},logo:{fontSize:24,fontWeight:'800',color:'#171018',marginBottom:24},title:{fontSize:30,fontWeight:'800',color:'#171018'},sub:{fontSize:13,color:'#6F6077',lineHeight:20,marginTop:7,marginBottom:16},error:{color:'#B42318',backgroundColor:'#FEF3F2',padding:12,borderRadius:12,marginBottom:12,fontSize:12},search:{height:48,borderWidth:1,borderColor:'#EADFF5',borderRadius:14,paddingHorizontal:14,backgroundColor:'#fff',color:'#171018',marginBottom:14},chips:{gap:8,paddingVertical:4,paddingRight:8},chip:{borderWidth:1,borderColor:'#EADFF5',borderRadius:24,paddingHorizontal:13,paddingVertical:9,backgroundColor:'#fff'},chipActive:{backgroundColor:'#171018',borderColor:'#171018'},chipText:{fontSize:11,color:'#6F6077',textTransform:'capitalize'},chipTextActive:{color:'#fff'},label:{fontSize:10,fontWeight:'700',letterSpacing:1.5,color:'#8B50A9',marginTop:12,marginBottom:8},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:20,marginBottom:10},sectionTitle:{fontSize:19,fontWeight:'800',color:'#171018'},count:{fontSize:11,color:'#6F6077'},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:18,marginBottom:12,overflow:'hidden'},cardTop:{padding:16,flexDirection:'row',alignItems:'center'},artist:{fontSize:15,fontWeight:'800',color:'#171018'},service:{fontSize:12,color:'#6F6077',marginTop:4},date:{fontSize:12,color:'#6F6077',marginTop:7},status:{fontSize:11,color:'#8B50A9',fontWeight:'700',marginTop:6,textTransform:'capitalize'},priceBox:{alignItems:'flex-end',gap:12},price:{fontSize:12,fontWeight:'800',color:'#171018'},chevron:{fontSize:20,color:'#A855F7'},details:{borderTopWidth:1,borderColor:'#F0E8F6',padding:14,gap:9},quoteBox:{backgroundColor:'#F7EFFF',borderRadius:13,padding:12,gap:8},detail:{fontSize:12,color:'#6F6077'},secondary:{borderWidth:1,borderColor:'#EADFF5',borderRadius:12,padding:12,alignItems:'center'},secondaryText:{fontSize:12,fontWeight:'700',color:'#7D42A5'},danger:{borderWidth:1,borderColor:'#F2C8C8',borderRadius:12,padding:12,alignItems:'center'},dangerText:{fontSize:12,fontWeight:'700',color:'#B42318'},empty:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:18,padding:22},emptyTitle:{fontSize:17,fontWeight:'800',color:'#171018'},primary:{backgroundColor:'#171018',borderRadius:14,padding:14,alignItems:'center',marginTop:12},primaryText:{fontSize:13,fontWeight:'700',color:'#fff'},modalBackdrop:{flex:1,backgroundColor:'rgba(23,16,24,0.3)',justifyContent:'center',padding:20},modal:{backgroundColor:'#fffafc',borderRadius:22,padding:20},modalTitle:{fontSize:21,fontWeight:'800',color:'#171018'},textArea:{minHeight:110,borderWidth:1,borderColor:'#EADFF5',borderRadius:14,padding:12,textAlignVertical:'top',backgroundColor:'#fff',color:'#171018'},modalCancel:{alignItems:'center',padding:14}
});
