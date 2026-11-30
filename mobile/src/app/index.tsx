import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

export default function IndexScreen() {
  const router = useRouter();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    async function openCorrectHome() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (!session?.user) {
        router.replace('/home');
        return;
      }
      const userId = session.user.id;
      const [{ data: client }, { data: mua }] = await Promise.all([
        supabase.from('bride_profiles').select('id').eq('id', userId).maybeSingle(),
        supabase.from('mua_profiles').select('id').eq('id', userId).maybeSingle(),
      ]);
      if (!active) return;
      if (client) router.replace('/client');
      else if (mua) router.replace('/mua');
      else {
        await supabase.auth.signOut();
        router.replace('/home');
      }
    }

    const animation = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.delay(1200),
      Animated.timing(opacity, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => { if (finished && active) void openCorrectHome(); });
    return () => { active = false; animation.stop(); };
  }, [opacity, router]);

  return <View style={styles.container}><Animated.Text style={[styles.logo, { opacity }]}>BEAURA<Text style={styles.dot}>.</Text></Animated.Text></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  logo: { fontSize: 43, fontWeight: '800', letterSpacing: 3, color: '#171018' },
  dot: { color: '#A855F7' },
});
