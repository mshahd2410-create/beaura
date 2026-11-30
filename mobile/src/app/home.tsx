
import { useEffect, useState } from 'react';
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

type Artist = {
  id: string;
  first_name: string;
  last_name: string;
  cities: string[] | null;
  image: string | null;
};

const occasions = [
  { name: 'Wedding', symbol: '♡' },
  { name: 'Engagement', symbol: '✧' },
  { name: 'Soirée', symbol: '✦' },
  { name: 'Photoshoot', symbol: '◌' },
];

export default function HomeScreen() {
  const router = useRouter();

  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadArtists();
  }, []);

  async function loadArtists() {
    try {
      const { data, error } = await supabase
        .from('mua_profiles')
        .select(
          'id, first_name, last_name, cities, mua_portfolio(image_path)'
        )
        .eq('verified', true)
        .eq('status', 'active')
        .limit(8);

      if (error) {
        console.error('Could not load artists:', error.message);
        return;
      }

      const formatted = (data ?? []).map((artist: any) => {
        const portfolio = Array.isArray(artist.mua_portfolio)
          ? artist.mua_portfolio
          : [];

        const firstImage = portfolio[0]?.image_path;

        const image = firstImage
          ? supabase.storage
              .from('mua-portfolio')
              .getPublicUrl(firstImage).data.publicUrl
          : null;

        return {
          id: artist.id,
          first_name: artist.first_name,
          last_name: artist.last_name,
          cities: artist.cities,
          image,
        };
      });

      setArtists(formatted);
    } catch (error) {
      console.error('Artist loading error:', error);
    } finally {
      setLoading(false);
    }
  }

  const filteredArtists = artists.filter((artist) => {
    const name =
      `${artist.first_name} ${artist.last_name}`.toLowerCase();
    const city = (artist.cities ?? []).join(' ').toLowerCase();

    return (
      name.includes(search.toLowerCase()) ||
      city.includes(search.toLowerCase())
    );
  });
