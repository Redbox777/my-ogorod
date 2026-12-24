import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { listGardenNotes, saveGardenNote, removeGardenNote, type GardenNote, recordDiagnostic } from '../../src/garden/repository';
import { useAppTheme } from '../../src/garden/theme';

export default function DiaryScreen() {
  const { colors } = useAppTheme();
  const [notes,setNotes]=useState<GardenNote[]>([]);
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [editingId,setEditingId]=useState<number|undefined>();
  const [showForm,setShowForm]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const refresh=useCallback(async()=>{try{setNotes(await listGardenNotes());setError('');}catch(e){setError('Не удалось загрузить дневник.');await recordDiagnostic('diary.load',e);}finally{setLoading(false);}},[]);
  useFocusEffect(useCallback(()=>{void refresh();},[refresh]));
  const reset=()=>{setTitle('');setBody('');setEditingId(undefined);setShowForm(false);};
  const save=async()=>{try{await saveGardenNote(title,body,editingId);reset();await refresh();}catch(e){Alert.alert('Не удалось сохранить',e instanceof Error?e.message:'Попробуйте ещё раз.');await recordDiagnostic('diary.save',e);}};
  const edit=(note:GardenNote)=>{setTitle(note.title);setBody(note.body);setEditingId(note.id);setShowForm(true);};
  const remove=(note:GardenNote)=>Alert.alert('Удалить запись?',note.title,[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:async()=>{try{await removeGardenNote(note.id);await refresh();}catch(e){await recordDiagnostic('diary.delete',e);Alert.alert('Ошибка','Не удалось удалить запись.');}}}]);
  return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.heading}><View style={styles.flex}><Text style={[styles.title,{color:colors.text}]}>Дневник огорода</Text><Text style={[styles.subtitle,{color:colors.textSecondary}]}>Наблюдения, идеи и история ваших работ.</Text></View><Pressable style={styles.add} onPress={()=>{reset();setShowForm(true);}}><Ionicons name="add" size={23} color="#FFF"/></Pressable></View>
    {showForm&&<View style={[styles.form,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.formTitle,{color:colors.text}]}>{editingId?'Изменить запись':'Новая запись'}</Text>
      <TextInput value={title} onChangeText={setTitle} placeholder="Заголовок" placeholderTextColor={colors.muted} style={[styles.input,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]}/>
      <TextInput value={body} onChangeText={setBody} placeholder="Что заметили? Что посадили? Как развивается растение?" placeholderTextColor="#91A08C" style={[styles.input,styles.multiline,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} multiline textAlignVertical="top"/>
      <View style={styles.actions}><Pressable style={[styles.primary,{backgroundColor:colors.primary}]} onPress={()=>void save()}><Text style={[styles.primaryText,{color:colors.primaryText}]}>Сохранить</Text></Pressable><Pressable style={[styles.cancel,{backgroundColor:colors.surfaceAlt}]} onPress={reset}><Text style={[styles.cancelText,{color:colors.textSecondary}]}>Отмена</Text></Pressable></View>
    </View>}
    {error?<Text style={styles.error}>{error}</Text>:null}
    {loading?<Text style={[styles.muted,{color:colors.textSecondary}]}>Загружаем записи…</Text>:notes.length===0&&!showForm?<View style={[styles.empty,{backgroundColor:colors.surface}]}><Ionicons name="journal-outline" size={34} color="#7B9872"/><Text style={[styles.emptyTitle,{color:colors.text}]}>Дневник пока пуст</Text><Text style={styles.muted}>Создайте первую запись — она сохранится на телефоне.</Text><Pressable onPress={()=>setShowForm(true)}><Text style={[styles.link,{color:colors.accent}]}>Добавить запись</Text></Pressable></View>:null}
    {notes.map(note=><View key={note.id} style={[styles.note,{backgroundColor:colors.surface,borderColor:colors.border}]}><View style={styles.noteHead}><Text style={[styles.noteTitle,{color:colors.text}]}>{note.title}</Text><View style={styles.actions}><Pressable onPress={()=>edit(note)}><Ionicons name="create-outline" size={19} color="#477A45"/></Pressable><Pressable onPress={()=>remove(note)}><Ionicons name="trash-outline" size={19} color="#B14C43"/></Pressable></View></View><Text style={[styles.noteDate,{color:colors.muted}]}>{new Date(note.updated_at.replace(' ','T')+'Z').toLocaleString('ru-RU')}</Text>{note.body?<Text style={[styles.noteBody,{color:colors.textSecondary}]}>{note.body}</Text>:null}</View>)}
  </ScrollView>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:'#F4F7F0'},content:{padding:18,paddingTop:27,paddingBottom:35,gap:12},heading:{flexDirection:'row',alignItems:'center',gap:12},flex:{flex:1},title:{fontSize:27,fontWeight:'900',color:'#263A28'},subtitle:{color:'#71806D',fontSize:12,lineHeight:18,marginTop:3},add:{width:43,height:43,borderRadius:15,backgroundColor:'#477A45',alignItems:'center',justifyContent:'center'},form:{backgroundColor:'#FFF',padding:15,borderRadius:17,borderWidth:1,borderColor:'#E4EBE0',gap:10},formTitle:{fontSize:16,fontWeight:'800',color:'#314A31'},input:{backgroundColor:'#FBFCFA',borderWidth:1,borderColor:'#DFE8DA',borderRadius:11,padding:12,color:'#30432E',fontSize:14},multiline:{minHeight:120},actions:{flexDirection:'row',gap:9,alignItems:'center'},primary:{backgroundColor:'#477A45',paddingHorizontal:17,paddingVertical:11,borderRadius:11},primaryText:{color:'#FFF',fontWeight:'800'},cancel:{backgroundColor:'#EEF2EA',paddingHorizontal:16,paddingVertical:11,borderRadius:11},cancelText:{color:'#657260',fontWeight:'700'},empty:{alignItems:'center',gap:9,padding:28,backgroundColor:'#FFF',borderRadius:17},emptyTitle:{fontSize:15,fontWeight:'800',color:'#314A31'},muted:{color:'#879282',fontSize:12,lineHeight:18},link:{color:'#477A45',fontWeight:'800',fontSize:12},note:{backgroundColor:'#FFF',padding:15,borderRadius:16,borderWidth:1,borderColor:'#E4EBE0',gap:8},noteHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},noteTitle:{color:'#314A31',fontSize:15,fontWeight:'800',flex:1},noteDate:{color:'#8B9686',fontSize:10},noteBody:{color:'#465744',fontSize:13,lineHeight:20},error:{color:'#A33B32',backgroundColor:'#FCEDEA',padding:10,borderRadius:10}});
