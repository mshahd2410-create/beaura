
import { SafeAreaView, Text } from 'react-native';

export default function ClientScreen() {
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: '#fffafc',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text style={{ color: '#171018', fontSize: 24 }}>
        Beaura Client
      </Text>
      <Text style={{ color: '#6f6077', marginTop: 8 }}>
        Your client home is coming next.
      </Text>
    </SafeAreaView>
  );
}
