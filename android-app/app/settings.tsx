import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Stack } from 'expo-router';
import { useAppTheme, type ThemeMode } from '../src/garden/theme';
import { createGardenBackup, readAppSetting, restoreGardenBackup, saveAppSetting, recordDiagnostic } from '../src/garden/repository';
import { refreshGardenRemindersFromDatabase } from '../src/garden/notificationService';

type UpdateInfo = { version: string; versionCode: number; apkUrl: string; apkSizeBytes?: number; releaseNotes?: string };
type GitHubRelease = { assets?: Array<{ name: string; browser_download_url: string }> };
const LATEST_RELEASE_URL = 'https://api.github.com/repos/Redbox777/my-ogorod/releases/latest';
const APK_FILE_NAME = 'my-ogorod-update.apk';

function isTrustedReleaseAsset(value: unknown, expectedName: 'latest.json' | 'apk'): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    const parts = url.pathname.split('/');
    const fileName = parts[6] ?? '';
    return url.protocol === 'https:' &&
      url.hostname === 'github.com' &&
      !url.username && !url.password &&
      !url.search && !url.hash &&
      parts.length === 7 &&
      parts[1] === 'Redbox777' &&
      parts[2] === 'my-ogorod' &&
      parts[3] === 'releases' &&
      ((parts[4] === 'download' && !!parts[5]) ||
        (parts[4] === 'latest' && parts[5] === 'download')) &&
      (expectedName === 'latest.json'
        ? fileName === 'latest.json'
        : /^[A-Za-z0-9._-]+\.apk$/i.test(fileName));
  } catch {
    return false;
  }
}

