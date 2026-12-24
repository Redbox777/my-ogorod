import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listBeds, listPlantings, listCropCatalog, removeBed, removePlanting, saveBed, savePlanting, recordDiagnostic } from '../../src/garden/repository';
import type { Bed, CropCatalogItem, Planting } from '../../src/garden/types';
import { refreshGardenRemindersFromDatabase } from '../../src/garden/notificationService';

const today = () => { const date = new Date(); const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0'); return `${year}-${month}-${day}`; };

export default function BedsScreen() {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [plantings, setPlantings] = useState<Planting[]>([]);
  const [catalog, setCatalog] = useState<CropCatalogItem[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCropCatalogId, setSelectedCropCatalogId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bedName, setBedName] = useState('');
  const [bedDescription, setBedDescription] = useState('');
  const [editingBedId, setEditingBedId] = useState<number | undefined>();
  const [showBedForm, setShowBedForm] = useState(false);
  const [showPlantingForm, setShowPlantingForm] = useState(false);
  const [editingPlantingId, setEditingPlantingId] = useState<number | undefined>();
  const [selectedBedId, setSelectedBedId] = useState<number | null>(null);
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [plantedOn, setPlantedOn] = useState(today());
  const [plantingMethod, setPlantingMethod] = useState<'sowing' | 'transplant' | 'bulb'>('sowing');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      const [nextBeds, nextPlantings, nextCatalog] = await Promise.all([listBeds(), listPlantings(), listCropCatalog()]);
      setBeds(nextBeds);
      setPlantings(nextPlantings);
      setCatalog(nextCatalog);
      if (!selectedBedId && nextBeds.length) setSelectedBedId(nextBeds[0].id);
    } catch (e) {
      await recordDiagnostic('beds.load', e);
      setError(e instanceof Error ? e.message : 'Не удалось загрузить данные.');
    } finally {
      setLoading(false);
    }
  }, [selectedBedId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const resetBedForm = () => {
    setBedName('');
    setBedDescription('');
    setEditingBedId(undefined);
    setShowBedForm(false);
  };

  const resetPlantingForm = () => {
    setCropName('');
    setSelectedCropCatalogId(null);
    setCatalogSearch('');
    setVariety('');
    setPlantedOn(today());
    setPlantingMethod('sowing');
    setQuantity('');
    setNotes('');
    setEditingPlantingId(undefined);
    setShowPlantingForm(false);
  };

  const submitBed = async () => {
    try {
      await saveBed({ name: bedName, description: bedDescription }, editingBedId);
      await refreshGardenRemindersFromDatabase();
      resetBedForm();
      await refresh();
    } catch (e) {
      Alert.alert('Не удалось сохранить', e instanceof Error ? e.message : 'Попробуйте ещё раз.');
    }
  };

  const startEditBed = (bed: Bed) => {
    setBedName(bed.name);
    setBedDescription(bed.description ?? '');
    setEditingBedId(bed.id);
    setShowBedForm(true);
  };

  const submitPlanting = async () => {
    try {
      if (!selectedBedId) throw new Error('Сначала создайте и выберите грядку.');
      await savePlanting({
        bedId: selectedBedId,
        cropName,
        cropCatalogId: selectedCropCatalogId ?? undefined,
        variety,
        plantedOn,
        plantingMethod,
        quantity,
        notes
      }, editingPlantingId);
      await refreshGardenRemindersFromDatabase();
      resetPlantingForm();
      await refresh();
    } catch (e) {
      Alert.alert('Не удалось сохранить посадку', e instanceof Error ? e.message : 'Проверьте данные.');
    }
  };

  const startEditPlanting = (planting: Planting) => {
    setSelectedBedId(planting.bed_id);
    setCropName(planting.crop_name);
    setSelectedCropCatalogId(planting.crop_catalog_id ?? null);
    setCatalogSearch('');
    setVariety(planting.variety ?? '');
    setPlantedOn(planting.planted_on);
    setPlantingMethod(planting.planting_method ?? 'sowing');
    setQuantity(planting.quantity ?? '');
    setNotes(planting.notes ?? '');
    setEditingPlantingId(planting.id);
    setShowPlantingForm(true);
  };

  const confirmRemoveBed = (bed: Bed) => {
    Alert.alert('Удалить грядку?', `Грядка «${bed.name}» и её посадки будут удалены.`, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: async () => {
        try {
          await removeBed(bed.id);
          await refreshGardenRemindersFromDatabase();
          if (selectedBedId === bed.id) setSelectedBedId(null);
          await refresh();
        } catch (e) {
          Alert.alert('Не удалось удалить грядку', e instanceof Error ? e.message : 'Попробуйте ещё раз.');
        }
      }}
    ]);
  };

  const confirmRemovePlanting = (planting: Planting) => {
    Alert.alert('Удалить посадку?', `Удалить «${planting.crop_name}» из списка посадок?`, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: async () => {
        try {
          await removePlanting(planting.id);
          await refreshGardenRemindersFromDatabase();
          await refresh();
        } catch (e) {
          Alert.alert('Не удалось удалить посадку', e instanceof Error ? e.message : 'Попробуйте ещё раз.');
        }
      }}
    ]);
  };

  const field = (label: string, value: string, onChangeText: (value: string) => void, placeholder: string, extra?: string) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#A0AA9A" style={styles.input} />
      {extra ? <Text style={styles.helper}>{extra}</Text> : null}
    </View>
  );

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Мои грядки</Text>
      <Text style={styles.subtitle}>Сохраняйте грядки и посадки — данные останутся на этом устройстве.</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <Text style={styles.helper}>Загружаем данные…</Text> : null}

      <View style={styles.actions}>
        <Pressable style={styles.primaryButton} onPress={() => { resetBedForm(); setShowBedForm(true); }}>
          <Text style={styles.primaryButtonText}>＋ Добавить грядку</Text>
        </Pressable>
        <Pressable style={[styles.secondaryButton, !beds.length && styles.disabled]} disabled={!beds.length} onPress={() => { resetPlantingForm(); setSelectedBedId(selectedBedId ?? beds[0]?.id ?? null); setShowPlantingForm(true); }}>
          <Text style={styles.secondaryButtonText}>＋ Добавить посадку</Text>
        </Pressable>
      </View>

      {showBedForm ? <View style={styles.form}>
        <Text style={styles.formTitle}>{editingBedId ? 'Изменить грядку' : 'Новая грядка'}</Text>
        {field('Название *', bedName, setBedName, 'Например, Грядка № 1')}
        {field('Описание', bedDescription, setBedDescription, 'Например, у забора, солнечная')}
        <View style={styles.actions}>
          <Pressable style={styles.primaryButton} onPress={() => void submitBed()}><Text style={styles.primaryButtonText}>Сохранить</Text></Pressable>
          <Pressable style={styles.cancelButton} onPress={resetBedForm}><Text style={styles.cancelText}>Отмена</Text></Pressable>
        </View>
      </View> : null}

      {showPlantingForm ? <View style={styles.form}>
        <Text style={styles.formTitle}>{editingPlantingId ? 'Изменить посадку' : 'Новая посадка'}</Text>
        <Text style={styles.label}>Грядка *</Text>
        <View style={styles.chips}>
          {beds.map(bed => <Pressable key={bed.id} onPress={() => setSelectedBedId(bed.id)} style={[styles.chip, selectedBedId === bed.id && styles.chipSelected]}>
            <Text style={[styles.chipText, selectedBedId === bed.id && styles.chipTextSelected]}>{bed.name}</Text>
          </Pressable>)}
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Культура из справочника *</Text>
          <TextInput value={catalogSearch} onChangeText={setCatalogSearch} placeholder="Найти: томат, огурец, морковь..." placeholderTextColor="#A0AA9A" style={styles.input} />
          <View style={styles.catalogOptions}>
            {catalog.filter(item => item.name.toLocaleLowerCase('ru-RU').includes(catalogSearch.trim().toLocaleLowerCase('ru-RU'))).slice(0, 30).map(item =>
              <Pressable key={item.id} onPress={() => { setSelectedCropCatalogId(item.id); setCropName(item.name); }} style={[styles.catalogOption, selectedCropCatalogId === item.id && styles.catalogOptionSelected]}>
                <Text style={[styles.catalogOptionText, selectedCropCatalogId === item.id && styles.catalogOptionTextSelected]}>{item.name}</Text>
                <Text style={[styles.catalogCategory, selectedCropCatalogId === item.id && styles.catalogOptionTextSelected]}>{item.category}</Text>
              </Pressable>
            )}
          </View>
          {selectedCropCatalogId ? <Text style={styles.helper}>Выбрано: {catalog.find(item => item.id === selectedCropCatalogId)?.name}. Характеристики будут связаны с посадкой.</Text> : <Text style={styles.helper}>Выберите культуру из списка выше.</Text>}
        </View>
        {field('Сорт', variety, setVariety, 'Название сорта (необязательно)')}
        {field('Дата события *', plantedOn, setPlantedOn, '2027-05-15', 'Формат: ГГГГ-ММ-ДД')}
        <Text style={styles.label}>Что именно произошло?</Text>
        <View style={styles.chips}>
          {([{ value: 'sowing', label: 'Посев семян' }, { value: 'transplant', label: 'Высадка рассады' }, { value: 'bulb', label: 'Посадка луковицы' }] as const).map(option => <Pressable key={option.value} onPress={() => setPlantingMethod(option.value)} style={[styles.chip, plantingMethod === option.value && styles.chipSelected]}><Text style={[styles.chipText, plantingMethod === option.value && styles.chipTextSelected]}>{option.label}</Text></Pressable>)}
        </View>
        <Text style={styles.helper}>Это важно для расчёта сроков урожая: дата высадки рассады отличается от даты посева.</Text>
        {field('Количество', quantity, setQuantity, 'Например, 6 кустов или 2 ряда')}
        {field('Заметка', notes, setNotes, 'Дополнительная информация')}
        <View style={styles.actions}>
          <Pressable style={styles.primaryButton} onPress={() => void submitPlanting()}><Text style={styles.primaryButtonText}>Сохранить</Text></Pressable>
          <Pressable style={styles.cancelButton} onPress={resetPlantingForm}><Text style={styles.cancelText}>Отмена</Text></Pressable>
        </View>
      </View> : null}

      <Text style={styles.sectionTitle}>Список грядок</Text>
      {!loading && beds.length === 0 ? <View style={styles.card}><Text style={styles.cardTitle}>Пока грядок нет</Text><Text style={styles.body}>Добавьте первую грядку — затем можно будет указать, что на ней посажено.</Text></View> : null}

      {beds.map(bed => {
        const bedPlantings = plantings.filter(item => item.bed_id === bed.id);
        return <View key={bed.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{bed.name}</Text>
              {bed.description ? <Text style={styles.body}>{bed.description}</Text> : null}
            </View>
            <View style={styles.smallActions}>
              <Pressable onPress={() => startEditBed(bed)}><Text style={styles.actionText}>Изменить</Text></Pressable>
              <Pressable onPress={() => confirmRemoveBed(bed)}><Text style={styles.deleteText}>Удалить</Text></Pressable>
            </View>
          </View>
          {bedPlantings.length ? bedPlantings.map(item => <View key={item.id} style={styles.plantingRow}>
            <View style={styles.flex}>
              <Text style={styles.plantingName}>{item.crop_name}{item.variety ? ` · ${item.variety}` : ''}</Text>
              <Text style={styles.helper}>{item.planting_method === 'transplant' ? 'Высадка' : item.planting_method === 'bulb' ? 'Посадка луковицы' : 'Посев'}: {item.planted_on}{item.quantity ? ` · ${item.quantity}` : ''}</Text>
              {item.notes ? <Text style={styles.helper}>{item.notes}</Text> : null}
            </View>
            <View style={styles.smallActions}>
              <Pressable onPress={() => startEditPlanting(item)}><Text style={styles.actionText}>Изменить</Text></Pressable>
              <Pressable onPress={() => confirmRemovePlanting(item)}><Text style={styles.deleteText}>Удалить</Text></Pressable>
            </View>
          </View>) : <Text style={styles.helper}>Посадок пока нет.</Text>}
        </View>;
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0' },
  content: { padding: 18, paddingTop: 28, paddingBottom: 36, gap: 13 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28' },
  subtitle: { color: '#71806D', lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: { backgroundColor: '#477A45', paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12 },
  primaryButtonText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  secondaryButton: { backgroundColor: '#E5EEDF', paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12 },
  secondaryButtonText: { color: '#365D34', fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.45 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: '#EEF1EA' },
  cancelText: { color: '#657260', fontWeight: '600' },
  form: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, borderColor: '#DDE8D8', borderWidth: 1, gap: 11 },
  formTitle: { color: '#314A31', fontSize: 17, fontWeight: '800' },
  field: { gap: 5 },
  label: { color: '#53664F', fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#DDE5D8', backgroundColor: '#FBFCFA', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#2D3E2C', fontSize: 14 },
  helper: { color: '#8A9585', fontSize: 11, lineHeight: 16 },
  error: { color: '#A33B32', backgroundColor: '#FCEDEA', padding: 10, borderRadius: 10 },
  sectionTitle: { color: '#314A31', fontSize: 18, fontWeight: '800', marginTop: 6 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 15, borderColor: '#E4EBE0', borderWidth: 1, gap: 11 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1, gap: 4 },
  cardTitle: { color: '#314A31', fontSize: 16, fontWeight: '800' },
  body: { color: '#71806D', fontSize: 13, lineHeight: 19 },
  smallActions: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  actionText: { color: '#477A45', fontSize: 11, fontWeight: '700' },
  deleteText: { color: '#B14C43', fontSize: 11, fontWeight: '700' },
  plantingRow: { borderTopWidth: 1, borderTopColor: '#EDF1E9', paddingTop: 10, flexDirection: 'row', gap: 8 },
  plantingName: { color: '#3D503A', fontSize: 14, fontWeight: '700' },
  catalogOptions: { maxHeight: 180, borderWidth: 1, borderColor: '#E4EBE0', borderRadius: 10, overflow: 'hidden' },
  catalogOption: { paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EDF1E9' },
  catalogOptionSelected: { backgroundColor: '#477A45' },
  catalogOptionText: { color: '#354535', fontSize: 13, fontWeight: '600' },
  catalogOptionTextSelected: { color: '#FFFFFF' },
  catalogCategory: { color: '#8A9585', fontSize: 11 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20, backgroundColor: '#EEF2EA' },
  chipSelected: { backgroundColor: '#477A45' },
  chipText: { color: '#52634D', fontSize: 12, fontWeight: '600' },
  chipTextSelected: { color: '#FFFFFF' }
});