function openExplore() {
  router.push('/explore');
}

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => router.replace('/home')}>
          <Text style={styles.logo}>
            Beaura<Text style={styles.logoDot}>.</Text>
          </Text>
        </Pressable>

        <Pressable
          style={styles.profileButton}
          onPress={() => router.push('/profile')}
        >
          <Text style={styles.profileIcon}>♡</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.welcome}>
          <Text style={styles.eyebrow}>YOUR BEAUTY, YOUR WAY</Text>
          <Text style={styles.heading}>
            Let's find your{'\n'}
            <Text style={styles.headingAccent}>perfect artist.</Text>
          </Text>
          <Text style={styles.subtitle}>
            Discover makeup artists and find the right one for your special
            moment.
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search artists or cities"
            placeholderTextColor="#9A8E9F"
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>What are you getting ready for?</Text>
        </View>

        <View style={styles.occasionGrid}>
          {occasions.map((occasion) => (
            <Pressable
              key={occasion.name}
              style={styles.occasionCard}
              onPress={openExplore}
            >
              <Text style={styles.occasionSymbol}>{occasion.symbol}</Text>
              <Text style={styles.occasionName}>{occasion.name}</Text>
              <Text style={styles.occasionArrow}>↗</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Featured artists</Text>
            <Text style={styles.sectionSubtitle}>
              Makeup artists worth discovering
            </Text>
          </View>

          <Pressable onPress={openExplore}>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#A855F7" size="small" />
          </View>
        ) : filteredArtists.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              {search ? 'No artists found' : 'Your next favourite artist'}
            </Text>
            <Text style={styles.emptyText}>
              {search
                ? 'Try another name or city.'
                : 'Our featured artists will appear here soon.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredArtists}
            horizontal
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.artistList}
            renderItem={({ item }) => (
              <Pressable
                style={styles.artistCard}
                onPress={() => router.push('/login')}
              >
                {item.image ? (
                  <Image
                    source={{ uri: item.image }}
                    style={styles.artistImage}
                  />
                ) : (
                  <View style={styles.artistPlaceholder}>
                    <Text style={styles.placeholderInitial}>
                      {item.first_name?.charAt(0)?.toUpperCase() ?? 'B'}
                    </Text>
                  </View>
                )}

                <View style={styles.artistInfo}>
                  <Text style={styles.artistName} numberOfLines={1}>
                    {item.first_name} {item.last_name}
                  </Text>
                  <Text style={styles.artistCity} numberOfLines={1}>
                    {item.cities?.[0] ?? 'Egypt'}
                  </Text>
                </View>
              </Pressable>
            )}
          />
        )}

        <View style={styles.artistBanner}>
          <View style={styles.bannerTextContainer}>
            <Text style={styles.bannerEyebrow}>ARE YOU A MAKEUP ARTIST?</Text>
            <Text style={styles.bannerTitle}>
              Grow your beauty business with Beaura.
            </Text>
            <Pressable
              style={styles.bannerButton}
              onPress={() => router.push('/register')}
            >
              <Text style={styles.bannerButtonText}>Join Beaura</Text>
            </Pressable>
          </View>
          <Text style={styles.bannerDecoration}>✧</Text>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      <View style={styles.bottomBar}>
        <Pressable style={styles.navItem} onPress={() => router.replace('/home')}>
          <Text style={styles.navActiveIcon}>⌂</Text>
          <Text style={styles.navActiveText}>Home</Text>
        </Pressable>

        <Pressable style={styles.navItem} onPress={openExplore}>
          <Text style={styles.navIcon}>⌕</Text>
          <Text style={styles.navText}>Explore</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/bookings')}
        >
          <Text style={styles.navIcon}>▤</Text>
          <Text style={styles.navText}>Bookings</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/profile')}
        >
          <Text style={styles.navIcon}>♡</Text>
          <Text style={styles.navText}>Profile</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF8FF',
  },
  header: {
    height: 60,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF8FF',
  },
  logo: {
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -1,
    color: '#171018',
  },
  logoDot: {
    color: '#A855F7',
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
    fontSize: 25,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 18,
  },
  welcome: {
    marginBottom: 22,
  },
  eyebrow: {
    color: '#8D6BA7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 12,
  },
  heading: {
    color: '#171018',
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  headingAccent: {
    color: '#A855F7',
  },
  subtitle: {
    marginTop: 10,
    color: '#6F6077',
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 310,
  },
  searchBox: {
    height: 54,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFF5',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 30,
  },
  searchIcon: {
    fontSize: 25,
    color: '#8D7B97',
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#171018',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#171018',
  },
  sectionSubtitle: {
    color: '#8B7C91',
    fontSize: 12,
    marginTop: 4,
  },
  occasionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 30,
    gap: 11,
  },
  occasionCard: {
    width: '48%',
    minHeight: 88,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFF5',
    padding: 13,
    justifyContent: 'space-between',
  },
  occasionSymbol: {
    fontSize: 20,
    color: '#A855F7',
  },
  occasionName: {
    color: '#171018',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },
  occasionArrow: {
    position: 'absolute',
    right: 13,
    bottom: 12,
    color: '#9A8AA2',
    fontSize: 15,
  },
  seeAll: {
    color: '#8B50B6',
    fontSize: 13,
    fontWeight: '700',
  },
  loading: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: '#EADFF5',
    marginBottom: 28,
  },
  emptyTitle: {
    color: '#171018',
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    color: '#6F6077',
    fontSize: 13,
    marginTop: 6,
    lineHeight: 19,
  },
  artistList: {
    paddingBottom: 4,
    paddingRight: 8,
  },
  artistCard: {
    width: 170,
    marginRight: 13,
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EADFF5',
  },
  artistImage: {
    width: '100%',
    height: 155,
    backgroundColor: '#F1EAF8',
  },
  artistPlaceholder: {
    height: 155,
    backgroundColor: '#F1EAF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderInitial: {
    color: '#A855F7',
    fontSize: 42,
    fontWeight: '700',
  },
  artistInfo: {
    padding: 12,
  },
  artistName: {
    color: '#171018',
    fontSize: 14,
    fontWeight: '700',
  },
  artistCity: {
    color: '#8B7C91',
    fontSize: 12,
    marginTop: 5,
  },
  artistBanner: {
    marginTop: 30,
    padding: 20,
    minHeight: 165,
    borderRadius: 20,
    backgroundColor: '#F1EAF8',
    flexDirection: 'row',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  bannerTextContainer: {
    flex: 1,
    paddingRight: 8,
  },
  bannerEyebrow: {
    color: '#8D6BA7',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  bannerTitle: {
    color: '#171018',
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
    marginTop: 10,
    maxWidth: 245,
  },
  bannerButton: {
    backgroundColor: '#171018',
    borderRadius: 10,
    paddingHorizontal: 17,
    paddingVertical: 10,
    alignSelf: 'flex-start',
    marginTop: 15,
  },
  bannerButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  bannerDecoration: {
    color: '#C5A3DC',
    fontSize: 60,
    marginTop: 15,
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
