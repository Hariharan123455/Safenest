import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="login-customer" />
        <Stack.Screen name="login-worker" />
        <Stack.Screen name="login-admin" />
        <Stack.Screen name="booking-detail" />
        <Stack.Screen name="ai-assistant" />
        <Stack.Screen name="wallet" />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