export default function SettingsScreen() {
  const { mode, setMode, isDark, colors, language, setLanguage, t } = useAppTheme();
  const [name,setName]=useState('Лина');
  const [saving,setSaving]=useState(false);
  const [busy,setBusy]=useState(false);
  const [checkingUpdate,setCheckingUpdate]=useState(false);
  const [downloadingUpdate,setDownloadingUpdate]=useState(false);
  const [updateInfo,setUpdateInfo]=useState<UpdateInfo|null>(null);
  const [downloadedApkUri,setDownloadedApkUri]=useState<string|null>(null);
  const [downloadProgress,setDownloadProgress]=useState(0);
  const [updateMessage,setUpdateMessage]=useState('Проверяем наличие обновлений…');
  const appVersion = Constants.expoConfig?.version ?? 'не определена';
  const appVersionCode = Constants.expoConfig?.android?.versionCode ?? 0;

  useEffect(()=>{readAppSetting('display_name','Лина').then(setName).catch(e=>void recordDiagnostic('settings.load',e));},[]);

  const checkForUpdates = async () => {
    try {
      setCheckingUpdate(true);
      setUpdateMessage('Проверяем последний опубликованный релиз…');
      const releaseResponse = await fetch(LATEST_RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
      });
      if (releaseResponse.status === 404) {
        setUpdateInfo(null);
        setUpdateMessage('Пока нет опубликованных релизов. Попробуйте позже.');
        return;
      }
      if (!releaseResponse.ok) throw new Error('GitHub не ответил: ' + releaseResponse.status);
      const release = await releaseResponse.json() as GitHubRelease;
      const manifestAsset = release.assets?.find(asset => asset.name === 'latest.json');
      if (!manifestAsset?.browser_download_url || !isTrustedReleaseAsset(manifestAsset.browser_download_url, 'latest.json')) {
        throw new Error('В последнем релизе отсутствует файл latest.json. Обновление пока недоступно.');
      }
      const manifestResponse = await fetch(manifestAsset.browser_download_url, {
        headers: { Accept: 'application/json' }
      });
      if (!manifestResponse.ok) throw new Error('Не удалось получить описание обновления: ' + manifestResponse.status);
      const info = await manifestResponse.json() as UpdateInfo;
      if (!info || typeof info.version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(info.version) ||
          !Number.isSafeInteger(info.versionCode) || info.versionCode <= 0 ||
          !isTrustedReleaseAsset(info.apkUrl, 'apk') ||
          (info.apkSizeBytes !== undefined && (!Number.isSafeInteger(info.apkSizeBytes) || info.apkSizeBytes < 100000))) {
        throw new Error('В последнем релизе обнаружено некорректное описание обновления.');
      }
      if (info.versionCode > appVersionCode) {
        setUpdateInfo(info);
        setDownloadedApkUri(null);
        setDownloadProgress(0);
        setUpdateMessage('Доступна новая версия ' + info.version + '.');
      } else {
        setUpdateInfo(null);
        setDownloadedApkUri(null);
        setUpdateMessage('У вас установлена последняя версия.');
      }
    } catch (error) {
      setUpdateMessage(error instanceof Error ? error.message : 'Не удалось проверить обновления. Проверьте подключение к интернету.');
      await recordDiagnostic('updates.check',error);
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(()=>{void checkForUpdates();},[]);

  const downloadUpdate = async () => {
    if (!updateInfo) return;
    try {
      setDownloadingUpdate(true);
      setDownloadProgress(0);
      setUpdateMessage('Загружаем APK…');
      const targetUri = (FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '') + APK_FILE_NAME;
      if (!targetUri) throw new Error('Не удалось определить папку для загрузки.');
      const existing = await FileSystem.getInfoAsync(targetUri);
      if (existing.exists) await FileSystem.deleteAsync(targetUri, { idempotent: true });
      const task = FileSystem.createDownloadResumable(updateInfo.apkUrl,targetUri,{},progress => {
        const total = progress.totalBytesExpectedToWrite;
        if (total > 0) setDownloadProgress(Math.min(100, Math.round(progress.totalBytesWritten / total * 100)));
      });
      const result = await task.downloadAsync();
      if (!result?.uri) throw new Error('Загрузка не завершилась.');
      const info = await FileSystem.getInfoAsync(result.uri);
      if (!info.exists || !info.size || info.size < 100000) throw new Error('Загруженный APK отсутствует или повреждён.');
      if (updateInfo.apkSizeBytes && info.size !== updateInfo.apkSizeBytes) {
        throw new Error('Размер APK не совпадает с опубликованным. Загрузка отклонена; попробуйте ещё раз.');
      }
      setDownloadedApkUri(result.uri);
      setDownloadProgress(100);
      setUpdateMessage('Загрузка завершена. Файл готов к установке.');
    } catch (error) {
      setUpdateMessage(error instanceof Error ? error.message : 'Не удалось загрузить обновление.');
      await recordDiagnostic('updates.download',error);
    } finally {
      setDownloadingUpdate(false);
    }
  };

  const installUpdate = async () => {
    if (!downloadedApkUri) return;
    try {
      const contentUri = await FileSystem.getContentUriAsync(downloadedApkUri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1
      });
    } catch (error) {
      await recordDiagnostic('updates.install',error);
      Alert.alert('Не удалось открыть установщик','Проверьте, разрешена ли для приложения «Мой огород» установка неизвестных приложений в настройках Android, затем нажмите «Установить» ещё раз.');
    }
  };

  const saveName=async()=>{try{setSaving(true);await saveAppSetting('display_name',name.trim()||'Лина');Alert.alert('Сохранено','Имя будет отображаться на главном экране.');}catch(e){await recordDiagnostic('settings.save',e);Alert.alert('Ошибка','Не удалось сохранить имя.');}finally{setSaving(false);}};
  const exportBackup=async()=>{try{setBusy(true);const backup=await createGardenBackup();const file=new File(Paths.cache,'my-ogorod-backup-'+new Date().toISOString().slice(0,10)+'.json');if(file.exists)file.delete();file.create();await file.write(JSON.stringify(backup,null,2));if(await Sharing.isAvailableAsync())await Sharing.shareAsync(file.uri,{mimeType:'application/json',dialogTitle:'Сохранить резервную копию'});else Alert.alert('Копия создана',file.uri);}catch(e){await recordDiagnostic('backup.export',e);Alert.alert('Ошибка экспорта',e instanceof Error?e.message:'Не удалось создать копию.');}finally{setBusy(false);}};
  const importBackup=async()=>{try{setBusy(true);const picked=await File.pickFileAsync({mimeTypes:['application/json']});if(picked.canceled)return;const parsed=JSON.parse(await picked.result.text());Alert.alert('Восстановить резервную копию?','Текущие данные на устройстве будут заменены данными из выбранного файла.',[{text:'Отмена',style:'cancel'},{text:'Восстановить',style:'destructive',onPress:async()=>{try{await restoreGardenBackup(parsed);await refreshGardenRemindersFromDatabase();const restoredName=await readAppSetting('display_name','Лина');setName(restoredName);Alert.alert('Готово','Резервная копия восстановлена.');}catch(e){await recordDiagnostic('backup.restore',e);Alert.alert('Не удалось восстановить',e instanceof Error?e.message:'Файл повреждён.');}}}]);}catch(e){await recordDiagnostic('backup.import',e);Alert.alert('Ошибка импорта',e instanceof Error?e.message:'Не удалось прочитать файл.');}finally{setBusy(false);}};

  return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content}>
    <Stack.Screen options={{title:'Настройки',headerShown:true,headerTintColor:colors.text,headerStyle:{backgroundColor:colors.surface},headerTitleStyle:{color:colors.text}}}/>
    <Text style={[styles.title,{color:colors.text}]}>{t('settings')}</Text>
    <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Приложение работает без аккаунта. Ваши записи хранятся локально на телефоне.</Text>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>{t('profile')}</Text><Text style={[styles.label,{color:colors.textSecondary}]}>Как к вам обращаться на главном экране?</Text><TextInput value={name} onChangeText={setName} placeholder="Например, Лина" style={[styles.input,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} placeholderTextColor={colors.muted}/><Pressable disabled={saving} onPress={()=>void saveName()} style={[styles.primary,{backgroundColor:colors.primary}]}><Text style={[styles.primaryText,{color:colors.primaryText}]}>{saving?'Сохраняем…':'Сохранить имя'}</Text></Pressable></View>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>{t('language')}</Text><View style={{flexDirection:'row',gap:8}}>{([{value:'ru',label:t('russian')},{value:'en',label:t('english')}] as const).map(option=><Pressable key={option.value} onPress={()=>setLanguage(option.value)} style={{flex:1,paddingVertical:12,borderRadius:11,alignItems:'center',backgroundColor:language===option.value?colors.primary:colors.surfaceAlt,borderWidth:1,borderColor:language===option.value?colors.primary:colors.border}}><Text style={{fontSize:13,fontWeight:'800',color:language===option.value?colors.primaryText:colors.text}}>{option.label}</Text></Pressable>)}</View><Text style={[styles.body,{color:colors.textSecondary}]}>{language==='ru'?'Язык интерфейса сохраняется на устройстве.':'The interface language is saved on this device.'}</Text></View>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>{t('appearance')}</Text>
      <Text style={[styles.body,{color:colors.textSecondary}]}>Выберите светлую или тёмную тему либо следуйте настройке устройства.</Text>
      <View style={{flexDirection:'row',gap:7}}>
        {([{value:'system',label:t('system')},{value:'light',label:t('light')},{value:'dark',label:t('dark')}] as {value:ThemeMode;label:string}[]).map(option=><Pressable key={option.value} onPress={()=>setMode(option.value)} style={{flex:1,paddingVertical:11,paddingHorizontal:5,borderRadius:10,alignItems:'center',backgroundColor:mode===option.value?colors.primary:colors.surfaceAlt,borderWidth:1,borderColor:mode===option.value?colors.primary:colors.border}}><Text style={{fontSize:11,fontWeight:'800',color:mode===option.value?colors.primaryText:colors.text}}>{option.label}</Text></Pressable>)}
      </View>
      <Text style={[styles.body,{color:colors.muted}]}>Сейчас используется {isDark?'тёмное':'светлое'} оформление.</Text>
    </View>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>{t('backup')}</Text><Text style={[styles.body,{color:colors.textSecondary}]}>Экспорт включает грядки, культуры, посадки, отметки календаря, заметки и настройки. Файл можно сохранить отдельно и перенести на другой телефон.</Text><Pressable disabled={busy} onPress={()=>void exportBackup()} style={[styles.primary,{backgroundColor:colors.primary}]}><Text style={[styles.primaryText,{color:colors.primaryText}]}>{busy?'Подождите…':'↓ Создать и сохранить копию'}</Text></Pressable><Pressable disabled={busy} onPress={()=>void importBackup()} style={[styles.secondary,{backgroundColor:colors.surfaceAlt}]}><Text style={[styles.secondaryText,{color:colors.accent}]}>↑ Восстановить из файла</Text></Pressable><Text style={[styles.warning,{color:colors.warning}]}>При восстановлении текущие данные будут заменены. Перед этим рекомендуется создать свежую копию.</Text></View>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
      <Text style={[styles.cardTitle,{color:colors.text}]}>О программе</Text>
      <Text style={[styles.body,{color:colors.textSecondary}]}>Мой огород · Android · версия {appVersion} (сборка {appVersionCode}).</Text>
      <Text style={[styles.body,{color:colors.textSecondary}]}>Без регистрации · локальная база SQLite · локальные напоминания.</Text>
      <Text style={[styles.updateMessage,{color:colors.text}]}>{updateMessage}</Text>
      <Pressable disabled={checkingUpdate||downloadingUpdate} onPress={()=>void checkForUpdates()} style={[styles.secondary,{backgroundColor:colors.surfaceAlt}]}><Text style={[styles.secondaryText,{color:colors.accent}]}>{checkingUpdate?'Проверяем…':'Проверить обновления'}</Text></Pressable>
      {updateInfo ? <><Text style={[styles.body,{color:colors.textSecondary}]}>Новая версия: {updateInfo.version}{updateInfo.releaseNotes?' — '+updateInfo.releaseNotes:''}</Text><Pressable disabled={downloadingUpdate||!!downloadedApkUri} onPress={()=>void downloadUpdate()} style={[styles.primary,{backgroundColor:colors.primary}]}><Text style={[styles.primaryText,{color:colors.primaryText}]}>{downloadingUpdate?'Загрузка… '+downloadProgress+'%':downloadedApkUri?'APK загружен':'↓ Загрузить обновление'}</Text></Pressable>{downloadingUpdate?<View style={[styles.progressTrack,{backgroundColor:colors.surfaceAlt}]}><View style={[styles.progressFill,{width:downloadProgress+'%',backgroundColor:colors.primary}]} /></View>:null}{downloadedApkUri?<Pressable onPress={()=>void installUpdate()} style={[styles.primary,{backgroundColor:colors.primary}]}><Text style={[styles.primaryText,{color:colors.primaryText}]}>Установить</Text></Pressable>:null}</>:null}
      <Text style={[styles.warning,{color:colors.warning}]}>Установка откроет системное окно Android. Обновление не удаляет ваши записи. Если Android запросит разрешение на установку, включите его для «Моего огорода».</Text>
    </View>
  </ScrollView>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:'#F4F7F0'},content:{padding:18,paddingTop:18,paddingBottom:35,gap:13},title:{fontSize:26,fontWeight:'900',color:'#263A28'},subtitle:{color:'#71806D',fontSize:13,lineHeight:19},card:{backgroundColor:'#FFF',borderRadius:17,padding:16,borderWidth:1,borderColor:'#E4EBE0',gap:10},cardTitle:{fontSize:16,fontWeight:'800',color:'#314A31'},label:{fontSize:12,fontWeight:'700',color:'#53664F'},input:{borderWidth:1,borderColor:'#DDE5D8',backgroundColor:'#FBFCFA',borderRadius:10,padding:12,color:'#2D3E2C'},primary:{backgroundColor:'#477A45',padding:13,borderRadius:11,alignItems:'center'},primaryText:{color:'#FFF',fontWeight:'800',fontSize:13},secondary:{backgroundColor:'#E5EEDF',padding:13,borderRadius:11,alignItems:'center'},secondaryText:{color:'#365D34',fontWeight:'800',fontSize:13},body:{color:'#71806D',fontSize:12,lineHeight:19},warning:{color:'#A16A37',fontSize:11,lineHeight:16},updateMessage:{color:'#314A31',fontSize:13,fontWeight:'700',lineHeight:19},progressTrack:{height:8,backgroundColor:'#E5EEDF',borderRadius:8,overflow:'hidden'},progressFill:{height:8,backgroundColor:'#477A45',borderRadius:8}});
