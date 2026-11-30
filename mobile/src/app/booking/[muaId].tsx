import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Keyboard, Pressable, SafeAreaView, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import MapView, { Marker, MapPressEvent, Region } from 'react-native-maps';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

type LocationType = 'client_home' | 'hotel' | 'event_venue' | 'own_studio';
type ServiceTier = { id: string; min_people: number; max_people: number; price_per_person: number };
type Service = {
  id: string; name: string; price: number; duration_minutes: number; is_trial: boolean;
  group_pricing_enabled: boolean; group_tiers: ServiceTier[];
};
type LocationOption = { value: LocationType; label: string };
type PlaceSuggestion = { placeId: string; text: string };
type PickedLocation = { latitude: number; longitude: number; placeId: string | null };
const MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';
const LOCATION_OPTIONS: LocationOption[] = [
  { value: 'client_home', label: "Client's home" },
  { value: 'hotel', label: 'Hotel' },
  { value: 'event_venue', label: 'Event venue' },
  { value: 'own_studio', label: "Artist's own studio" },
];
const CAIRO_REGION: Region = {
  latitude: 30.0444, longitude: 31.2357,
  latitudeDelta: 0.12, longitudeDelta: 0.12,
};
const money = (value: number) => value.toLocaleString('en-EG', { maximumFractionDigits: 2 });
const todayInCairo = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export default function BookingScreen() {
  const { muaId } = useLocalSearchParams<{ muaId: string }>();
  const router = useRouter();
  const [artist, setArtist] = useState<{ first_name: string; last_name: string } | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [acceptedLocations, setAcceptedLocations] = useState<LocationType[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [serviceId, setServiceId] = useState('');
  const [groupSize, setGroupSize] = useState(1);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('');
  const [locationType, setLocationType] = useState<LocationType | ''>('');
  const [address, setAddress] = useState('');
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [mapRegion, setMapRegion] = useState<Region>(CAIRO_REGION);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [notes, setNotes] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoMessage, setPromoMessage] = useState('');
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletLoading, setWalletLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'credit_balance'>('card');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const selectedService = services.find((item) => item.id === serviceId);
  const matchingTier = useMemo(() => {
    if (!selectedService || groupSize < 2) return null;
    return selectedService.group_tiers.find((tier) =>
      groupSize >= tier.min_people && groupSize <= tier.max_people
    ) || null;
  }, [selectedService, groupSize]);
  const invalidGroupSize = !!selectedService?.group_pricing_enabled && groupSize > 1 && !matchingTier;
  const servicePrice = selectedService
    ? (matchingTier ? matchingTier.price_per_person * groupSize : selectedService.price)
    : 0;
  const artistName = artist ? (artist.first_name + ' ' + artist.last_name).trim() : 'Makeup artist';
  const selectedLocationLabel = LOCATION_OPTIONS.find((item) => item.value === locationType)?.label || '';
  const canUseWallet = walletBalance > 0;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingPage(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/login');
        return;
      }
      const [artistResult, locationsResult, walletResult] = await Promise.all([
        supabase.from('mua_profiles').select(`
          id, first_name, last_name, verified, status,
          mua_services (
            id, name, price, duration_minutes, is_trial, group_pricing_enabled,
            mua_service_group_tiers (id, min_people, max_people, price_per_person)
          )
        `).eq('id', muaId).eq('verified', true).eq('status', 'active').single(),
        supabase.from('mua_service_locations').select('location_type')
          .eq('mua_id', muaId).eq('is_accepted', true),
        supabase.from('wallets').select('available_balance')
          .eq('user_id', user.id).eq('user_type', 'bride').maybeSingle(),
      ]);
      if (!active) return;
      if (artistResult.error || !artistResult.data) {
        setArtist(null);
      } else {
        const row = artistResult.data;
        setArtist({ first_name: row.first_name || '', last_name: row.last_name || '' });
        const mapped: Service[] = (row.mua_services || []).map((item: any) => ({
          id: item.id, name: item.name, price: Number(item.price || 0),
          duration_minutes: Number(item.duration_minutes || 90), is_trial: !!item.is_trial,
          group_pricing_enabled: !!item.group_pricing_enabled,
          group_tiers: (item.mua_service_group_tiers || []).map((tier: any) => ({
            id: tier.id, min_people: Number(tier.min_people), max_people: Number(tier.max_people),
            price_per_person: Number(tier.price_per_person),
          })).sort((a: ServiceTier, b: ServiceTier) => a.min_people - b.min_people),
        }));
        setServices(mapped);
        if (mapped[0]) setServiceId(mapped[0].id);
      }
      const locations = (locationsResult.data || []).map((item: any) => item.location_type as LocationType);
      setAcceptedLocations(locations);
      if (locations[0]) setLocationType(locations[0]);
      setWalletBalance(Number(walletResult.data?.available_balance || 0));
      setLoadingPage(false);
      setWalletLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [muaId, router]);

  async function searchPlaces(value: string) {
    setSearchText(value);
    setAddress('');
    setPicked(null);
    if (value.trim().length < 3 || !MAPS_KEY) {
      setSuggestions([]);
      return;
    }
    setSearching(true);
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': MAPS_KEY,
          'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text',
        },
        body: JSON.stringify({ input: value, includedRegionCodes: ['eg'], languageCode: 'en' }),
      });
      const json = await response.json();
      const found: PlaceSuggestion[] = (json.suggestions || [])
        .filter((item: any) => item.placePrediction)
        .map((item: any) => ({
          placeId: item.placePrediction.placeId,
          text: item.placePrediction.text?.text || '',
        }));
      setSuggestions(found);
    } catch {
      setSuggestions([]);
    } finally {
      setSearching(false);
    }
  }

  async function selectPlace(item: PlaceSuggestion) {
    Keyboard.dismiss();
    setSearching(true);
    try {
      const response = await fetch(
        'https://places.googleapis.com/v1/places/' + encodeURIComponent(item.placeId) + '?fields=id,formattedAddress,location',
        { headers: { 'X-Goog-Api-Key': MAPS_KEY } }
      );
      const place = await response.json();
      if (!response.ok || !place.location) throw new Error('Place details unavailable');
      const point = {
        latitude: Number(place.location.latitude),
        longitude: Number(place.location.longitude),
        placeId: place.id || item.placeId,
      };
      setPicked(point);
      setAddress(place.formattedAddress || item.text);
      setSearchText(place.formattedAddress || item.text);
      setSuggestions([]);
      setMapRegion({ ...point, latitudeDelta: 0.008, longitudeDelta: 0.008 });
    } catch {
      Alert.alert('Location unavailable', 'We could not select that address. Please try another result.');
    } finally {
      setSearching(false);
    }
  }

  async function updatePin(latitude: number, longitude: number) {
    setPicked({ latitude, longitude, placeId: null });
    setMapRegion({ latitude, longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 });
    try {
      const response = await fetch(
        'https://maps.googleapis.com/maps/api/geocode/json?latlng=' + latitude + ',' + longitude + '&key=' + MAPS_KEY
      );
      const json = await response.json();
      const formatted = json.results?.[0]?.formatted_address;
      if (formatted) {
        setAddress(formatted);
        setSearchText(formatted);
      } else {
        setAddress(latitude.toFixed(6) + ', ' + longitude.toFixed(6));
      }
    } catch {
      setAddress(latitude.toFixed(6) + ', ' + longitude.toFixed(6));
    }
    setSuggestions([]);
  }

  async function applyPromo() {
    setPromoMessage('');
    if (!selectedService) return setPromoMessage('Please select a service first.');
    if (invalidGroupSize) return setPromoMessage('Please choose a valid group size first.');
    const code = promoInput.trim().toUpperCase();
    if (!code) return setPromoMessage('Please enter a promo code.');
    setPromoBusy(true);
    try {
      const { data, error: promoError } = await supabase.from('promo_codes')
        .select('*').ilike('code', code).maybeSingle();
      if (promoError || !data) {
        setPromoMessage(promoError?.message || 'This promo code does not exist.');
        return;
      }
      if (!data.is_active) return setPromoMessage('This promo code is not active.');
      if (data.expires_at && new Date(data.expires_at) <= new Date()) return setPromoMessage('This promo code has expired.');
      if (data.max_uses !== null && data.used_count >= data.max_uses) return setPromoMessage('This promo code has reached its usage limit.');
      const discount = Math.round(servicePrice * 0.1 * 100) / 100;
      if (discount <= 0) return setPromoMessage('This promo code cannot be applied.');
      setPromoCode(data.code);
      setPromoDiscount(discount);
      setPromoMessage('Promo ' + data.code + ' applied. You saved EGP ' + money(discount) + '.');
    } catch {
      setPromoMessage('Something went wrong while checking the promo code.');
    } finally {
      setPromoBusy(false);
    }
  }

  async function submitBooking() {
    setError('');
    if (!selectedService || !bookingDate || !bookingTime || !locationType || !address.trim() || !picked) {
      setError('Please complete the service, date, time and location, then confirm your map pin.');
      return;
    }
    if (bookingDate < todayInCairo()) return setError('Please choose today or a future date in Egypt time.');
    if (!acceptedLocations.includes(locationType)) return setError("Please choose one of the artist's accepted booking locations.");
    if (invalidGroupSize) return setError('Please choose a group size covered by the artist’s group pricing.');
    if (paymentMethod === 'credit_balance' && !canUseWallet) return setError('Your Beaura Wallet balance is not available. Choose InstaPay / Mobile Wallet instead.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(bookingTime)) return setError('Enter the time in 24-hour format, for example 18:30.');
    setSubmitting(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        router.replace('/login');
        return;
      }
      // This is the same server-side function used by the website.
      // Prices, availability, fees and booking insertion are validated in the database.
      const { data, error: bookingError } = await supabase.rpc('create_beaura_booking', {
        p_service_id: serviceId,
        p_booking_date: bookingDate,
        p_booking_time: bookingTime,
        p_group_size: groupSize,
        p_location_type: locationType,
        p_location: address.trim(),
        p_notes: notes.trim() || null,
        p_promo_code: promoCode,
        p_payment_method: paymentMethod === 'credit_balance' ? 'wallet' : 'card',
        p_use_wallet_credit: paymentMethod === 'credit_balance',
        p_location_latitude: picked.latitude,
        p_location_longitude: picked.longitude,
        p_location_place_id: picked.placeId,
      });
      if (bookingError) {
        setError(bookingError.message || "We couldn't create your booking request.");
        return;
      }
      const bookingRow: any = Array.isArray(data) ? data[0] : data;
      if (!bookingRow?.id) {
        setError('The booking response was incomplete. Please contact support before trying again.');
        return;
      }
      setSuccess(true);
    } catch {
      setError('Something went wrong while sending your booking request.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingPage) return <SafeAreaView style={styles.screen}><ActivityIndicator color="#A855F7" style={{ flex: 1 }} /></SafeAreaView>;
  if (!artist) return <SafeAreaView style={styles.screen}><View style={styles.center}><Text style={styles.heading}>Artist not found</Text><Text style={styles.muted}>This artist may no longer be available.</Text><Action label="Go back" onPress={() => router.back()} /></View></SafeAreaView>;

  if (success) return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.successWrap}>
        <View style={styles.successIcon}><Text style={styles.successCheck}>✓</Text></View>
        <Text style={styles.eyebrow}>REQUEST SENT</Text>
        <Text style={styles.successTitle}>Your glam request is on its way.</Text>
        <Text style={styles.mutedCenter}>Your booking was sent to {artistName}. Please wait for her to review your address and send you the travel quote. You can accept or decline it before any payment is taken.</Text>
        <View style={styles.summaryCard}>
          <SummaryRow label="Service" value={selectedService?.name || 'Makeup service'} />
          <SummaryRow label="People" value={String(groupSize)} />
          <SummaryRow label="Location" value={selectedLocationLabel} />
          <SummaryRow label="Travel fee" value={locationType === 'own_studio' ? 'EGP 0' : 'Quote pending'} />
          <SummaryRow label="Service subtotal" value={'EGP ' + money(servicePrice)} />
          <Text style={styles.smallMuted}>No payment or wallet deduction has been made yet. Your final deposit is calculated after you accept the artist’s quote.</Text>
        </View>
        <Action label="View my bookings" onPress={() => router.replace('/bookings')} />
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Back to artist</Text></Pressable>
          <Text style={styles.brand}>BEAURA<Text style={styles.brandDot}>.</Text></Text>
          <Text style={styles.topLabel}>Booking</Text>
        </View>
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>YOUR BEAUTY EXPERIENCE STARTS HERE</Text>
          <Text style={styles.heroTitle}>Let's book your <Text style={styles.heroAccent}>glam time.</Text></Text>
          <Text style={styles.muted}>You're booking with <Text style={styles.strong}>{artistName}</Text>. Choose your service, tell us when and where, and send your request.</Text>
        </View>

        <Section number="01" title="Choose your service" description="What kind of glam are you looking for?">
          {services.length ? services.map((service) => {
            const active = service.id === serviceId;
            return (
              <Pressable key={service.id} onPress={() => { setServiceId(service.id); setGroupSize(1); setPromoCode(null); setPromoDiscount(0); setPromoMessage(''); }} style={[styles.optionCard, active && styles.optionSelected]}>
                <View style={styles.between}>
                  <Text style={styles.optionTitle}>{service.name}</Text>
                  <Text style={active ? styles.selectedMark : styles.unselectedMark}>{active ? '✓' : ''}</Text>
                </View>
                {service.is_trial ? <Text style={styles.trialTag}>TRIAL MAKEUP</Text> : null}
                <Text style={styles.smallMuted}>{service.duration_minutes} minutes</Text>
                <View style={styles.between}>
                  <View><Text style={styles.miniLabel}>STARTING FROM</Text><Text style={styles.price}>EGP {money(service.price)}</Text></View>
                  {service.group_pricing_enabled ? <Text style={styles.tag}>Group pricing</Text> : null}
                </View>
              </Pressable>
            );
          }) : <Text style={styles.muted}>This artist hasn't added any services yet.</Text>}
        </Section>

        {selectedService?.group_pricing_enabled ? (
          <Section number="02" title="Who's getting glam?" description="Book for yourself or bring your group. Group prices are set by the artist.">
            <View style={styles.rowWrap}>
              <Action label="Just me" variant={groupSize === 1 ? 'selected' : 'light'} onPress={() => setGroupSize(1)} />
              <Action label="Group booking" variant={groupSize > 1 ? 'selected' : 'light'} onPress={() => setGroupSize(Math.max(2, selectedService.group_tiers[0]?.min_people || 2))} />
            </View>
            {groupSize > 1 ? <>
              <Text style={styles.fieldLabel}>HOW MANY PEOPLE?</Text>
              <View style={styles.counterRow}>
                <Action label="−" variant="light" onPress={() => setGroupSize(Math.max(2, groupSize - 1))} />
                <Text style={styles.counter}>{groupSize}</Text>
                <Action label="+" variant="light" onPress={() => setGroupSize(groupSize + 1)} />
              </View>
              <Text style={styles.fieldLabel}>AVAILABLE GROUP PRICES</Text>
              {selectedService.group_tiers.map((tier) => {
                const active = groupSize >= tier.min_people && groupSize <= tier.max_people;
                return <Pressable key={tier.id} onPress={() => setGroupSize(Math.max(2, tier.min_people))} style={[styles.tierCard, active && styles.optionSelected]}>
                  <Text style={styles.optionTitle}>{tier.min_people === tier.max_people ? tier.min_people + ' people' : tier.min_people + '–' + tier.max_people + ' people'}</Text>
                  <Text style={styles.price}>EGP {money(tier.price_per_person)} <Text style={styles.smallMuted}>per person</Text></Text>
                </Pressable>;
              })}
              {invalidGroupSize ? <Text style={styles.errorText}>No group price is available for {groupSize} people.</Text> : null}
              {matchingTier ? <View style={styles.notice}><Text style={styles.strong}>Group total: EGP {money(servicePrice)}</Text><Text style={styles.smallMuted}>EGP {money(matchingTier.price_per_person)} × {groupSize} people</Text></View> : null}
            </> : null}
          </Section>
        ) : null}

        <Section number={selectedService?.group_pricing_enabled ? '03' : '02'} title="When and where?" description="Tell the artist when and where you need your makeup done.">
          <Text style={styles.fieldLabel}>BOOKING DATE</Text>
          <TextInput value={bookingDate} onChangeText={setBookingDate} placeholder="YYYY-MM-DD" placeholderTextColor="#A99BAD" style={styles.input} autoCapitalize="none" />
          <Text style={styles.helper}>Use Egypt date format, for example 2026-12-15. Today: {todayInCairo()}</Text>
          <Text style={styles.fieldLabel}>PREFERRED TIME (EGYPT TIME)</Text>
          <TextInput value={bookingTime} onChangeText={setBookingTime} placeholder="18:30" placeholderTextColor="#A99BAD" style={styles.input} keyboardType="numbers-and-punctuation" />
          <Text style={styles.fieldLabel}>WHERE WOULD YOU LIKE YOUR MAKEUP DONE?</Text>
          {acceptedLocations.length ? <View style={styles.rowWrap}>{acceptedLocations.map((value) => {
            const label = LOCATION_OPTIONS.find((item) => item.value === value)?.label || value;
            return <Action key={value} label={label} variant={locationType === value ? 'selected' : 'light'} onPress={() => setLocationType(value)} />;
          })}</View> : <Text style={styles.noticeText}>This artist hasn't selected any available booking locations yet. Please contact the artist.</Text>}
          {locationType ? <View style={styles.notice}><Text style={styles.strong}>{locationType === 'own_studio' ? 'Studio booking — no travel fee.' : 'The artist will review your address and send a travel quote after your request.'}</Text><Text style={styles.smallMuted}>You can accept or decline the quote before any payment is taken.</Text></View> : null}

          <Text style={styles.fieldLabel}>SEARCH YOUR ADDRESS</Text>
          <TextInput value={searchText} onChangeText={searchPlaces} placeholder="Search street, area, building..." placeholderTextColor="#A99BAD" style={styles.input} />
          {searching ? <ActivityIndicator color="#A855F7" style={{ margin: 10 }} /> : null}
          {suggestions.map((item) => <Pressable key={item.placeId} onPress={() => void selectPlace(item)} style={styles.suggestion}><Text style={styles.suggestionText}>⌖  {item.text}</Text></Pressable>)}
          {!MAPS_KEY ? <Text style={styles.errorText}>Google Maps key not found. Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY to mobile/.env and restart Expo.</Text> : null}
          <View style={styles.mapHeading}><Text style={styles.optionTitle}>Pin your exact location</Text><Text style={styles.smallMuted}>Search for your address, tap the map or drag the pin to your entrance.</Text></View>
          <View style={styles.mapFrame}>
            <MapView style={styles.map} region={mapRegion} onRegionChangeComplete={setMapRegion} onPress={(event: MapPressEvent) => void updatePin(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude)}>
              {picked ? <Marker coordinate={{ latitude: picked.latitude, longitude: picked.longitude }} draggable onDragEnd={(event) => void updatePin(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude)} /> : null}
            </MapView>
          </View>
          <View style={styles.notice}>
            <Text style={styles.strong}>{picked ? '✓ Exact location selected' : 'No location selected yet'}</Text>
            <Text style={styles.smallMuted}>{address || 'Select an address above or tap the map to place your pin.'}</Text>
            {picked ? <Text style={styles.smallMuted}>Coordinates: {picked.latitude.toFixed(6)}, {picked.longitude.toFixed(6)}</Text> : null}
          </View>
          <Text style={styles.fieldLabel}>ADDITIONAL NOTES (OPTIONAL)</Text>
          <TextInput value={notes} onChangeText={setNotes} placeholder="Share any details the artist should know..." placeholderTextColor="#A99BAD" style={[styles.input, styles.notes]} multiline textAlignVertical="top" />
        </Section>

        {selectedService ? <Section number={selectedService.group_pricing_enabled ? '04' : '03'} title="A little something extra?" description="Have a promo code? Apply it here.">
          <TextInput value={promoInput} onChangeText={(value) => { setPromoInput(value.toUpperCase()); setPromoMessage(''); }} editable={!promoCode} placeholder="Enter promo code" placeholderTextColor="#A99BAD" style={styles.input} autoCapitalize="characters" />
          {promoCode ? <Action label="Remove code" variant="light" onPress={() => { setPromoCode(null); setPromoDiscount(0); setPromoInput(''); setPromoMessage(''); }} /> : <Action label={promoBusy ? 'Checking...' : 'Apply code'} onPress={() => void applyPromo()} disabled={promoBusy} />}
          {promoMessage ? <Text style={promoDiscount ? styles.successText : styles.errorText}>{promoMessage}</Text> : null}
        </Section> : null}

        {selectedService ? <Section number={selectedService.group_pricing_enabled ? '05' : '04'} title="Payment preference" description="Choose how you would prefer to pay after the artist confirms your booking.">
          <Pressable onPress={() => setPaymentMethod('credit_balance')} disabled={!canUseWallet} style={[styles.paymentCard, paymentMethod === 'credit_balance' && styles.optionSelected, !canUseWallet && styles.disabled]}>
            <Text style={styles.optionTitle}>Beaura Wallet</Text><Text style={styles.smallMuted}>{walletLoading ? 'Loading your balance...' : 'Available balance: EGP ' + money(walletBalance)}</Text>
          </Pressable>
          <Pressable onPress={() => setPaymentMethod('card')} style={[styles.paymentCard, paymentMethod === 'card' && styles.optionSelected]}>
            <Text style={styles.optionTitle}>InstaPay / Mobile Wallet</Text><Text style={styles.smallMuted}>Pay the deposit after the artist confirms and sends the quote. You will upload payment proof.</Text>
          </Pressable>
          <Text style={styles.smallMuted}>This is only your preferred payment method. No payment or wallet deduction is made when you submit this request.</Text>
        </Section> : null}

        <Section number="SUMMARY" title="Your booking" description="A little overview before you send your request.">
          <SummaryRow label="Makeup artist" value={artistName} />
          <SummaryRow label="Selected service" value={selectedService?.name || 'Choose a service'} />
          {selectedService?.group_pricing_enabled ? <SummaryRow label="Group size" value={groupSize + (groupSize === 1 ? ' person' : ' people')} /> : null}
          <SummaryRow label="Booking date" value={bookingDate || 'Date not selected'} />
          <SummaryRow label="Preferred time" value={bookingTime ? bookingTime + ' (Egypt time)' : 'Time not selected'} />
          <SummaryRow label="Location type" value={selectedLocationLabel || 'Not selected'} />
          <SummaryRow label="Address" value={address || 'Not selected'} />
          <View style={styles.divider} />
          <SummaryRow label="Service price" value={'EGP ' + money(servicePrice)} />
          {promoDiscount > 0 ? <SummaryRow label="Promo saving" value={'− EGP ' + money(promoDiscount)} /> : null}
          <View style={styles.notice}><Text style={styles.strong}>Travel fee quoted after your request</Text><Text style={styles.smallMuted}>The artist reviews your exact location and enters a travel quote. Your final total, platform fees and deposit are calculated after you accept it.</Text></View>
          <SummaryRow label="Payment preference" value={paymentMethod === 'credit_balance' ? 'Beaura Wallet' : 'InstaPay / Mobile Wallet'} />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Action label={submitting ? 'Sending request...' : 'Send booking request  ›'} onPress={() => void submitBooking()} disabled={submitting || !selectedService || invalidGroupSize || !locationType || !picked || !acceptedLocations.includes(locationType)} />
          <Text style={styles.smallMuted}>Your request goes to the artist for confirmation. No payment is taken at this stage.</Text>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ number, title, description, children }: { number: string; title: string; description: string; children: React.ReactNode }) {
  return <View style={styles.section}><View style={styles.sectionHead}><View style={styles.sectionIcon}><Text style={styles.sectionIconText}>✧</Text></View><View style={{ flex: 1 }}><Text style={styles.eyebrow}>STEP {number}</Text><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.muted}>{description}</Text></View></View>{children}</View>;
}
function Action({ label, onPress, variant = 'dark', disabled = false }: { label: string; onPress: () => void; variant?: 'dark' | 'light' | 'selected'; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} style={[styles.action, variant === 'dark' && styles.actionDark, variant === 'light' && styles.actionLight, variant === 'selected' && styles.actionSelected, disabled && styles.disabled]}><Text style={[styles.actionText, variant === 'dark' && styles.actionTextDark, variant === 'selected' && styles.actionTextSelected]}>{label}</Text></Pressable>;
}
function SummaryRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.summaryRow}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{value}</Text></View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fffafc' }, page: { padding: 20, paddingBottom: 50 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 34 },
  back: { color: '#806f85', fontSize: 13 }, brand: { color: '#171018', fontSize: 13, fontWeight: '800', letterSpacing: 3 }, brandDot: { color: '#A855F7' }, topLabel: { color: '#806f85', fontSize: 12 },
  intro: { marginBottom: 28 }, eyebrow: { color: '#9876a9', fontSize: 10, letterSpacing: 2, fontWeight: '700', marginBottom: 8 },
  heroTitle: { color: '#171018', fontSize: 38, lineHeight: 44, fontWeight: '300', letterSpacing: -1.8, marginBottom: 12 }, heroAccent: { color: '#9876a9' },
  muted: { color: '#806f85', fontSize: 13, lineHeight: 21 }, strong: { color: '#171018', fontWeight: '700' },
  section: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#eadff5', borderRadius: 25, padding: 19, marginBottom: 18 },
  sectionHead: { flexDirection: 'row', gap: 13, marginBottom: 22, alignItems: 'flex-start' }, sectionIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#f7efff', alignItems: 'center', justifyContent: 'center' }, sectionIconText: { color: '#7c4a94', fontSize: 23 },
  sectionTitle: { color: '#171018', fontSize: 21, fontWeight: '600', marginBottom: 5 },
  optionCard: { borderWidth: 1, borderColor: '#eadff5', borderRadius: 18, padding: 16, marginBottom: 10, backgroundColor: '#fff' }, optionSelected: { borderColor: '#a77bbd', backgroundColor: '#f8f1fc' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, optionTitle: { color: '#171018', fontWeight: '700', fontSize: 14 },
  selectedMark: { color: '#fff', backgroundColor: '#8d55a8', overflow: 'hidden', borderRadius: 20, paddingHorizontal: 7, paddingVertical: 2 }, unselectedMark: { color: '#d9cadd' },
  trialTag: { color: '#7c4a94', backgroundColor: '#f4eafa', overflow: 'hidden', alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20, fontSize: 9, fontWeight: '700', marginTop: 9, marginBottom: 6 },
  smallMuted: { color: '#806f85', fontSize: 11, lineHeight: 18, marginTop: 5 }, miniLabel: { color: '#9876a9', fontSize: 9, letterSpacing: 1.4, marginTop: 16 }, price: { color: '#171018', fontSize: 19, fontWeight: '700', marginTop: 5 }, tag: { color: '#7c4a94', fontSize: 10, backgroundColor: '#f7efff', padding: 8, borderRadius: 20 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, action: { borderRadius: 30, paddingHorizontal: 17, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', marginTop: 10, alignSelf: 'flex-start' }, actionDark: { backgroundColor: '#171018', alignSelf: 'stretch' }, actionLight: { borderWidth: 1, borderColor: '#eadff5', backgroundColor: '#fff' }, actionSelected: { backgroundColor: '#f7efff', borderWidth: 1, borderColor: '#a77bbd' }, actionText: { color: '#6f6077', fontSize: 12, fontWeight: '600' }, actionTextDark: { color: '#fff' }, actionTextSelected: { color: '#74428a' },
  fieldLabel: { color: '#806f85', fontSize: 10, letterSpacing: 1.3, fontWeight: '700', marginTop: 18, marginBottom: 8 }, input: { minHeight: 50, borderWidth: 1, borderColor: '#eadff5', borderRadius: 14, paddingHorizontal: 14, color: '#171018', backgroundColor: '#fff', fontSize: 13 }, helper: { color: '#806f85', fontSize: 10, marginTop: 6 },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 10 }, counter: { color: '#171018', fontSize: 20, fontWeight: '700', minWidth: 30, textAlign: 'center' }, tierCard: { borderWidth: 1, borderColor: '#eadff5', borderRadius: 16, padding: 14, marginTop: 8 },
  notice: { backgroundColor: '#f7efff', borderRadius: 15, padding: 14, marginTop: 13 }, noticeText: { color: '#806f85', fontSize: 12, lineHeight: 19, marginTop: 8 },
  mapHeading: { marginTop: 20, marginBottom: 10 }, mapFrame: { height: 270, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: '#eadff5' }, map: { flex: 1 },
  suggestion: { padding: 13, borderBottomWidth: 1, borderBottomColor: '#f0e8f4', backgroundColor: '#fff' }, suggestionText: { color: '#403445', fontSize: 12, lineHeight: 18 },
  notes: { minHeight: 100, paddingTop: 13 }, paymentCard: { borderWidth: 1, borderColor: '#eadff5', borderRadius: 16, padding: 15, marginBottom: 10 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9 }, summaryLabel: { color: '#806f85', fontSize: 12, flex: 1 }, summaryValue: { color: '#171018', fontSize: 12, fontWeight: '600', flex: 1, textAlign: 'right' }, divider: { height: 1, backgroundColor: '#eadff5', marginVertical: 8 },
  errorText: { color: '#b42318', fontSize: 12, lineHeight: 18, marginTop: 10 }, successText: { color: '#18794e', fontSize: 12, marginTop: 10 }, disabled: { opacity: 0.45 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 25 }, heading: { color: '#171018', fontSize: 26, fontWeight: '600' },
  successWrap: { flex: 1, justifyContent: 'center', padding: 25 }, successIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#f7efff', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 24 }, successCheck: { color: '#7c4a94', fontSize: 38 }, successTitle: { color: '#171018', fontSize: 34, lineHeight: 39, textAlign: 'center', fontWeight: '300', marginBottom: 16 }, mutedCenter: { color: '#806f85', fontSize: 13, lineHeight: 22, textAlign: 'center' }, summaryCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#eadff5', borderRadius: 18, padding: 17, marginVertical: 24 },
});
