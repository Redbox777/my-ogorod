import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDatabase } from '../src/garden/database';
import { clearDiagnosticLogs, listDiagnosticLogs, recordDiagnostic } from '../src/garden/repository';
import { useAppTheme } from '../src/garden/theme';

type Log={id:number;area:string;message:string;created_at:string};

function getErrorType(message:string) {
  const match=message.match(/^([A-Za-z][A-Za-z0-9]*(?:Error|Exception))\s*:/);
  return match?.[1] ?? 'Error';
}

export default function DiagnosticsScreen(){
 const { colors } = useAppTheme();
 const [logs,setLogs]=useState<Log[]>([]);
 const [dbStatus,setDbStatus]=useState('Проверяем…');
 const [loading,setLoading]=useState(true);
 const [exporting,setExporting]=useState(false);
 const refresh=useCallback(async()=>{setLoading(true);try{const db=await getDatabase();await db.getFirstAsync('SELECT 1 AS ok');setDbStatus('База данных доступна');setLogs(await listDiagnosticLogs());}catch(e){setDbStatus('Ошибка базы данных');await recordDiagnostic('diagnostics.check',e);}finally{setLoading(false);}},[]);
 useFocusEffect(useCallback(()=>{void refresh();},[refresh]));
 const clear=()=>Alert.alert('Очистить журнал?','Технические записи будут удалены.',[{text:'Отмена',style:'cancel'},{text:'Очистить',style:'destructive',onPress:async()=>{try{await clearDiagnosticLogs();await refresh();}catch(e){await recordDiagnostic('diagnostics.clear',e);Alert.alert('Ошибка','Не удалось очистить журнал.');}}}]);
 const exportReport=async()=>{
  try{
   setExporting(true);
   const currentLogs=await listDiagnosticLogs();
   const report={
    format:'my-ogorod-diagnostics',
    schemaVersion:1,
    exportedAt:new Date().toISOString(),
    app:{name:'Мой огород',version:Constants.expoConfig?.version??'unknown',versionCode:Constants.expoConfig?.android?.versionCode??null},
    runtime:{platform:Platform.OS,osVersion:Platform.Version},
    checks:{database:dbStatus},
    // Export only technical event categories and error classes. Raw error messages are
    // deliberately excluded because they can occasionally contain user-provided values.
    events:currentLogs.map(log=>({area:log.area,errorType:getErrorType(log.message),createdAt:log.created_at}))
   };
   const file=new File(Paths.cache,'my-ogorod-diagnostics-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
   if(file.exists)file.delete();
   file.create();
   await file.write(JSON.stringify(report,null,2));
   if(await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri,{mimeType:'application/json',dialogTitle:'Отправить диагностический отчёт'});
   else Alert.alert('Отчёт создан','Файл сохранён во временной папке приложения, но системное меню отправки недоступно.');
  }catch(e){await recordDiagnostic('diagnostics.export',e);Alert.alert('Не удалось создать отчёт',e instanceof Error?e.message:'Попробуйте ещё раз.');}
  finally{setExporting(false);}
 };
 return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content}>
  <Text style={[styles.title,{color:colors.text}]}>Диагностика</Text>
  <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Здесь сохраняются технические ошибки приложения. Личные заметки и записи огорода в журнал не попадают.</Text>
  <View style={[styles.status,{backgroundColor:colors.surfaceAlt}]}><Text style={[styles.statusTitle,{color:colors.text}]}>Проверка SQLite</Text><Text style={[styles.statusBody,{color:colors.accent}]}>{dbStatus}</Text></View>
  <Pressable style={[styles.exportButton,exporting&&styles.disabled]} disabled={exporting||loading} onPress={()=>void exportReport()}><Text style={styles.exportText}>{exporting?'Готовим отчёт…':'Экспортировать диагностический отчёт'}</Text></Pressable>
  <Text style={[styles.exportHint,{color:colors.muted}]}>Отчёт содержит версию приложения, технические категории событий и типы ошибок. Тексты ошибок, грядки, посадки, заметки и резервные копии не экспортируются.</Text>
  <View style={styles.row}><Text style={[styles.section,{color:colors.text}]}>Журнал событий ({logs.length})</Text><Pressable onPress={clear}><Text style={[styles.clear,{color:colors.danger}]}>Очистить</Text></Pressable></View>
  {loading?<Text style={[styles.body,{color:colors.textSecondary}]}>Загружаем журнал…</Text>:logs.length===0?<View style={[styles.empty,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.emptyTitle,{color:colors.text}]}>Ошибок не зарегистрировано</Text><Text style={styles.body}>Если приложение столкнётся с проблемой, техническая запись появится здесь.</Text></View>:logs.map(log=><View key={log.id} style={[styles.log,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.logTitle,{color:colors.danger}]}>{log.area}</Text><Text style={[styles.logBody,{color:colors.text}]}>{log.message}</Text><Text style={[styles.date,{color:colors.muted}]}>{log.created_at}</Text></View>)}
  <Pressable style={[styles.secondary,{backgroundColor:colors.surfaceAlt}]} onPress={()=>void refresh()}><Text style={[styles.secondaryText,{color:colors.accent}]}>Повторить проверку</Text></Pressable>
 </ScrollView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:'#F4F7F0'},content:{padding:18,paddingTop:22,paddingBottom:35,gap:12},
 title:{fontSize:26,fontWeight:'900',color:'#263A28'},subtitle:{color:'#71806D',fontSize:12,lineHeight:19},
 status:{backgroundColor:'#E7EFE2',padding:15,borderRadius:15,gap:5},statusTitle:{color:'#314A31',fontWeight:'800'},statusBody:{color:'#477A45',fontSize:13},
 exportButton:{backgroundColor:'#477A45',padding:13,borderRadius:11,alignItems:'center'},exportText:{color:'#FFF',fontWeight:'800',fontSize:13},exportHint:{color:'#879282',fontSize:10,lineHeight:15},
 disabled:{opacity:.5},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},section:{fontSize:16,fontWeight:'800',color:'#314A31'},clear:{color:'#B14C43',fontSize:12,fontWeight:'800'},
 empty:{backgroundColor:'#FFF',padding:18,borderRadius:15,gap:6},emptyTitle:{fontWeight:'800',color:'#314A31'},body:{color:'#71806D',fontSize:12,lineHeight:18},
 log:{backgroundColor:'#FFF',padding:13,borderRadius:13,borderWidth:1,borderColor:'#E4EBE0',gap:5},logTitle:{color:'#A14E3F',fontSize:12,fontWeight:'800'},logBody:{color:'#3E4B3B',fontSize:12},date:{color:'#929C8E',fontSize:10},
 secondary:{backgroundColor:'#E5EEDF',padding:13,borderRadius:11,alignItems:'center'},secondaryText:{color:'#365D34',fontWeight:'800'}
});
