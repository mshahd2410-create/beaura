
import { useRouter } from 'expo-router';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

export default function RegisterScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>

          <View style={styles.header}>
            <Text style={styles.logo}>
              Beaura<Text style={styles.dot}>.</Text>
            </Text>
            <Text style={styles.tagline}>
              BEAUTY, BOOKED BEAUTIFULLY.
            </Text>
          </View>

          <View style={styles.intro}>
            <Text style={styles.eyebrow}>JOIN BEAURA</Text>
            <Text style={styles.heading}>How would you like to join us?</Text>
            <Text style={styles.description}>
              Whether you're looking for your perfect makeup artist or
              sharing your talent, there's a place for you here.
            </Text>
          </View>

          <View style={styles.options}>
            <Pressable
              style={styles.optionCard}
              onPress={() => router.push('/client-register')}
            >
              <View style={styles.optionTop}>
                <Text style={styles.optionNumber}>01</Text>
                <Text style={styles.optionSymbol}>✦</Text>
              </View>

              <Text style={styles.optionTitle}>I'm a Client</Text>
              <Text style={styles.optionDescription}>
                Discover talented makeup artists, explore their work,
                and book your perfect look.
              </Text>

              <Text style={styles.optionAction}>
                Create a client account →
              </Text>
            </Pressable>

            <Pressable
              style={[styles.optionCard, styles.artistCard]}
              onPress={() => router.push('/mua-register')}
            >
              <View style={styles.optionTop}>
                <Text style={styles.optionNumber}>02</Text>
                <Text style={styles.optionSymbol}>✧</Text>
              </View>

              <Text style={styles.optionTitle}>I'm a Makeup Artist</Text>
              <Text style={styles.optionDescription}>
                Showcase your portfolio, connect with clients,
                and grow your beauty business.
              </Text>

              <Text style={styles.optionAction}>
                Create an artist account →
              </Text>
            </Pressable>
          </View>

          <View style={styles.login}>
            <Text style={styles.loginText}>
              Already have an account?{' '}
              <Text
                style={styles.loginLink}
                onPress={() => router.push('/login')}
              >
                Sign in
              </Text>
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fffafc',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  backText: {
    color: '#6f6077',
    fontSize: 13,
  },
  header: {
    alignItems: 'center',
    marginTop: 15,
    marginBottom: 42,
  },
  logo: {
    fontSize: 42,
    fontWeight: '300',
    letterSpacing: -3,
    color: '#171018',
  },
  dot: {
    color: '#a855f7',
  },
  tagline: {
    fontSize: 8,
    letterSpacing: 2,
    color: '#a99eae',
    marginTop: 5,
  },
  intro: {
    marginBottom: 30,
  },
  eyebrow: {
    fontSize: 9,
    letterSpacing: 2,
    color: '#8b50a9',
    marginBottom: 13,
  },
  heading: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '300',
    letterSpacing: -1.3,
    color: '#171018',
  },
  description: {
    fontSize: 13,
    lineHeight: 22,
    color: '#6f6077',
    marginTop: 12,
  },
  options: {
    gap: 16,
  },
  optionCard: {
    backgroundColor: '#f1e5ff',
    borderRadius: 24,
    padding: 22,
    minHeight: 205,
    justifyContent: 'space-between',
  },
  artistCard: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eadff5',
  },
  optionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionNumber: {
    fontSize: 10,
    letterSpacing: 2,
    color: '#8b50a9',
  },
  optionSymbol: {
    fontSize: 22,
    color: '#a855f7',
  },
  optionTitle: {
    fontSize: 23,
    fontWeight: '400',
    color: '#171018',
    marginTop: 18,
  },
  optionDescription: {
    fontSize: 12,
    lineHeight: 20,
    color: '#6f6077',
    marginTop: 8,
  },
  optionAction: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8b50a9',
    marginTop: 18,
  },
  login: {
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 15,
  },
  loginText: {
    fontSize: 12,
    color: '#6f6077',
  },
  loginLink: {
    color: '#a855f7',
    fontWeight: '600',
  },
});
