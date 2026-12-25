import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../src/garden/theme';

const items = [
  { title: 'Справочник растений', description: 'Посев, уход и сроки выращивания', icon: 'library-outline', route: '/reference' },
  { title: 'Погода', description: 'Прогноз для вашего участка', icon: 'cloud-outline', route: '/weather' },
  { title: 'Настройки и резервная копия', description: 'Имя, экспорт и восстановление данных', icon: 'settings-outline', route: '/settings' },
  { title: 'Диагностика', description: 'Проверка базы и журнал технических событий', icon: 'pulse-outline', route: '/diagnostics' }
] as const;

export default function MoreScreen() {
  const { colors, t, language } = useAppTheme();\n  const items = [\n    { title: t('reference'), description: language === 'ru' ? 'Посев, уход и сроки выращивания' : 'Sowing, care and growing times', icon: 'library-outline', route: '/reference' },\n    { title: t('weather'), description: language === 'ru' ? 'Прогноз для вашего участка' : 'Forecast for your garden', icon: 'cloud-outline', route: '/weather' },\n    { title: language === 'ru' ? 'Настройки и резервная копия' : 'Settings and backup', description: language === 'ru' ? 'Имя, экспорт и восстановление данных' : 'Name, export and restore data', icon: 'settings-outline', route: '/settings' },\n    { title: t('diagnostics'), description: language === 'ru' ? 'Проверка базы и журнал технических событий' : 'Database checks and technical event log', icon: 'pulse-outline', route: '/diagnostics' }\n  ] as const;
  return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content}>
    <Text style={[styles.title,{color:colors.text}]}>{t('more')}</Text>
    <Text style={[styles.subtitle,{color:colors.textSecondary}]}>{language==='ru'?'Дополнительные инструменты для вашего огорода.':'Additional tools for your garden.'}</Text>
    {items.map(item => <Pressable key={item.route} onPress={() => router.push(item.route)} style={({pressed}) => [styles.card,{backgroundColor:colors.surface,borderColor:colors.border}, pressed && styles.pressed]}>
      <View style={[styles.icon,{backgroundColor:colors.surfaceAlt}]}><Ionicons name={item.icon as any} size={22} color={colors.accent}/></View>
      <View style={styles.flex}><Text style={[styles.cardTitle,{color:colors.text}]}>{item.title}</Text><Text style={[styles.body,{color:colors.textSecondary}]}>{item.description}</Text></View>
      <Ionicons name="chevron-forward" size={19} color={colors.muted}/>
    </Pressable>)}
    <Text style={[styles.footer,{color:colors.muted}]}>{language==='ru'?'Мой огород · локальное приложение без обязательной регистрации.':'My Garden · a local app with no required account.'}</Text>
  </ScrollView>;
}
const styles = StyleSheet.create({
  page:{flex:1,backgroundColor:'#F4F7F0'},content:{padding:18,paddingTop:28,paddingBottom:32,gap:12},
  title:{fontSize:28,fontWeight:'900',color:'#263A28'},subtitle:{color:'#71806D',fontSize:13,lineHeight:19,marginBottom:5},
  card:{backgroundColor:'#FFF',borderRadius:17,padding:15,borderColor:'#E4EBE0',borderWidth:1,flexDirection:'row',alignItems:'center',gap:12,minHeight:78},
  icon:{width:42,height:42,borderRadius:14,backgroundColor:'#EAF1E5',alignItems:'center',justifyContent:'center'},flex:{flex:1,gap:4},
  cardTitle:{fontSize:14,fontWeight:'800',color:'#314A31'},body:{color:'#879282',lineHeight:17,fontSize:11},pressed:{opacity:.75},
  footer:{color:'#9AA394',fontSize:10,textAlign:'center',marginTop:14}
});
