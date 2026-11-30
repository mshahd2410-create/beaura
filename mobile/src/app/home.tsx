import { Redirect } from 'expo-router';

export default function HomeScreen() {
  // Explore is Beaura's primary client landing experience.
  return <Redirect href="/explore" />;
}
