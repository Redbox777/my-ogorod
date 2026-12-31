import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getDatabase } from '../../src/garden/database';
import { listGardenPlannerTasks, recordDiagnostic } from '../../src/garden/repository';
import type { Planting } from '../../src/garden/types';
import { useAppTheme } from '../../src/garden/theme';

type HomeData = { name: string; beds: number; plantings: number; notes: number; today: { title: string; crop: string; date: string; completed:boolean }[] };

async function updateHomeWidgets(snapshot: {
  bedCount: number; plantingCount: number; noteCount: number;
  taskCount: number; firstTaskTitle: string; language: 'ru';
}) {
  try {
    // Widgets are optional integrations: load them after the Home screen has rendered.
    const [{ default: summaryWidget }, { default: tasksWidget }] = await Promise.all([
      import('../../src/widgets/GardenSummaryWidget'),
      import('../../src/widgets/GardenTasksWidget')
    ]);
    summaryWidget.updateSnapshot({
      bedCount: snapshot.bedCount,
      plantingCount: snapshot.plantingCount,
      noteCount: snapshot.noteCount,
      language: snapshot.language
    });
    tasksWidget.updateSnapshot({
      taskCount: snapshot.taskCount,
      firstTaskTitle: snapshot.firstTaskTitle,
      language: snapshot.language
    });
  } catch (error) {
    // A widget failure must never block the core garden app.
    void recordDiagnostic('widgets.update', error);
  }
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function greeting() {
  const hour = new Date().getHours();
  return hour < 11 ? 'Доброе утро' : hour < 17 ? 'Добрый день' : 'Добрый вечер';
}

export default function HomeScreen() {
  const { colors, language, t } = useAppTheme();
  const styles = createStyles(colors);
  const [data, setData] = useState<HomeData>({ name: 'Лина', beds: 0, plantings: 0, notes: 0, today: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    (async () => {
      try {
        const db = await getDatabase();
        const [nameRow, beds, plantings, notes, plannerTasks] = await Promise.all([
          db.getFirstAsync<{setting_value:string}>("SELECT setting_value FROM app_settings WHERE setting_key='display_name'"),
          db.getFirstAsync<{count:number}>('SELECT COUNT(*) AS count FROM beds'),
          db.getAllAsync<Planting>(`SELECT p.*, b.name AS bed_name, c.name AS crop_name,
            cc.name AS catalog_name, cc.repeat_sowing_days AS catalog_repeat_sowing_days,
            cc.days_to_harvest_min AS catalog_harvest_min, cc.days_to_harvest_max AS catalog_harvest_max,
            cc.harvest_basis AS catalog_harvest_basis, cc.slug AS catalog_slug, cc.category AS catalog_category
            FROM plantings p JOIN beds b ON b.id=p.bed_id JOIN crops c ON c.id=p.crop_id
            LEFT JOIN crop_catalog cc ON cc.id=p.crop_catalog_id ORDER BY p.planted_on DESC`),
          db.getFirstAsync<{count:number}>('SELECT COUNT(*) AS count FROM garden_notes'),
          listGardenPlannerTasks()
        ]);
        const today = todayIso();
        const todaysTasks = plannerTasks.filter(task => task.task_date === today).slice(0, 6);
        const activeTodayTasks = plannerTasks.filter(task => task.task_date === today && task.status !== 'completed');
        void updateHomeWidgets({
          bedCount: beds?.count ?? 0,
          plantingCount: plantings.length,
          noteCount: notes?.count ?? 0,
          taskCount: activeTodayTasks.length,
          firstTaskTitle: activeTodayTasks[0]?.title ?? '',
          language
        });
        if (active) setData({
          name: nameRow?.setting_value?.trim() || 'Лина',
          beds: beds?.count ?? 0, plantings: plantings.length, notes: notes?.count ?? 0,
          today: todaysTasks.map(task => ({ title: task.title, crop: [task.crop_name,task.bed_name].filter(Boolean).join(' · ') || (task.source === 'manual' ? 'Моя задача' : 'Работа по посадке'), date: task.task_date, completed: task.status === 'completed' }))
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось открыть локальную базу данных.';
        // Do not await diagnostic persistence here: SQLite may be the failing subsystem.
        void recordDiagnostic('home.load', error);
        if (active) {
          setLoadError(message);
          setData(current => ({ ...current, today: [] }));
        }
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [language, reloadKey]));

  const dateLabel = new Date().toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const quick = [
    { title: 'Мои грядки', sub: `${data.beds} грядок · ${data.plantings} посадок`, icon: 'leaf-outline', route: '/(tabs)/beds' },
    { title: 'Календарь', sub: 'Работы и сроки урожая', icon: 'calendar-outline', route: '/(tabs)/calendar' },
    { title: 'Дневник', sub: `${data.notes} записей и наблюдений`, icon: 'book-outline', route: '/(tabs)/diary' },
    { title: 'Справочник', sub: 'Посев, уход и сбор культур', icon: 'library-outline', route: '/reference' }
  ] as const;

  return (
    <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.brand}><Ionicons name="leaf" size={17} color="#DCEBD5"/><Text style={styles.brandText}>МОЙ ОГОРОД</Text></View>
          <Pressable onPress={() => router.push('/settings')} style={styles.settingsButton}><Ionicons name="settings-outline" size={20} color="#FFFFFF"/></Pressable>
        </View>
        <Text style={styles.greeting}>{language === 'ru' ? greeting() : (new Date().getHours() < 11 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening')},</Text>
        <Text style={styles.name}>{data.name}! 🌱</Text>
        <Text style={styles.date}>{dateLabel}</Text>
        <View style={styles.heroStats}>
          <View><Text style={styles.statNumber}>{data.beds}</Text><Text style={styles.statLabel}>{language === 'ru' ? 'грядок' : 'beds'}</Text></View>
          <View style={styles.statDivider}/>
          <View><Text style={styles.statNumber}>{data.plantings}</Text><Text style={styles.statLabel}>{language === 'ru' ? 'посадок' : 'plantings'}</Text></View>
          <View style={styles.statDivider}/>
          <View><Text style={styles.statNumber}>{data.notes}</Text><Text style={styles.statLabel}>{language === 'ru' ? 'записей' : 'notes'}</Text></View>
        </View>
      </View>

      {loadError ? <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.danger}]}>
        <Text style={[styles.emptyTitle,{color:colors.danger}]}>Не удалось загрузить данные огорода</Text>
        <Text style={[styles.muted,{color:colors.textSecondary}]}>{loadError}</Text>
        <Pressable accessibilityRole="button" onPress={() => setReloadKey(value => value + 1)}>
          <Text style={[styles.link,{color:colors.accent}]}>Повторить загрузку</Text>
        </Pressable>
      </View> : null}
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle,{color:colors.text}]}>{language === 'ru' ? 'План на сегодня' : 'Today’s plan'}</Text><Pressable onPress={() => router.push('/planner')}><Text style={[styles.link,{color:colors.accent}]}>{t('planner')}</Text></Pressable></View>
      <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>
        {loading ? <Text style={[styles.muted,{color:colors.textSecondary}]}>{language === 'ru' ? 'Загружаем ваш план…' : 'Loading your plan…'}</Text> : data.today.length ? data.today.map((item, index) => (
          <View key={index} style={[styles.taskRow,{borderBottomColor:colors.border}]}><View style={[styles.taskDot,{backgroundColor:colors.primary}]}/><View style={styles.flex}><Text style={[styles.taskTitle,{color:colors.text}, item.completed && {color:colors.muted,textDecorationLine:'line-through'}]}>{item.title}</Text><Text style={[styles.muted,{color:colors.textSecondary}]}>{item.completed ? (language === 'ru' ? 'Выполнено · ' : 'Completed · ') : ''}{item.crop}</Text></View></View>
        )) : <View style={styles.emptyState}><Ionicons name="sunny-outline" size={25} color="#73916B"/><Text style={styles.emptyTitle}>Пока нет выбранных задач</Text><Text style={styles.muted}>Откройте планировщик, выберите рекомендации календаря или добавьте своё дело.</Text><Pressable onPress={() => router.push('/planner')}><Text style={styles.link}>Открыть планировщик</Text></Pressable></View>}
      </View>

      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle,{color:colors.text}]}>{language === 'ru' ? 'Ваш огород' : 'Your garden'}</Text><Text style={[styles.muted,{color:colors.textSecondary}]}>{language === 'ru' ? 'Быстрый доступ' : 'Quick access'}</Text></View>
      <View style={styles.grid}>
        {quick.map(item => <Pressable key={item.title} onPress={() => router.push(item.route)} style={({pressed}) => [styles.tile,{backgroundColor:colors.surface,borderColor:colors.border}, pressed && styles.pressed]}>
          <View style={[styles.tileIcon,{backgroundColor:colors.surfaceAlt}]}><Ionicons name={item.icon as any} size={23} color={colors.accent}/></View>
          <Text style={[styles.tileTitle,{color:colors.text}]}>{item.title}</Text><Text style={[styles.tileSub,{color:colors.textSecondary}]}>{item.sub}</Text>
          <Ionicons name="arrow-forward" size={16} color={colors.muted} style={styles.tileArrow}/>
        </Pressable>)}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Открыть прогноз погоды для огорода" onPress={() => router.push('/weather')} style={[styles.weatherCard,{backgroundColor:colors.surfaceAlt}]}>
        <View style={[styles.weatherIcon,{backgroundColor:colors.surface}]}><Ionicons name="cloud-outline" size={25} color={colors.accent}/></View>
        <View style={styles.flex}><Text style={[styles.weatherTitle,{color:colors.text}]}>{language === 'ru' ? 'Погода для вашего участка' : 'Weather for your garden'}</Text><Text style={[styles.muted,{color:colors.textSecondary}]}>{language === 'ru' ? 'Открыть прогноз и условия для работ' : 'Open forecast and gardening conditions'}</Text></View>
        <Ionicons name="chevron-forward" size={19} color={colors.muted}/>
      </Pressable>
      <Text style={[styles.footer,{color:colors.muted}]}>{language === 'ru' ? 'Ваши данные хранятся на устройстве. Интернет нужен только для онлайн-функций, например прогноза погоды.' : 'Your data is stored on this device. Internet is only needed for online features such as the weather forecast.'}</Text>
    </ScrollView>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) { return StyleSheet.create({
  page:{flex:1,backgroundColor: colors.background}, content:{padding:17,paddingBottom:30,gap:15},
  hero:{backgroundColor:'#29462E',borderRadius:24,padding:19,gap:5,overflow:'hidden'},
  heroTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:15},
  brand:{flexDirection:'row',alignItems:'center',gap:7},brandText:{color:'#DCEBD5',fontSize:10,fontWeight:'900',letterSpacing:1.5},
  settingsButton:{width:36,height:36,borderRadius:18,backgroundColor:'#3B5D40',alignItems:'center',justifyContent:'center'},
  greeting:{color:'#D0DDCB',fontSize:15},name:{color:'#FFFFFF',fontSize:30,fontWeight:'900',letterSpacing:-.5},date:{color:'#B9CDB4',fontSize:12,marginTop:3,textTransform:'capitalize'},
  heroStats:{flexDirection:'row',alignItems:'center',gap:22,marginTop:19,paddingTop:14,borderTopWidth:1,borderTopColor:'#527052'},
  statNumber:{color:'#FFFFFF',fontSize:21,fontWeight:'800'},statLabel:{color:'#C4D5BE',fontSize:10,marginTop:1},statDivider:{height:31,width:1,backgroundColor:'#527052'},
  sectionHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:3},sectionTitle:{color: colors.text,fontSize:17,fontWeight:'800'},link:{color: colors.primary,fontSize:12,fontWeight:'800'},
  panel:{backgroundColor: colors.surface,borderRadius:18,padding:15,borderWidth:1,borderColor: colors.border,gap:12},
  taskRow:{flexDirection:'row',alignItems:'center',gap:11,borderBottomWidth:1,borderBottomColor: colors.divider,paddingBottom:10},taskDot:{width:9,height:9,borderRadius:5,backgroundColor: colors.primary},taskTitle:{color:'#344A32',fontSize:13,fontWeight:'700'},taskDone:{textDecorationLine:'line-through',color:'#7A8774'},flex:{flex:1},
  emptyState:{alignItems:'center',gap:7,paddingVertical:9},emptyTitle:{color: colors.text,fontSize:14,fontWeight:'800'},muted:{color: colors.muted,fontSize:11,lineHeight:17,textAlign:'left'},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:10},tile:{width:'48%',flexGrow:1,backgroundColor: colors.surface,borderRadius:17,padding:14,borderWidth:1,borderColor: colors.border,minHeight:126,gap:5},
  pressed:{opacity:.78,transform:[{scale:.985}]},tileIcon:{width:39,height:39,borderRadius:13,backgroundColor: colors.surfaceAlt,alignItems:'center',justifyContent:'center',marginBottom:3},
  tileTitle:{color: colors.text,fontSize:14,fontWeight:'800'},tileSub:{color: colors.muted,fontSize:10,lineHeight:15},tileArrow:{position:'absolute',right:13,top:15},
  weatherCard:{backgroundColor: colors.surfaceAlt,borderRadius:17,padding:14,minHeight:72,flexDirection:'row',alignItems:'center',gap:12},weatherIcon:{width:43,height:43,borderRadius:14,backgroundColor: colors.surface,alignItems:'center',justifyContent:'center'},weatherTitle:{color: colors.text,fontWeight:'800',fontSize:13},
  footer:{color: colors.muted,fontSize:10,lineHeight:15,textAlign:'center',paddingHorizontal:10}
}); }
