import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) throw loginError;
      if (!data.user) throw new Error('Please try again.');

      const { data: admin, error: adminError } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (adminError) throw adminError;

      if (admin) {
        await supabase.auth.signOut();
        throw new Error('Admin accounts can only use the Beaura website.');
      }

      const { data: client, error: clientError } = await supabase
        .from('bride_profiles')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (clientError) throw clientError;

      if (client) {
        router.replace('/client');
        return;
      }

      const { data: mua, error: muaError } = await supabase
        .from('mua_profiles')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (muaError) throw muaError;

      if (mua) {
        router.replace('/mua');
        return;
      }

      throw new Error('Your account profile has not been set up yet.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.container}>
          <Text style={styles.logo}>Beaura</Text>
          <Text style={styles.tagline}>BEAUTY, BOOKED BEAUTIFULLY.</Text>

          <View style={styles.card}>
            <Text style={styles.eyebrow}>YOUR BEAURA ACCOUNT</Text>
            <Text style={styles.heading}>Welcome back.</Text>
            <Text style={styles.description}>
              Sign in to discover artists, manage bookings, and enjoy your
              Beaura experience.
            </Text>

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor="#a99eae"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              placeholderTextColor="#a99eae"
              secureTextEntry
              editable={!loading}
              onSubmitEditing={handleLogin}
              returnKeyType="go"
            />

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              style={styles.button}
              onPress={handleLogin}
              disabled={loading || !email.trim() || !password}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Sign in</Text>
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fffafc' },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  container: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  logo: {
    fontSize: 43,
    fontWeight: '300',
    letterSpacing: -3,
    color: '#171018',
    textAlign: 'center',
  },
  tagline: {
    fontSize: 9,
    letterSpacing: 3,
    color: '#8a7d91',
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 35,
  },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eadff5',
    borderRadius: 30,
    padding: 25,
  },
  eyebrow: {
    color: '#8b50a9',
    fontSize: 10,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 18,
  },
  heading: {
    fontSize: 34,
    fontWeight: '300',
    color: '#171018',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    lineHeight: 22,
    color: '#6f6077',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 30,
  },
  label: { fontSize: 13, color: '#554a5c', marginBottom: 9, marginTop: 16 },
  input: {
    height: 53,
    borderWidth: 1,
    borderColor: '#eadff5',
    borderRadius: 15,
    backgroundColor: '#fffafc',
    paddingHorizontal: 15,
    fontSize: 14,
    color: '#171018',
  },
  errorBox: {
    backgroundColor: '#fff1f1',
    borderRadius: 13,
    padding: 13,
    marginTop: 18,
  },
  errorText: { color: '#bd4545', fontSize: 12, textAlign: 'center' },
  button: {
    height: 54,
    borderRadius: 30,
    backgroundColor: '#a855f7',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 25,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});