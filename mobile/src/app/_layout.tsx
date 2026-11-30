
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" backgroundColor="#FAF8FF" />

      <Stack
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: '#FAF8FF',
          },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="home" />
        <Stack.Screen name="explore" />
        <Stack.Screen name="artist/[id]" />
        <Stack.Screen name="booking/[muaId]" />
        <Stack.Screen name="booking-payment/[bookingId]" />
        <Stack.Screen name="bookings" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="favorites" />
        <Stack.Screen name="messages" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="messages/[conversationId]" />
        <Stack.Screen name="mua-messages" />
        <Stack.Screen name="wallet" />
        <Stack.Screen name="moments" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="client-register" />
        <Stack.Screen name="mua-register" />
        <Stack.Screen name="client" />
        <Stack.Screen name="mua" />
        <Stack.Screen name="mua-bookings" />
        <Stack.Screen name="mua-calendar" />
        <Stack.Screen name="mua-services" />
        <Stack.Screen name="mua-portfolio" />
        <Stack.Screen name="mua-profile" />
        <Stack.Screen name="mua-wallet" />
        <Stack.Screen name="mua-reviews" />
        <Stack.Screen name="mua-performance" />
        <Stack.Screen name="mua-tier" />
        <Stack.Screen name="help" />
        <Stack.Screen name="terms" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="contact" />
        <Stack.Screen name="inspiration" />
      </Stack>
    </>
  );
}
