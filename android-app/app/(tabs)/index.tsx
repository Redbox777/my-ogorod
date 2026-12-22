import { ScrollView, StyleSheet, Text, View } from 'react-native';

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={styles.panel}><Text style={styles.panelTitle}>{title}</Text>{children}</View>;
}

export default function HomeScreen() {
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>МОЙ ОГОРОД</Text>
      <Text style={styles.title}>Добро пожаловать, Алина!</Text>
      <Text style={styles.subtitle}>Ваш сад — в порядке, шаг за шагом.</Text>
      <Panel title="На сегодня">
        <Text style={styles.empty}>Пока нет запланированных дел.</Text>
        <Text style={styles.hint}>Добавьте посадки — и здесь появятся подсказки по уходу.</Text>
      </Panel>
      <Panel title="Ближайший урожай">
        <Text style={styles.empty}>Пока нечего собирать.</Text>
        <Text style={styles.hint}>После добавления растений приложение рассчитает примерные сроки.</Text>
      </Panel>
      <Panel title="Погода">
        <Text style={styles.empty}>Прогноз появится после подключения погоды.</Text>
        <Text style={styles.hint}>Последние данные будут доступны и без интернета.</Text>
      </Panel>
      <Text style={styles.footer}>Все даты и сроки — ориентировочные. Их можно будет изменить.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0' },
  content: { padding: 20, paddingTop: 28, gap: 14 },
  eyebrow: { color: '#62815A', fontSize: 11, fontWeight: '800', letterSpacing: 1.8 },
  title: { color: '#263A28', fontSize: 27, lineHeight: 33, fontWeight: '800' },
  subtitle: { color: '#71806D', fontSize: 14, marginBottom: 6 },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 17, gap: 8, borderWidth: 1, borderColor: '#E7EDE3' },
  panelTitle: { color: '#314A31', fontSize: 16, fontWeight: '700' },
  empty: { color: '#465646', fontSize: 14 },
  hint: { color: '#8A9585', fontSize: 12, lineHeight: 18 },
  footer: { color: '#9AA394', fontSize: 11, lineHeight: 16, marginTop: 2 }
});