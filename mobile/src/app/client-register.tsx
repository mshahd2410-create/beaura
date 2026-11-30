
import { useState } from 'react';
import { useRouter } from 'expo-router';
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
import { supabase } from '@/lib/supabase';

const MAKEUP_TYPES = [
  'Bridal makeup',
  'Soirée makeup',
  'Photoshoot makeup',
  'Engagement makeup',
];

const MOODS = [
  'Soft glam',
  'Clean girl makeup',
  'Bronze glow',
  'Full glam',
  'Natural glam',
  'Classic evening',
];

export default function ClientRegisterScreen() {
  const router = useRouter();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [makeupType, setMakeupType] = useState('');
  const [preferences, setPreferences] = useState<string[]>([]);
  const [otherPreferences, setOtherPreferences] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const togglePreference = (mood: string) => {
    setPreferences((current) =>
      current.includes(mood)
        ? current.filter((item) => item !== mood)
        : [...current, mood]
    );
  };

  const handleRegister = async () => {
    if (loading) return;

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !phone.trim() ||
      !email.trim() ||
      !password
    ) {
      setError('Please complete all required fields.');
      return;
    }

    if (password.length < 8) {
      setError('Your password must be at least 8 characters.');
      return;
    }

    if (!agreed) {
      setError('Please agree to the Terms & Conditions and Privacy Policy.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const selectedPreferences = [
        ...preferences,
        otherPreferences.trim(),
      ]
        .filter(Boolean)
        .join(', ');

      const { data: signUpData, error: signUpError } =
        await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              terms_accepted: true,
              terms_accepted_at: new Date().toISOString(),
              terms_version: '2026-11-18',
            },
          },
        });

      if (signUpError) throw signUpError;

      let user = signUpData.user;

      if (!user) {
        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password,
          });

        if (signInError) throw signInError;
        user = signInData.user;
      }

      if (!user) {
        throw new Error('Authentication failed. Please try again.');
      }

      const { error: profileError } = await supabase
        .from('bride_profiles')
        .insert({
          id: user.id,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          event_date: eventDate.trim() || null,
          event_location: eventLocation.trim() || null,
          makeup_type: makeupType || null,
          preferences: selectedPreferences || null,
          status: 'active',
        });

      if (profileError) throw profileError;

      router.replace('/client');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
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
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <Pressable onPress={() => router.back()}>
            <Text style={styles.back}>← Back</Text>
          </Pressable>

          <View style={styles.header}>
            <Text style={styles.logo}>
              Beaura<Text style={styles.dot}>.</Text>
            </Text>
            <Text style={styles.eyebrow}>CLIENT SIGNUP</Text>
            <Text style={styles.heading}>
              Let's get your glam plan started.
            </Text>
            <Text style={styles.description}>
              Create your account and discover makeup artists for every
              special moment.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ABOUT YOU</Text>

            <View style={styles.twoColumns}>
              <View style={styles.half}>
                <Text style={styles.label}>First name *</Text>
                <TextInput
                  style={styles.input}
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="First name"
                  placeholderTextColor="#a99eae"
                  autoCapitalize="words"
                />
              </View>

              <View style={styles.half}>
                <Text style={styles.label}>Last name *</Text>
                <TextInput
                  style={styles.input}
                  value={lastName}
                  onChangeText={setLastName}
                  placeholder="Last name"
                  placeholderTextColor="#a99eae"
                  autoCapitalize="words"
                />
              </View>
            </View>

            <Text style={styles.label}>Phone number *</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="Your phone number"
              placeholderTextColor="#a99eae"
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Email address *</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor="#a99eae"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>Password *</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              placeholderTextColor="#a99eae"
              secureTextEntry
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>YOUR GLAM DETAILS</Text>

            <Text style={styles.label}>Event date</Text>
            <TextInput
              style={styles.input}
              value={eventDate}
              onChangeText={setEventDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#a99eae"
            />

            <Text style={styles.label}>Event location</Text>
            <TextInput
              style={styles.input}
              value={eventLocation}
              onChangeText={setEventLocation}
              placeholder="Where is your event?"
              placeholderTextColor="#a99eae"
            />

            <Text style={styles.label}>Makeup type</Text>
            <View style={styles.chips}>
              {MAKEUP_TYPES.map((type) => (
                <Pressable
                  key={type}
                  onPress={() =>
                    setMakeupType(makeupType === type ? '' : type)
                  }
                  style={[
                    styles.chip,
                    makeupType === type && styles.selectedChip,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      makeupType === type && styles.selectedChipText,
                    ]}
                  >
                    {type}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>PICK YOUR VIBE</Text>
            <Text style={styles.helper}>
              Choose the makeup styles you love.
            </Text>

            <View style={styles.chips}>
              {MOODS.map((mood) => (
                <Pressable
                  key={mood}
                  onPress={() => togglePreference(mood)}
                  style={[
                    styles.chip,
                    preferences.includes(mood) && styles.selectedChip,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      preferences.includes(mood) &&
                        styles.selectedChipText,
                    ]}
                  >
                    {mood}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Anything else you love?</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={otherPreferences}
              onChangeText={setOtherPreferences}
              placeholder="Tell us about your preferred look..."
              placeholderTextColor="#a99eae"
              multiline
              textAlignVertical="top"
            />
          </View>

          <Pressable
            style={styles.agreement}
            onPress={() => setAgreed(!agreed)}
          >
            <View style={[styles.checkbox, agreed && styles.checkedBox]}>
              {agreed && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.agreementText}>
              I have read and agree to the Terms & Conditions and Privacy
              Policy.
            </Text>
          </Pressable>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.button,
              (loading || !agreed) && styles.disabledButton,
            ]}
            onPress={handleRegister}
            disabled={loading || !agreed}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Create account</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.signIn}
            onPress={() => router.push('/login')}
          >
            <Text style={styles.signInText}>
              Already have an account?{' '}
              <Text style={styles.signInLink}>Sign in</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fffafc',
  },
  scroll: {
    padding: 22,
    paddingBottom: 45,
  },
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  back: {
    color: '#6f6077',
    fontSize: 13,
    paddingVertical: 8,
  },
  header: {
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 30,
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
  eyebrow: {
    fontSize: 9,
    letterSpacing: 2,
    color: '#8b50a9',
    marginTop: 25,
    marginBottom: 13,
  },
  heading: {
    fontSize: 33,
    lineHeight: 40,
    fontWeight: '300',
    letterSpacing: -1.3,
    color: '#171018',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    lineHeight: 21,
    color: '#6f6077',
    textAlign: 'center',
    marginTop: 12,
  },
  section: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eadff5',
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 10,
    letterSpacing: 2,
    color: '#8b50a9',
    marginBottom: 18,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    color: '#554a5c',
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#eadff5',
    borderRadius: 14,
    paddingHorizontal: 13,
    color: '#171018',
    backgroundColor: '#fff',
    fontSize: 13,
  },
  textArea: {
    height: 95,
    paddingTop: 13,
  },
  helper: {
    fontSize: 12,
    color: '#6f6077',
    marginTop: -8,
    marginBottom: 14,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#eadff5',
    borderRadius: 22,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  selectedChip: {
    backgroundColor: '#f1e5ff',
    borderColor: '#a855f7',
  },
  chipText: {
    fontSize: 11,
    color: '#6f6077',
  },
  selectedChipText: {
    color: '#6f3296',
    fontWeight: '600',
  },
  agreement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 16,
    backgroundColor: '#f7efff',
    marginTop: 4,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1,
    borderColor: '#b9a6c8',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkedBox: {
    backgroundColor: '#a855f7',
    borderColor: '#a855f7',
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  agreementText: {
    flex: 1,
    color: '#6f6077',
    fontSize: 11,
    lineHeight: 17,
  },
  errorBox: {
    backgroundColor: '#fff0f0',
    borderRadius: 12,
    padding: 13,
    marginTop: 16,
  },
  errorText: {
    color: '#c0394b',
    fontSize: 12,
    lineHeight: 18,
  },
  button: {
    height: 54,
    borderRadius: 28,
    backgroundColor: '#a855f7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  signIn: {
    alignItems: 'center',
    paddingVertical: 22,
  },
  signInText: {
    fontSize: 12,
    color: '#6f6077',
  },
  signInLink: {
    color: '#a855f7',
    fontWeight: '600',
  },
});
