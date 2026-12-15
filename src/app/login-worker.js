import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';

export default function WorkerLoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/login');
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#0A0F1D', justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color="#10B981" />
    </View>
  );
}
