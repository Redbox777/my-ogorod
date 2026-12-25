import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addRecommendationToPlanner, addManualPlannerTask, listCompletedGardenTasks, listGardenPlannerTasks, removeGardenPlannerTask, updateGardenPlannerTaskStatus, recordDiagnostic, type GardenPlannerTask } from '../src/garden/repository';
import { buildPlantingEvents, formatGardenDate, sortGardenEvents, type GardenEvent } from '../src/garden/calendarEngine';
import { refreshGardenRemindersFromDatabase } from '../src/garden/notificationService';
import { listPlantings } from '../src/garden/repository';
import type { Planting } from '../src/garden/types';
import { useAppTheme } from '../src/garden/theme';

const PLANNER_RECOMMENDATION_DAYS = 180;

function localIso(date = new Date()) {
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function plusDays(iso:string, days:number) {
  const [y,m,d]=iso.split('-').map(Number);
  const date=new Date(y,m-1,d+days);
  return localIso(date);
}
function cropFor(planting:Planting) {
  return planting.crop_catalog_id && planting.catalog_slug ? {
    slug:planting.catalog_slug, category:planting.catalog_category??'',
    days_to_harvest_min:planting.catalog_harvest_min, days_to_harvest_max:planting.catalog_harvest_max,
    harvest_basis:planting.catalog_harvest_basis??'', repeat_sowing_days:planting.catalog_repeat_sowing_days
  } : null;
}

export default function PlannerScreen() {
  const { colors, language, t } = useAppTheme();
  const styles = createStyles(colors);
  const today=localIso();
  const [tasks,setTasks]=useState<GardenPlannerTask[]>([]);
  const [recommendations,setRecommendations]=useState<GardenEvent[]>([]);
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState('');

  const reload=useCallback(async()=>{
    const [saved,plantings,completed]=await Promise.all([listGardenPlannerTasks(),listPlantings(),listCompletedGardenTasks()]);
    const completedSet=new Set(completed);
    const events=sortGardenEvents(plantings.flatMap(p=>buildPlantingEvents(p,cropFor(p))))
      .filter(event=>event.date>=today && event.date<=plusDays(today,PLANNER_RECOMMENDATION_DAYS) && !completedSet.has(event.id));
    setTasks(saved);
    setRecommendations(events);
  },[today]);

  useFocusEffect(useCallback(()=>{
    let active=true;
    setLoading(true);
    Promise.all([listGardenPlannerTasks(),listPlantings(),listCompletedGardenTasks()]).then(([saved,plantings,completed])=>{
      if(!active)return;
      setTasks(saved);
      const completedSet=new Set(completed);
      setRecommendations(sortGardenEvents(plantings.flatMap(p=>buildPlantingEvents(p,cropFor(p))))
        .filter(event=>event.date>=today && event.date<=plusDays(today,PLANNER_RECOMMENDATION_DAYS) && !completedSet.has(event.id)));
      setError('');
    }).catch(e=>{void recordDiagnostic('planner.load',e);if(active)setError(e instanceof Error?e.message:'Не удалось загрузить планировщик.');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[today]));

  const plannedToday=useMemo(()=>tasks.filter(t=>t.task_date===today && t.status!=='completed'),[tasks,today]);
  const completedToday=useMemo(()=>tasks.filter(t=>t.task_date===today && t.status==='completed'),[tasks,today]);
  const addedEventIds=useMemo(()=>new Set(tasks.filter(t=>t.event_id).map(t=>t.event_id as string)),[tasks]);
  const available=useMemo(()=>recommendations.filter(e=>!addedEventIds.has(e.id)),[recommendations,addedEventIds]);

  async function afterChange() {
    await reload();
    await refreshGardenRemindersFromDatabase();
  }
  async function addSuggested(event:GardenEvent) {
    setBusy(event.id);
    try {
      await addRecommendationToPlanner({id:event.id,plantingId:event.plantingId,title:event.title,details:event.details,cropName:event.cropName,bedName:event.bedName},today);
      await afterChange();
    } catch(e) { Alert.alert('Не удалось добавить задачу',e instanceof Error?e.message:'Попробуйте ещё раз.'); }
    finally { setBusy(null); }
  }
  async function addManual() {
    if(!title.trim()) { Alert.alert('Нужен заголовок','Напишите, что нужно сделать.'); return; }
    setBusy('new');
    try {
      await addManualPlannerTask(title,today,description);
      setTitle(''); setDescription('');
      await afterChange();
    } catch(e) { Alert.alert('Не удалось сохранить задачу',e instanceof Error?e.message:'Попробуйте ещё раз.'); }
    finally { setBusy(null); }
  }
  async function changeStatus(task:GardenPlannerTask,status:GardenPlannerTask['status'],date?:string) {
    setBusy(task.id);
    try {
      await updateGardenPlannerTaskStatus(task.id,status,date);
      await afterChange();
    } catch(e) { Alert.alert('Не удалось обновить задачу',e instanceof Error?e.message:'Попробуйте ещё раз.'); }
    finally { setBusy(null); }
  }
  async function deleteTask(task:GardenPlannerTask) {
    Alert.alert('Удалить задачу?',task.title,[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:async()=>{
      setBusy(task.id);
      try { await removeGardenPlannerTask(task.id); await afterChange(); }
      catch(e) { Alert.alert('Ошибка',e instanceof Error?e.message:'Не удалось удалить задачу.'); }
      finally { setBusy(null); }
    }}]);
  }

  return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={[styles.title,{color:colors.text}]}>{t('planner')}</Text>
    <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Календарь предлагает работы по вашим посадкам. Вы сами выбираете, что включить в план на сегодня.</Text>
    {error ? <Text style={[styles.error,{color:colors.danger,backgroundColor:colors.surfaceAlt}]}>{error}</Text> : null}
    <View style={[styles.summary,{backgroundColor:colors.surfaceAlt}]}>
      <Text style={[styles.count,{color:colors.primary}]}>{plannedToday.length}</Text>
      <View style={styles.flex}>
        <Text style={[styles.summaryTitle,{color:colors.text}]}>В плане на сегодня</Text>
        <Text style={[styles.muted,{color:colors.textSecondary}]}>{completedToday.length} выполнено · задачи сохраняются на устройстве</Text>
      </View>
    </View>

    <Text style={[styles.section,{color:colors.text}]}>Мои задачи на сегодня</Text>
    {loading ? <Text style={styles.muted}>Загружаем задачи…</Text> : null}
    {!loading && plannedToday.length===0 ? <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>Пока ничего не запланировано</Text><Text style={styles.muted}>Добавьте рекомендацию ниже или создайте собственную задачу.</Text></View> : null}
    {plannedToday.map(task=><View key={task.id} style={[styles.taskCard,{backgroundColor:colors.surface,borderColor:colors.border}]}>
      <View style={styles.row}><View style={styles.flex}>
        <Text style={[styles.cardTitle,{color:colors.text}]}>{task.title}</Text>
        {!!(task.crop_name||task.bed_name) ? <Text style={[styles.meta,{color:colors.textSecondary}]}>{[task.crop_name,task.bed_name].filter(Boolean).join(' · ')}</Text>:null}
        {!!task.description ? <Text style={[styles.muted,{color:colors.textSecondary}]}>{task.description}</Text>:null}
      </View><Text style={[styles.status,{color:colors.textSecondary}]}>{task.status==='postponed'?'Перенесено':task.source==='manual'?'Моя задача':'Рекомендация'}</Text></View>
      <View style={styles.actions}>
        <Pressable disabled={busy===task.id} style={[styles.primaryAction,{backgroundColor:colors.primary}]} onPress={()=>changeStatus(task,'completed')}><Text style={[styles.primaryText,{color:colors.primaryText}]}>Выполнено</Text></Pressable>
        <Pressable disabled={busy===task.id} style={[styles.secondaryAction,{backgroundColor:colors.surfaceAlt}]} onPress={()=>changeStatus(task,'postponed',plusDays(today,1))}><Text style={[styles.secondaryText,{color:colors.accent}]}>На завтра</Text></Pressable>
        {task.status==='postponed' ? <Pressable disabled={busy===task.id} style={[styles.secondaryAction,{backgroundColor:colors.surfaceAlt}]} onPress={()=>changeStatus(task,'planned',today)}><Text style={[styles.secondaryText,{color:colors.accent}]}>Вернуть</Text></Pressable>:null}
        <Pressable disabled={busy===task.id} onPress={()=>deleteTask(task)} style={styles.deleteAction}><Text style={[styles.deleteText,{color:colors.danger}]}>Удалить</Text></Pressable>
      </View>
    </View>)}
    {completedToday.length>0 ? <>
      <Text style={[styles.section,{color:colors.text}]}>Уже выполнено</Text>
      {completedToday.map(task=><View key={task.id} style={[styles.taskCard,styles.doneCard,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.doneTitle,{color:colors.muted}]}>✓ {task.title}</Text><Pressable onPress={()=>changeStatus(task,'planned',today)}><Text style={[styles.link,{color:colors.accent}]}>Вернуть в план</Text></Pressable></View>)}
    </>:null}

    <Text style={[styles.section,{color:colors.text}]}>Добавить свою задачу</Text>
    <View style={styles.card}>
      <TextInput value={title} onChangeText={setTitle} placeholder="Например: подготовить грядку" placeholderTextColor={colors.muted} style={[styles.input,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} maxLength={120}/>
      <TextInput value={description} onChangeText={setDescription} placeholder="Комментарий (необязательно)" placeholderTextColor={colors.muted} style={[styles.input,styles.multiline,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} multiline maxLength={500}/>
      <Pressable disabled={busy==='new'} onPress={addManual} style={[styles.addButton,{backgroundColor:colors.primary}]}><Text style={[styles.addText,{color:colors.primaryText}]}>{busy==='new'?'Сохраняем…':'Добавить в план на сегодня'}</Text></Pressable>
    </View>

    <Text style={[styles.section,{color:colors.text}]}>Рекомендации календаря</Text>
    <Text style={[styles.muted,{color:colors.textSecondary}]}>Выберите подходящие работы — они попадут в сегодняшний план. Даты в рекомендациях ориентировочные.</Text>
    {available.length===0 ? <View style={styles.card}><Text style={styles.muted}>Новых рекомендаций на ближайшие 180 дней нет.</Text></View> : available.map(event=><View key={event.id} style={[styles.suggestion,{backgroundColor:colors.surface,borderColor:colors.border}]}>
      <View style={styles.row}><View style={styles.flex}>
        <Text style={[styles.cardTitle,{color:colors.text}]}>{event.title}</Text>
        <Text style={[styles.meta,{color:colors.textSecondary}]}>{event.cropName} · {event.bedName}</Text>
        <Text style={[styles.date,{color:colors.accent}]}>{formatGardenDate(event.date)}</Text>
        <Text style={[styles.muted,{color:colors.textSecondary}]}>{event.details}</Text>
      </View></View>
      <Pressable disabled={busy===event.id} onPress={()=>addSuggested(event)} style={[styles.secondaryAction,{backgroundColor:colors.surfaceAlt}]}><Text style={[styles.secondaryText,{color:colors.accent}]}>{busy===event.id?'Добавляем…':'Выбрать на сегодня +'}</Text></Pressable>
    </View>)}
    <Text style={[styles.footer,{color:colors.muted}]}>Перенос меняет дату напоминания. Выполненные задачи не получают уведомления. Проверка влажности — это только осмотр почвы, а не автоматическая команда поливать.</Text>
  </ScrollView>;
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) { return StyleSheet.create({
  page:{flex:1,backgroundColor: colors.background},content:{padding:18,paddingBottom:40,gap:12},
  title:{fontSize:27,fontWeight:'800',color: colors.text},subtitle:{color: colors.textSecondary,lineHeight:20},
  summary:{backgroundColor: colors.surfaceAlt,borderRadius:16,padding:15,flexDirection:'row',alignItems:'center',gap:13},
  count:{fontSize:31,fontWeight:'900',color: colors.primary},flex:{flex:1},summaryTitle:{fontSize:15,fontWeight:'800',color: colors.text},
  section:{fontSize:17,fontWeight:'800',color: colors.text,marginTop:10},muted:{fontSize:12,color: colors.muted,lineHeight:18},
  card:{backgroundColor: colors.surface,borderRadius:16,padding:15,borderWidth:1,borderColor: colors.border,gap:9},
  taskCard:{backgroundColor: colors.surface,borderRadius:16,padding:14,borderWidth:1,borderColor: colors.border,gap:10},
  suggestion:{backgroundColor: colors.surface,borderRadius:15,padding:14,borderWidth:1,borderColor: colors.border,gap:10},
  row:{flexDirection:'row',alignItems:'flex-start',gap:8},cardTitle:{fontSize:14,fontWeight:'800',color: colors.text},
  meta:{fontSize:11,color: colors.muted,marginTop:3},status:{fontSize:10,fontWeight:'800',color: colors.textSecondary},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:7},primaryAction:{backgroundColor: colors.primary,paddingHorizontal:12,paddingVertical:9,borderRadius:10},
  primaryText:{color: colors.primaryText,fontSize:11,fontWeight:'800'},secondaryAction:{backgroundColor: colors.surfaceAlt,paddingHorizontal:12,paddingVertical:9,borderRadius:10,alignSelf:'flex-start'},
  secondaryText:{color: colors.accent,fontSize:11,fontWeight:'800'},deleteAction:{paddingHorizontal:10,paddingVertical:9},
  deleteText:{color: colors.danger,fontSize:11,fontWeight:'700'},doneCard:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  doneTitle:{color: colors.muted,fontSize:13,textDecorationLine:'line-through'},link:{color: colors.primary,fontSize:11,fontWeight:'800'},
  input:{backgroundColor: colors.input,borderWidth:1,borderColor: colors.inputBorder,borderRadius:10,padding:12,color: colors.text,fontSize:13},
  multiline:{minHeight:66,textAlignVertical:'top'},addButton:{backgroundColor: colors.primary,padding:13,borderRadius:11,alignItems:'center'},
  addText:{color: colors.primaryText,fontSize:12,fontWeight:'800'},date:{color: colors.primary,fontSize:11,fontWeight:'800',marginTop:5},
  error:{backgroundColor: colors.subtle,color: colors.danger,padding:10,borderRadius:10},footer:{fontSize:10,color: colors.muted,lineHeight:16,textAlign:'center',marginTop:10}
}); }