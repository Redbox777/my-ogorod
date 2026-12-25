import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../src/garden/theme';

export default function MoreScreen() {
  const { colors, t, language } = useAppTheme();
  const items = [
    { title: t('reference'), description: language === 'ru' ? 'Посев, уход и сроки выращивания' : 'Sowing, care and growing times', icon: 'library-outline', route: '/reference' },
    { title: t('weather'), description: language === 'ru' ? 'Прогноз для вашего участка' : 'Forecast for your garden', icon: 'cloud-outline', route: '/weather' },
    { title: language === 'ru' ? 'Настройки и резервная копия' : 'Settings and backup', description: language === 'ru' ? 'Имя, экспорт и восстановление данных' : 'Name, export and restore data', icon: 'settings-outline', route: '/settings' },
    { title: language === 'ru' ? 'Помощь и подсказки' : 'Help and tips', description: language === 'ru' ? 'Краткие инструкции по основным разделам' : 'Quick guides to the main sections', icon: 'help-circle-outline', route: '/help' },
    { title: t('diagnostics'), description: language === 'ru' ? 'Проверка базы и журнал технических событий' : 'Database checks and technical event log', icon: 'pulse-outline', route: '/diagnostics' }
  ] as const;

  return <ScrollView style={[styles.page, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
    <Text style={[styles.title, { color: colors.text }]}>{t('more')}</Text>
    <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{language === 'ru' ? 'Дополнительные инструменты для вашего огорода.' : 'Additional tools for your garden.'}</Text>
    {items.map(item => <Pressable key={item.route} onPress={() => router.push(item.route)} style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}><Ionicons name={item.icon as any} size={22} color={colors.accent} /></View>
      <View style={styles.flex}><Text style={[styles.cardTitle, { color: colors.text }]}>{item.title}</Text><Text style={[styles.body, { color: colors.textSecondary }]}>{item.description}</Text></View>
      <Ionicons name="chevron-forward" size={19} color={colors.muted} />
    </Pressable>)}
    <Text style={[styles.footer, { color: colors.muted }]}>{language === 'ru' ? 'Мой огород · локальное приложение без обязательной регистрации.' : 'My Garden · a local app with no required account.'}</Text>
  </ScrollView>;
}
const styles = StyleSheet.create({
  page: { flex: 1 }, content: { padding: 18, paddingTop: 28, paddingBottom: 32, gap: 12 },
  title: { fontSize: 28, fontWeight: '900' }, subtitle: { fontSize: 13, lineHeight: 19, marginBottom: 5 },
  card: { borderRadius: 17, padding: 15, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 78 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 }, cardTitle: { fontSize: 14, fontWeight: '800' }, body: { lineHeight: 17, fontSize: 11 },
  pressed: { opacity: 0.75 }, footer: { fontSize: 10, textAlign: 'center', marginTop: 14 }
});
