import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function DiaryScreen() {
  return <View style={styles.page}>
    <Stack.Screen options={{ title: 'Дневник', headerShown: true, headerTintColor: '#314A31' }} />
    <Text style={styles.title}>Дневник огорода</Text>
    <Text style={styles.body}>Здесь будут выполненные работы, заметки, история посадок и фотографии.</Text>
  </View>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#F4F7F0', padding: 20, gap: 12 }, title: { fontSize: 24, fontWeight: '800', color: '#263A28' }, body: { color: '#71806D', lineHeight: 22 } });