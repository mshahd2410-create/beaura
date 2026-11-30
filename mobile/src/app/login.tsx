
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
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
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Missing information', 'Please enter your email and password.');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) throw error;

      const userId = data.user.id;

      // Admin accounts can only use the Beaura website.
      const { data: admin } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();

      if (admin) {
        await supabase.auth.signOut();
        Alert.alert(
          'Website access only',
          'Admin accounts can only access the Beaura website.'
        );
        return;
      }

      // One Supabase account may have both profiles. Respect the last
      // explicitly selected role; otherwise ask instead of silently choosing client.
      const [{ data: client }, { data: mua }] = await Promise.all([
        supabase.from('bride_profiles').select('id').eq('id', userId).maybeSingle(),
        supabase.from('mua_profiles').select('id').eq('id', userId).maybeSingle(),
      ]);

      const goToRole = async (role: 'client' | 'mua') => {
        await supabase.auth.updateUser({ data: { beaura_active_role: role } });
        router.replace(role === 'mua' ? '/mua' : '/explore');
      };

      if (client && mua) {
        const savedRole = data.user.user_metadata?.beaura_active_role;
        if (savedRole === 'mua') {
          router.replace('/mua');
          return;
        }
        if (savedRole === 'client') {
          router.replace('/explore');
          return;
        }
        Alert.alert('Choose your Beaura space', 'This email has both a client and a makeup artist profile.', [
          { text: 'Client', onPress: () => { void goToRole('client'); } },
          { text: 'Makeup artist', onPress: () => { void goToRole('mua'); } },
        ]);
        return;
      }
      if (client) { await goToRole('client'); return; }
      if (mua) { await goToRole('mua'); return; }

      await supabase.auth.signOut();

      Alert.alert(
        'Profile not found',
        'We could not find a Beaura client or makeup artist profile for this account.'
      );
    } catch (error: any) {
      Alert.alert(
        'Login failed',
        error.message || 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      Alert.alert(
        'Enter your email',
        'Please enter your email address first.'
      );
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase()
      );

      if (error) throw error;

      Alert.alert(
        'Check your email',
        'If an account exists for this email, you will receive a password reset link.'
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <View style={styles.header}>
            <Text style={styles.logo}>
              BEAURA<Text style={styles.dot}>.</Text>
            </Text>

            <Text style={styles.title}>Welcome back, beautiful.</Text>
            <Text style={styles.subtitle}>
              Sign in to continue your Beaura experience.
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#A99EAE"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />

            <View style={styles.passwordHeading}>
              <Text style={styles.label}>Password</Text>
              <Pressable onPress={handleForgotPassword} disabled={loading}>
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>
            </View>

            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter your password"
                placeholderTextColor="#A99EAE"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                editable={!loading}
              />

              <Pressable onPress={() => setShowPassword(!showPassword)}>
                <Text style={styles.showText}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.loginButton, loading && styles.disabledButton]}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>Sign in</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New to Beaura? </Text>
            <Pressable onPress={() => router.push('/register')}>
              <Text style={styles.registerText}>Create an account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF8FF',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 12,
    paddingBottom: 35,
  },
  backButton: {
    width: 42,
    height: 42,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 34,
    color: '#171018',
    fontWeight: '300',
  },
  header: {
    marginTop: 65,
    marginBottom: 45,
  },
  logo: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: 2,
    color: '#171018',
    marginBottom: 42,
  },
  dot: {
    color: '#A855F7',
  },
  title: {
    fontSize: 29,
    fontWeight: '700',
    color: '#171018',
    letterSpacing: -0.7,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    color: '#6F6077',
    lineHeight: 23,
  },
  form: {
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#171018',
    marginBottom: 2,
  },
  input: {
    height: 56,
    borderWidth: 1,
    borderColor: '#EADFF5',
    borderRadius: 15,
    paddingHorizontal: 16,
    fontSize: 15,
    color: '#171018',
    backgroundColor: '#FFFAFC',
    marginBottom: 17,
  },
  passwordHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotText: {
    fontSize: 13,
    color: '#8B55B5',
    fontWeight: '600',
  },
  passwordContainer: {
    height: 56,
    borderWidth: 1,
    borderColor: '#EADFF5',
    borderRadius: 15,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFAFC',
    marginBottom: 20,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    color: '#171018',
  },
  showText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8B55B5',
    paddingLeft: 10,
  },
  loginButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#171018',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  disabledButton: {
    opacity: 0.65,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 38,
  },
  footerText: {
    color: '#6F6077',
    fontSize: 14,
  },
  registerText: {
    color: '#8B55B5',
    fontSize: 14,
    fontWeight: '700',
  },
});
