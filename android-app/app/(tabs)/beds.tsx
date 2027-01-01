import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listBeds, listPlantings, listCropCatalog, removeBed, removePlanting, saveBed, savePlanting, recordDiagnostic } from '../../src/garden/repository';
import type { Bed, CropCatalogItem, Planting } from '../../src/garden/types';
import { refreshGardenRemindersFromDatabase } from '../../src/garden/notificationService';
import { useAppTheme } from '../../src/garden/theme';

const today = () => { const date = new Date(); const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0'); return `${year}-${month}-${day}`; };

export default function BedsScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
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
      <Text style={[styles.label,{color:colors.textSecondary}]}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} style={[styles.input,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} />
      {extra ? <Text style={[styles.helper,{color:colors.muted}]}>{extra}</Text> : null}
    </View>
  );

  return (
    <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[styles.title,{color:colors.text}]}>Мои грядки</Text>
      <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Сохраняйте грядки и посадки — данные останутся на этом устройстве.</Text>

      {error ? <Text style={[styles.error,{color:colors.danger,backgroundColor:colors.surfaceAlt}]}>{error}</Text> : null}
      {loading ? <Text style={[styles.helper,{color:colors.muted}]}>Загружаем данные…</Text> : null}

      <View style={styles.actions}>
        <Pressable style={[styles.primaryButton,{backgroundColor:colors.primary}]} onPress={() => { resetBedForm(); setShowBedForm(true); }}>
          <Text style={[styles.primaryButtonText,{color:colors.primaryText}]}>＋ Добавить грядку</Text>
        </Pressable>
        <Pressable style={[styles.secondaryButton, !beds.length && styles.disabled]} disabled={!beds.length} onPress={() => { resetPlantingForm(); setSelectedBedId(selectedBedId ?? beds[0]?.id ?? null); setShowPlantingForm(true); }}>
          <Text style={[styles.secondaryButtonText,{color:colors.accent}]}>＋ Добавить посадку</Text>
        </Pressable>
      </View>

      {showBedForm ? <View style={[styles.form,{backgroundColor:colors.surface,borderColor:colors.border}]}>
        <Text style={[styles.formTitle,{color:colors.text}]}>{editingBedId ? 'Изменить грядку' : 'Новая грядка'}</Text>
        {field('Название *', bedName, setBedName, 'Например, Грядка № 1')}
        {field('Описание', bedDescription, setBedDescription, 'Например, у забора, солнечная')}
        <View style={styles.actions}>
          <Pressable style={[styles.primaryButton,{backgroundColor:colors.primary}]} onPress={() => void submitBed()}><Text style={[styles.primaryButtonText,{color:colors.primaryText}]}>Сохранить</Text></Pressable>
          <Pressable style={[styles.cancelButton,{backgroundColor:colors.surfaceAlt}]} onPress={resetBedForm}><Text style={[styles.cancelText,{color:colors.textSecondary}]}>Отмена</Text></Pressable>
        </View>
      </View> : null}

      {showPlantingForm ? <View style={[styles.form,{backgroundColor:colors.surface,borderColor:colors.border}]}>
        <Text style={[styles.formTitle,{color:colors.text}]}>{editingPlantingId ? 'Изменить посадку' : 'Новая посадка'}</Text>
        <Text style={[styles.label,{color:colors.textSecondary}]}>Грядка *</Text>
        <View style={styles.chips}>
          {beds.map(bed => <Pressable key={bed.id} onPress={() => setSelectedBedId(bed.id)} style={[styles.chip, selectedBedId === bed.id && styles.chipSelected]}>
            <Text style={[styles.chipText, selectedBedId === bed.id && styles.chipTextSelected]}>{bed.name}</Text>
          </Pressable>)}
        </View>
        <View style={styles.field}>
          <Text style={[styles.label,{color:colors.textSecondary}]}>Культура из справочника *</Text>
          <TextInput value={catalogSearch} onChangeText={setCatalogSearch} placeholder="Найти: томат, огурец, морковь..." placeholderTextColor={colors.muted} style={[styles.input,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]} />
          <ScrollView
            style={[styles.catalogOptions,{backgroundColor:colors.surface,borderColor:colors.border}]}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            {catalog.filter(item => item.name.toLocaleLowerCase('ru-RU').includes(catalogSearch.trim().toLocaleLowerCase('ru-RU'))).map(item =>
              <Pressable key={item.id} onPress={() => { setSelectedCropCatalogId(item.id); setCropName(item.name); }} style={[styles.catalogOption, selectedCropCatalogId === item.id && styles.catalogOptionSelected]}>
                <Text style={[styles.catalogOptionText, selectedCropCatalogId === item.id && styles.catalogOptionTextSelected]}>{item.name}</Text>
                <Text style={[styles.catalogCategory, selectedCropCatalogId === item.id && styles.catalogOptionTextSelected]}>{item.category}</Text>
              </Pressable>
            )}
          </ScrollView>
          {selectedCropCatalogId ? <Text style={[styles.helper,{color:colors.muted}]}>Выбрано: {catalog.find(item => item.id === selectedCropCatalogId)?.name}. Характеристики будут связаны с посадкой.</Text> : <Text style={[styles.helper,{color:colors.muted}]}>Выберите культуру из списка выше.</Text>}
        </View>
        {field('Сорт', variety, setVariety, 'Название сорта (необязательно)')}
        {field('Дата события *', plantedOn, setPlantedOn, '2027-05-15', 'Формат: ГГГГ-ММ-ДД')}
        <Text style={[styles.label,{color:colors.textSecondary}]}>Что именно произошло?</Text>
        <View style={styles.chips}>
          {([{ value: 'sowing', label: 'Посев семян' }, { value: 'transplant', label: 'Высадка рассады' }, { value: 'bulb', label: 'Посадка луковицы' }] as const).map(option => <Pressable key={option.value} onPress={() => setPlantingMethod(option.value)} style={[styles.chip, plantingMethod === option.value && styles.chipSelected]}><Text style={[styles.chipText, plantingMethod === option.value && styles.chipTextSelected]}>{option.label}</Text></Pressable>)}
        </View>
        <Text style={[styles.helper,{color:colors.muted}]}>Это важно для расчёта сроков урожая: дата высадки рассады отличается от даты посева.</Text>
        {field('Количество', quantity, setQuantity, 'Например, 6 кустов или 2 ряда')}
        {field('Заметка', notes, setNotes, 'Дополнительная информация')}
        <View style={styles.actions}>
          <Pressable style={[styles.primaryButton,{backgroundColor:colors.primary}]} onPress={() => void submitPlanting()}><Text style={[styles.primaryButtonText,{color:colors.primaryText}]}>Сохранить</Text></Pressable>
          <Pressable style={[styles.cancelButton,{backgroundColor:colors.surfaceAlt}]} onPress={resetPlantingForm}><Text style={[styles.cancelText,{color:colors.textSecondary}]}>Отмена</Text></Pressable>
        </View>
      </View> : null}

      <Text style={[styles.sectionTitle,{color:colors.text}]}>Список грядок</Text>
      {!loading && beds.length === 0 ? <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>Пока грядок нет</Text><Text style={[styles.body,{color:colors.textSecondary}]}>Добавьте первую грядку — затем можно будет указать, что на ней посажено.</Text></View> : null}

      {beds.map(bed => {
        const bedPlantings = plantings.filter(item => item.bed_id === bed.id);
        return <View key={bed.id} style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <View style={styles.cardHeader}>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle,{color:colors.text}]}>{bed.name}</Text>
              {bed.description ? <Text style={[styles.body,{color:colors.textSecondary}]}>{bed.description}</Text> : null}
            </View>
            <View style={styles.smallActions}>
              <Pressable onPress={() => startEditBed(bed)}><Text style={[styles.actionText,{color:colors.accent}]}>Изменить</Text></Pressable>
              <Pressable onPress={() => confirmRemoveBed(bed)}><Text style={[styles.deleteText,{color:colors.danger}]}>Удалить</Text></Pressable>
            </View>
          </View>
          {bedPlantings.length ? bedPlantings.map(item => <View key={item.id} style={styles.plantingRow}>
            <View style={styles.flex}>
              <Text style={[styles.plantingName,{color:colors.text}]}>{item.crop_name}{item.variety ? ` · ${item.variety}` : ''}</Text>
              <Text style={[styles.helper,{color:colors.muted}]}>{item.planting_method === 'transplant' ? 'Высадка' : item.planting_method === 'bulb' ? 'Посадка луковицы' : 'Посев'}: {item.planted_on}{item.quantity ? ` · ${item.quantity}` : ''}</Text>
              {item.notes ? <Text style={[styles.helper,{color:colors.muted}]}>{item.notes}</Text> : null}
            </View>
            <View style={styles.smallActions}>
              <Pressable onPress={() => startEditPlanting(item)}><Text style={[styles.actionText,{color:colors.accent}]}>Изменить</Text></Pressable>
              <Pressable onPress={() => confirmRemovePlanting(item)}><Text style={[styles.deleteText,{color:colors.danger}]}>Удалить</Text></Pressable>
            </View>
          </View>) : <Text style={[styles.helper,{color:colors.muted}]}>Посадок пока нет.</Text>}
        </View>;
      })}
    </ScrollView>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) { return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingTop: 28, paddingBottom: 36, gap: 13 },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  subtitle: { color: colors.textSecondary, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: { backgroundColor: colors.primary, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12 },
  primaryButtonText: { color: colors.primaryText, fontWeight: '700', fontSize: 13 },
  secondaryButton: { backgroundColor: colors.surfaceAlt, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12 },
  secondaryButtonText: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.45 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.surfaceAlt },
  cancelText: { color: colors.textSecondary, fontWeight: '600' },
  form: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderColor: colors.inputBorder, borderWidth: 1, gap: 11 },
  formTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  field: { gap: 5 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.input, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontSize: 14 },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  error: { color: colors.danger, backgroundColor: colors.subtle, padding: 10, borderRadius: 10 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 6 },
  card: { backgroundColor: colors.surface, borderRadius: 17, padding: 15, borderColor: colors.border, borderWidth: 1, gap: 11 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1, gap: 4 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  body: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  smallActions: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  actionText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  deleteText: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  plantingRow: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 10, flexDirection: 'row', gap: 8 },
  plantingName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  catalogOptions: { maxHeight: 180, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  catalogOption: { paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.divider },
  catalogOptionSelected: { backgroundColor: colors.primary },
  catalogOptionText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  catalogOptionTextSelected: { color: colors.primaryText },
  catalogCategory: { color: colors.muted, fontSize: 11 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surfaceAlt },
  chipSelected: { backgroundColor: colors.primary },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextSelected: { color: colors.primaryText }
}); }