import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAppTheme } from '../src/garden/theme';

type HelpSection = { title: string; intro: string; steps: string[] };

export default function HelpScreen() {
  const { colors, language, t } = useAppTheme();
  const sections: HelpSection[] = language === 'ru' ? [
    {
      title: 'Начало работы',
      intro: 'Заполните огород постепенно. Основные записи сохраняются на телефоне, поэтому для работы с ними не нужен постоянный интернет.',
      steps: [
        'Откройте «Огород» и добавьте грядку. Название и описание помогут различать участки.',
        'Добавьте посадку внутри выбранной грядки: выберите культуру из справочника, укажите дату и способ посадки.',
        'Возвращайтесь к карточкам грядок, чтобы просматривать и при необходимости изменять записи.'
      ]
    },
    {
      title: 'Справочник растений',
      intro: 'Справочник помогает уточнить основные условия выращивания культур.',
      steps: [
        'Найдите культуру поиском или выберите категорию.',
        'Откройте карточку, чтобы посмотреть доступные сведения о посеве, уходе и сборе.',
        'Рекомендации справочные: учитывайте сорт, погоду и условия именно вашего участка.'
      ]
    },
    {
      title: 'Календарь и планировщик',
      intro: 'Календарь показывает рассчитанные события и сроки, связанные с посадками.',
      steps: [
        'Проверяйте календарь, чтобы видеть предстоящие работы и ориентировочные сроки.',
        'В планировщике можно просматривать задачи и добавлять собственные дела.',
        'Отмечайте выполненные задачи, чтобы поддерживать актуальный план.'
      ]
    },
    {
      title: 'Дневник',
      intro: 'Записывайте наблюдения, результаты и важные изменения на участке.',
      steps: [
        'Создайте заметку после работы или наблюдения за растениями.',
        'Добавляйте конкретные детали: дату, культуру, условия и результат.',
        'Используйте записи прошлых сезонов как личную историю огорода.'
      ]
    },
    {
      title: 'Погода',
      intro: 'Прогноз загружается для выбранного населённого пункта и помогает ориентироваться в погодных условиях.',
      steps: [
        'Найдите ближайший город или посёлок и выберите его.',
        'Место прогноза сохраняется на телефоне; последний успешно загруженный прогноз доступен из кэша.',
        'Для поиска и обновления прогноза требуется интернет. Условия непосредственно на участке могут отличаться.'
      ]
    },
    {
      title: 'Резервная копия',
      intro: 'Резервная копия помогает перенести записи на другой телефон или восстановить их после переустановки.',
      steps: [
        'Откройте «Ещё» → «Настройки и резервная копия» и выберите создание копии.',
        'Сохраните файл JSON в надёжном месте вне телефона.',
        'Для восстановления выберите ранее созданный файл. Текущие данные будут заменены содержимым копии, поэтому перед восстановлением сохраните свежую копию.'
      ]
    }
  ] : [
    {
      title: 'Getting started',
      intro: 'Build your garden record gradually. Core entries are stored on your phone, so they do not require a constant internet connection.',
      steps: [
        'Open Garden and add a bed. A name and description help you identify each area.',
        'Add a planting inside the selected bed: choose a crop from the reference, then enter the date and planting method.',
        'Return to your bed cards to review or edit your entries.'
      ]
    },
    {
      title: 'Plant reference',
      intro: 'The reference provides useful growing information for common crops.',
      steps: [
        'Find a crop using search or choose a category.',
        'Open a card to view the available sowing, care and harvest information.',
        'Treat guidance as general reference and account for the variety, weather and conditions in your garden.'
      ]
    },
    {
      title: 'Calendar and planner',
      intro: 'The calendar displays calculated events and approximate dates related to your plantings.',
      steps: [
        'Check the calendar for upcoming work and estimated dates.',
        'Use the planner to review tasks and add your own activities.',
        'Mark completed tasks to keep your plan up to date.'
      ]
    },
    {
      title: 'Diary',
      intro: 'Record observations, results and important changes in your garden.',
      steps: [
        'Create a note after gardening work or observing your plants.',
        'Include useful details such as date, crop, conditions and outcome.',
        'Use notes from previous seasons as your garden history.'
      ]
    },
    {
      title: 'Weather',
      intro: 'The forecast is loaded for a selected town or city and helps you understand local weather conditions.',
      steps: [
        'Search for and select the nearest town or city.',
        'Your forecast location is saved on the phone; the last successfully loaded forecast is kept in the cache.',
        'Internet is required to search and refresh. Conditions at your exact plot may differ.'
      ]
    },
    {
      title: 'Backup',
      intro: 'A backup helps move your records to another phone or restore them after reinstalling the app.',
      steps: [
        'Open More → Settings and backup, then choose to create a backup.',
        'Save the JSON file somewhere safe outside the phone.',
        'To restore, select a backup file. Existing data will be replaced, so create a fresh backup first.'
      ]
    }
  ];

  return (
    <ScrollView style={[styles.page, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: language === 'ru' ? 'Помощь и подсказки' : 'Help and tips', headerShown: true, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.surface }, headerTitleStyle: { color: colors.text } }} />
      <Text style={[styles.title, { color: colors.text }]}>{language === 'ru' ? 'Как пользоваться приложением' : 'Using the app'}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{language === 'ru' ? 'Короткие инструкции по основным разделам. Их можно открыть в любой момент.' : 'Short guides to the main sections. You can return to them at any time.'}</Text>
      {sections.map((section, index) => (
        <View key={section.title} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.headingRow}>
            <View style={[styles.number, { backgroundColor: colors.surfaceAlt }]}><Text style={[styles.numberText, { color: colors.accent }]}>{index + 1}</Text></View>
            <Text style={[styles.heading, { color: colors.text }]}>{section.title}</Text>
          </View>
          <Text style={[styles.intro, { color: colors.textSecondary }]}>{section.intro}</Text>
          {section.steps.map((step, stepIndex) => (
            <View key={stepIndex} style={styles.stepRow}>
              <Text style={[styles.bullet, { color: colors.accent }]}>{stepIndex + 1}.</Text>
              <Text style={[styles.step, { color: colors.text }]}>{step}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={[styles.footer, { color: colors.muted }]}>{language === 'ru' ? 'Если что-то выглядит иначе на вашем телефоне, ориентируйтесь на названия разделов и кнопок в текущей версии приложения.' : 'If something looks different on your phone, follow the section and button names shown in your current app version.'}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 17, paddingTop: 22, paddingBottom: 36, gap: 12 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '900' },
  subtitle: { fontSize: 13, lineHeight: 19, marginBottom: 4 },
  card: { borderWidth: 1, borderRadius: 17, padding: 15, gap: 11 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  number: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 13, fontWeight: '900' },
  heading: { flex: 1, fontSize: 16, fontWeight: '800' },
  intro: { fontSize: 12, lineHeight: 18 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bullet: { width: 18, fontSize: 12, lineHeight: 19, fontWeight: '900' },
  step: { flex: 1, fontSize: 12, lineHeight: 19 },
  footer: { fontSize: 10, lineHeight: 16, textAlign: 'center', paddingHorizontal: 8, paddingTop: 4 }
});
