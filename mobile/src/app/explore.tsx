
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { BottomNav } from './client';
import DateTimeField from '@/components/date-time-field';

type Service = {
  name: string;
  price: number | string;
};

type Artist = {
  id: string;
  first_name: string;
  last_name: string;
  cities: string[] | null;
  mua_portfolio: { image_path: string }[];
  mua_services: Service[];
  image: string | null;
  rating?: number;
  reviewCount?: number;
};

const normalizeText = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');

const categories = [
  'All',
  'Bridal',
  'Engagement',
  'Soiree',
  'Photoshoot',
];

export default function ExploreScreen() {
  const router = useRouter();

  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [sortBy, setSortBy] = useState('recommended');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [availableOn, setAvailableOn] = useState('');
  const [availableMuaIds, setAvailableMuaIds] = useState<string[] | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');

  useEffect(() => {
    loadArtists();
  }, []);

  async function loadArtists() {
    setLoading(true);
    setError('');

    try {
      const { data, error: artistError } = await supabase
        .from('mua_profiles')
        .select(`
          id,
          first_name,
          last_name,
          cities,
          verified,
          status,
          mua_portfolio ( image_path ),
          mua_services ( name, price )
        `)
        .eq('verified', true)
        .eq('status', 'active');

      if (artistError) {
        throw artistError;
      }

      const { data: reviews, error: reviewError } = await supabase
        .from('mua_reviews')
        .select('mua_id, rating');

      const ratingTotals: Record<
        string,
        { total: number; count: number }
      > = {};

      if (!reviewError && reviews) {
        reviews.forEach((review: any) => {
          const rating = Number(review.rating);

          if (!review.mua_id || !Number.isFinite(rating)) return;

          if (!ratingTotals[review.mua_id]) {
            ratingTotals[review.mua_id] = {
              total: 0,
              count: 0,
            };
          }

          ratingTotals[review.mua_id].total += rating;
          ratingTotals[review.mua_id].count += 1;
        });
      }

      const formatted: Artist[] = (data ?? []).map((artist: any) => {
        const portfolio = artist.mua_portfolio ?? [];
        const firstImage = portfolio[0]?.image_path;

        const image = firstImage
          ? supabase.storage
              .from('mua-portfolio')
              .getPublicUrl(firstImage).data.publicUrl
          : null;

        const rating = ratingTotals[artist.id];

        return {
          id: artist.id,
          first_name: artist.first_name,
          last_name: artist.last_name,
          cities: artist.cities ?? [],
          mua_portfolio: portfolio,
          mua_services: artist.mua_services ?? [],
          image,
          rating: rating?.count
            ? rating.total / rating.count
            : undefined,
          reviewCount: rating?.count ?? 0,
        };
      });

      setArtists(formatted);
    } catch (err: any) {
      console.error('Explore loading error:', err);
      setError('We could not load artists right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function checkAvailability() {
      if (!availableOn) { setAvailableMuaIds(null); setAvailabilityError(''); return; }
      setAvailabilityLoading(true);
      setAvailabilityError('');
      const { data, error } = await supabase.rpc('get_available_muas_for_date', { p_date: availableOn });
      if (!active) return;
      if (error) {
        setAvailableMuaIds(null);
        setAvailabilityError('Availability could not be checked. Please try again.');
      } else {
        setAvailableMuaIds((data || []).map((row: any) => row.mua_id));
      }
      setAvailabilityLoading(false);
    }
    void checkAvailability();
    return () => { active = false; };
  }, [availableOn]);

  const cities = useMemo(() => {
    const allCities = artists.flatMap((artist) => artist.cities ?? []);
    return ['All', ...Array.from(new Set(allCities)).sort()];
  }, [artists]);

  const filteredArtists = useMemo(() => {
    const query = normalizeText(search.trim());

    return artists.filter((artist) => {
      const name =
        normalizeText(`${artist.first_name} ${artist.last_name}`);

      const cityText = normalizeText((artist.cities ?? []).join(' '));

      const serviceText = (artist.mua_services ?? [])
        .map((service) => service.name)
        .join(' ');
      const normalizedServices = normalizeText(serviceText);

      const matchesSearch =
        !query ||
        name.includes(query) ||
        cityText.includes(query) ||
        normalizedServices.includes(query);

      const matchesCity =
        selectedCity === 'All' ||
        (artist.cities ?? []).includes(selectedCity);

      const matchesCategory =
        category === 'All' ||
        normalizedServices.includes(normalizeText(category));
      const prices = artist.mua_services.map((service) => Number(service.price)).filter((value) => Number.isFinite(value) && value > 0);
      const startingPrice = prices.length ? Math.min(...prices) : null;
      const matchesMinPrice = minPrice.trim() === '' || (startingPrice !== null && startingPrice >= Number(minPrice));
      const matchesMaxPrice = maxPrice.trim() === '' || (startingPrice !== null && startingPrice <= Number(maxPrice));
      const matchesAvailability = !availableOn || availableMuaIds === null || availableMuaIds.includes(artist.id);

      return matchesSearch && matchesCity && matchesCategory && matchesAvailability && matchesMinPrice && matchesMaxPrice;
    }).sort((a, b) => {
      const price = (artist: Artist) => {
        const values = artist.mua_services.map((service) => Number(service.price)).filter((value) => Number.isFinite(value) && value > 0);
        return values.length ? Math.min(...values) : Number.POSITIVE_INFINITY;
      };
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      if (sortBy === 'price-low') return price(a) - price(b);
      if (sortBy === 'price-high') { const pa = price(a); const pb = price(b); if (!Number.isFinite(pa)) return 1; if (!Number.isFinite(pb)) return -1; return pb - pa; }
      if (sortBy === 'name') return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
      return (b.reviewCount || 0) - (a.reviewCount || 0);
    });
  }, [artists, search, category, selectedCity, sortBy, availableOn, availableMuaIds, minPrice, maxPrice]);

  async function openArtist(id: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { router.push('/login'); return; }
    router.push(`/artist/${id}`);
  }

  function getStartingPrice(artist: Artist) {
    const prices = artist.mua_services
      .map((service) => Number(service.price))
      .filter((price) => Number.isFinite(price) && price > 0);

    return prices.length ? Math.min(...prices) : null;
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>
            Beaura<Text style={styles.logoDot}>.</Text>
          </Text>
          <Text style={styles.headerSubtitle}>Discover your artist</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable style={styles.profileButton} onPress={() => router.push('/notifications')}>
            <Text style={{ fontSize: 18 }}>🔔</Text>
          </Pressable>
          <Pressable style={styles.profileButton} onPress={() => router.push('/profile')}>
            <Text style={styles.profileIcon}>♡</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Artist, city or service..."
          placeholderTextColor="#9A8E9F"
          style={styles.searchInput}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')}>
            <Text style={styles.clearSearch}>×</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.pageTitle}>Explore artists</Text>
        <Text style={styles.pageSubtitle}>
          Find the makeup artist who matches your style.
        </Text>

        <Text style={styles.filterLabel}>OCCASION</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipList}
        >
          {categories.map((item) => {
            const active = category === item;

            return (
              <Pressable
                key={item}
                onPress={() => setCategory(item)}
                style={[
                  styles.categoryChip,
                  active && styles.activeCategoryChip,
                ]}
              >
                <Text
                  style={[
                    styles.categoryText,
                    active && styles.activeCategoryText,
                  ]}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>LOCATION</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipList}
        >
          {cities.map((city) => {
            const active = selectedCity === city;

            return (
              <Pressable
                key={city}
                onPress={() => setSelectedCity(city)}
                style={[
                  styles.cityChip,
                  active && styles.activeCityChip,
                ]}
              >
                <Text
                  style={[
                    styles.cityText,
                    active && styles.activeCityText,
                  ]}
                >
                  {city === 'All' ? 'All cities' : city}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.discoveryTools}>
          <View style={styles.toolHeader}>
            <Text style={styles.filterLabel}>AVAILABILITY</Text>
            {availableOn ? <Pressable onPress={() => setAvailableOn('')}><Text style={styles.clearTool}>Clear date</Text></Pressable> : null}
          </View>
          <DateTimeField mode="date" value={availableOn} onChange={setAvailableOn} placeholder="Show artists available on..." minimumDate={new Date()} />
          {availabilityLoading ? <Text style={styles.toolHint}>Checking live availability…</Text> : null}
          {availabilityError ? <Text style={styles.availabilityError}>{availabilityError}</Text> : null}
          <Text style={[styles.filterLabel, { marginTop: 16 }]}>STARTING PRICE (EGP)</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 7 }}>
            <TextInput value={minPrice} onChangeText={setMinPrice} keyboardType="numeric" placeholder="Minimum" placeholderTextColor="#9A8E9F" style={{ flex: 1, height: 42, borderWidth: 1, borderColor: '#EADFF5', borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 12, color: '#171018', fontSize: 12 }} />
            <TextInput value={maxPrice} onChangeText={setMaxPrice} keyboardType="numeric" placeholder="Maximum" placeholderTextColor="#9A8E9F" style={{ flex: 1, height: 42, borderWidth: 1, borderColor: '#EADFF5', borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 12, color: '#171018', fontSize: 12 }} />
          </View>
          <Text style={[styles.filterLabel, { marginTop: 16 }]}>SORT BY</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
            {[
              ['recommended', 'Recommended'],
              ['rating', 'Top rated'],
              ['price-low', 'Price: low to high'],
              ['price-high', 'Price: high to low'],
              ['name', 'Name'],
            ].map(([value, label]) => (
              <Pressable key={value} onPress={() => setSortBy(value)} style={[styles.categoryChip, sortBy === value && styles.activeCategoryChip]}>
                <Text style={[styles.categoryText, sortBy === value && styles.activeCategoryText]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.resultsHeader}>
          <View>
            <Text style={styles.resultsTitle}>Makeup artists</Text>
            <Text style={styles.resultsSubtitle}>
              {loading
                ? 'Finding artists...'
                : `${filteredArtists.length} artists found`}
            </Text>
          </View>

          <Pressable onPress={loadArtists}>
            <Text style={styles.refreshText}>Refresh</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#A855F7" />
            <Text style={styles.loadingText}>Finding your artists...</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>Something went wrong</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={loadArtists}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : filteredArtists.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySymbol}>♡</Text>
            <Text style={styles.emptyTitle}>No artists found</Text>
            <Text style={styles.emptyText}>
              Try another search or change your filters.
            </Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => {
                setSearch('');
                setCategory('All');
                setSelectedCity('All');
                setAvailableOn('');
                setMinPrice('');
                setMaxPrice('');
                setSortBy('recommended');
              }}
            >
              <Text style={styles.retryText}>Clear filters</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filteredArtists}
            keyExtractor={(item) => item.id}
            numColumns={2}
            scrollEnabled={false}
            columnWrapperStyle={styles.artistRow}
            contentContainerStyle={styles.artistGrid}
            renderItem={({ item }) => {
              const startingPrice = getStartingPrice(item);

              return (
                <Pressable style={styles.artistCard} onPress={() => void openArtist(item.id)}>
                  {item.image ? (
                    <Image
                      source={{ uri: item.image }}
                      style={styles.artistImage}
                    />
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Text style={styles.placeholderLetter}>
                        {item.first_name?.charAt(0)?.toUpperCase() ?? 'B'}
                      </Text>
                    </View>
                  )}

                  <View style={styles.verifiedBadge}>
                    <Text style={styles.verifiedText}>✓ Verified</Text>
                  </View>

                  <View style={styles.artistInfo}>
                    <Text style={styles.artistName} numberOfLines={1}>
                      {item.first_name} {item.last_name}
                    </Text>

                    <Text style={styles.artistLocation} numberOfLines={1}>
                      {item.cities?.[0] ?? 'Egypt'}
                    </Text>

                    {item.rating ? (
                      <Text style={styles.rating}>
                        ★ {item.rating.toFixed(1)}
                        <Text style={styles.reviewCount}>
                          {' '}({item.reviewCount})
                        </Text>
                      </Text>
                    ) : (
                      <Text style={styles.noRating}>New artist</Text>
                    )}

                    <View style={styles.priceRow}>
                      <Text style={styles.priceLabel}>Starting from</Text>
                      <Text style={styles.price}>
                        {startingPrice !== null
                          ? `EGP ${startingPrice}`
                          : 'Contact artist'}
                      </Text>
                    </View>

                    <Text style={styles.serviceText} numberOfLines={1}>
                      {item.mua_services[0]?.name ?? 'Makeup services'}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </ScrollView>

      <BottomNav active="Explore" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF8FF',
  },
  header: {
    minHeight: 66,
    paddingHorizontal: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    color: '#171018',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -1,
  },
  logoDot: {
    color: '#A855F7',
  },
  headerSubtitle: {
    color: '#8B7C91',
    fontSize: 11,
    marginTop: 2,
  },
  profileButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1EAF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileIcon: {
    color: '#171018',
    fontSize: 24,
  },
  searchContainer: {
    height: 51,
    marginHorizontal: 20,
    marginTop: 9,
    marginBottom: 13,
    paddingHorizontal: 15,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFF5',
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchIcon: {
    fontSize: 24,
    color: '#8B7C91',
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#171018',
  },
  clearSearch: {
    color: '#8B7C91',
    fontSize: 23,
    paddingHorizontal: 5,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 25,
  },
  pageTitle: {
    color: '#171018',
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  pageSubtitle: {
    color: '#6F6077',
    fontSize: 13,
    marginTop: 5,
    marginBottom: 24,
  },
  filterLabel: {
    color: '#8B7C91',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  chipList: {
    gap: 8,
    paddingBottom: 20,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFF5',
  },
  activeCategoryChip: {
    backgroundColor: '#171018',
    borderColor: '#171018',
  },
  categoryText: {
    fontSize: 12,
    color: '#6F6077',
    fontWeight: '600',
  },
  activeCategoryText: {
    color: '#FFFFFF',
  },
  cityChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#F1EAF8',
  },
  activeCityChip: {
    backgroundColor: '#E6D5F5',
    borderWidth: 1,
    borderColor: '#C6A5E2',
  },
  cityText: {
    color: '#6F6077',
    fontSize: 11,
    fontWeight: '600',
  },
  activeCityText: {
    color: '#6B3596',
  },
  discoveryTools: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EADFF5', borderRadius: 18, padding: 14, marginTop: 12, marginBottom: 8 },
  toolHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clearTool: { color: '#8B50A9', fontSize: 11, fontWeight: '600' },
  toolHint: { color: '#6F6077', fontSize: 11, marginTop: 8 },
  availabilityError: { color: '#B42318', fontSize: 11, marginTop: 8 },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
    marginBottom: 15,
  },
  resultsTitle: {
    color: '#171018',
    fontSize: 18,
    fontWeight: '800',
  },
  resultsSubtitle: {
    color: '#8B7C91',
    fontSize: 11,
    marginTop: 3,
  },
  refreshText: {
    color: '#8B50B6',
    fontSize: 12,
    fontWeight: '700',
  },
  loadingContainer: {
    minHeight: 190,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#6F6077',
    fontSize: 12,
    marginTop: 12,
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFF5',
    borderRadius: 18,
    padding: 25,
    alignItems: 'center',
    marginTop: 8,
  },
  emptySymbol: {
    color: '#A855F7',
    fontSize: 30,
    marginBottom: 10,
  },
  emptyTitle: {
    color: '#171018',
    fontSize: 16,
    fontWeight: '700',
  },
  emptyText: {
    color: '#6F6077',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
  },
  retryButton: {
    backgroundColor: '#171018',
    borderRadius: 12,
    paddingHorizontal: 19,
    paddingVertical: 11,
    marginTop: 17,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  artistGrid: {
    paddingBottom: 10,
  },
  artistRow: {
    justifyContent: 'space-between',
    marginBottom: 13,
  },
  artistCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EADFF5',
  },
  artistImage: {
    width: '100%',
    height: 145,
    backgroundColor: '#F1EAF8',
  },
  imagePlaceholder: {
    width: '100%',
    height: 145,
    backgroundColor: '#F1EAF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderLetter: {
    color: '#A855F7',
    fontSize: 40,
    fontWeight: '700',
  },
  verifiedBadge: {
    position: 'absolute',
    top: 9,
    left: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  verifiedText: {
    color: '#6B3596',
    fontSize: 9,
    fontWeight: '700',
  },
  artistInfo: {
    padding: 10,
  },
  artistName: {
    color: '#171018',
    fontSize: 13,
    fontWeight: '800',
  },
  artistLocation: {
    color: '#8B7C91',
    fontSize: 10,
    marginTop: 4,
  },
  rating: {
    color: '#A47723',
    fontSize: 11,
    marginTop: 7,
    fontWeight: '700',
  },
  reviewCount: {
    color: '#8B7C91',
    fontWeight: '400',
  },
  noRating: {
    color: '#8B7C91',
    fontSize: 10,
    marginTop: 7,
  },
  priceRow: {
    borderTopWidth: 1,
    borderTopColor: '#F1EAF8',
    marginTop: 9,
    paddingTop: 8,
  },
  priceLabel: {
    color: '#8B7C91',
    fontSize: 9,
  },
  price: {
    color: '#171018',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3,
  },
  serviceText: {
    color: '#8B50B6',
    fontSize: 9,
    marginTop: 7,
  },
  bottomBar: {
    height: 68,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EADFF5',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 4,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 60,
  },
  navIcon: {
    color: '#9A8E9F',
    fontSize: 22,
  },
  navActiveIcon: {
    color: '#A855F7',
    fontSize: 23,
  },
  navText: {
    color: '#9A8E9F',
    fontSize: 10,
    marginTop: 3,
  },
  navActiveText: {
    color: '#A855F7',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 3,
  },
});
