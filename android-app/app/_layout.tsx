import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { configureGardenNotifications } from '../src/garden/notificationService';

export default function RootLayout() {
  const [touchCount, setTouchCount] = useState(0);

  useEffect(() => {
    configureGardenNotifications();
  }, []);

  return (
    <View
      style={{ flex: 1 }}
      onTouchStart={() => setTouchCount(count => count + 1)}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'none'
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 8,
          left: 8,
          zIndex: 9999,
          backgroundColor: '#263A28',
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: 8
        }}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
          Диагностика касаний: {touchCount}
        </Text>
      </View>
    </View>
  );
}
