import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDatabase } from '../src/garden/database';
import { clearDiagnosticLogs, listDiagnosticLogs, recordDiagnostic } from '../src/garden/repository';
import { useAppTheme } from '../src/garden/theme';

type Log = { id: number; area: string; message: string; created_at: string };
type AuditItem = { id: string; title: string; status: 'ok' | 'warning' | 'error'; detail: string };
type AuditResult = { checkedAt: string; items: AuditItem[]; counts: { ok: number; warning: number; error: number } };

function getErrorType(message: string) {
  const match = message.match(/^([A-Za-z][A-Za-z0-9]*(?:Error|Exception))\s*:/);
  return match?.[1] ?? 'Error';
}

function getErrorCode(message: string) {
  const match = message.match(/(?:Code:\s*|HTTP\s+)([A-Za-z0-9_-]{2,64})/i);
  return match?.[1] ?? null;
}

function getErrorStack(message: string) {
  const marker = '\nStack: ';
  const index = message.indexOf(marker);
  return index >= 0 ? message.slice(index + marker.length, index + marker.length + 2500) : null;
}

async function runLocalAudit(): Promise<AuditResult> {
  const items: AuditItem[] = [];
  const add = (id: string, title: string, status: AuditItem['status'], detail: string) =>
    items.push({ id, title, status, detail });

  let db: Awaited<ReturnType<typeof getDatabase>> | null = null;
  try {
    db = await getDatabase();
    const probe = await db.getFirstAsync<{ ok: number }>('SELECT 1 AS ok');
    add('db-open', 'Подключение к SQLite', probe?.ok === 1 ? 'ok' : 'error',
      probe?.ok === 1 ? 'База данных открывается и выполняет запросы.' : 'Контрольный запрос вернул неожиданный результат.');

    const integrity = await db.getAllAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    const integrityMessages = integrity.map(row => row.integrity_check).filter(Boolean);
    const integrityOk = integrityMessages.length === 1 && integrityMessages[0] === 'ok';
    add('db-integrity', 'Целостность SQLite', integrityOk ? 'ok' : 'error',
      integrityOk ? 'PRAGMA integrity_check вернул ok.' : integrityMessages.slice(0, 8).join('; ') || 'SQLite не вернула результат проверки.');

    const foreignKeys = await db.getAllAsync<{ table: string; rowid: number | null; parent: string; fkid: number }>('PRAGMA foreign_key_check');
    add('db-foreign-keys', 'Внешние ключи', foreignKeys.length === 0 ? 'ok' : 'error',
      foreignKeys.length === 0 ? 'Нарушений внешних ключей не найдено.' :
        'Найдено нарушений: ' + foreignKeys.length + '. Таблицы: ' + [...new Set(foreignKeys.map(row => row.table))].join(', '));

    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    add('db-schema-version', 'Версия схемы базы данных', version?.user_version === 8 ? 'ok' : 'warning',
      'SQLite user_version: ' + String(version?.user_version ?? 'не определена') + '; ожидаемая версия для текущей схемы: 8.');

    const expectedTables = [
      'beds', 'crops', 'crop_catalog', 'plantings', 'garden_task_completions',
      'app_settings', 'garden_notes', 'diagnostic_logs', 'garden_planner_tasks'
    ];
    const tableRows = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    const presentTables = new Set(tableRows.map(row => row.name));
    const missingTables = expectedTables.filter(name => !presentTables.has(name));
    add('db-tables', 'Структура таблиц', missingTables.length === 0 ? 'ok' : 'error',
      missingTables.length === 0 ? 'Все ' + expectedTables.length + ' обязательных таблиц найдены.' :
        'Отсутствуют таблицы: ' + missingTables.join(', '));

    const expectedColumns: Record<string, string[]> = {
      crop_catalog: ['temperature', 'diseases', 'pests', 'companions', 'rotation'],
      plantings: ['crop_catalog_id', 'planting_method'],
      garden_planner_tasks: ['id', 'source', 'task_date', 'status']
    };
    const missingColumns: string[] = [];
    for (const [table, columns] of Object.entries(expectedColumns)) {
      if (!presentTables.has(table)) {
        missingColumns.push(table + ' (таблица отсутствует)');
        continue;
      }
      const actual = await db.getAllAsync<{ name: string }>('PRAGMA table_info(' + table + ')');
      const names = new Set(actual.map(row => row.name));
      for (const column of columns) if (!names.has(column)) missingColumns.push(table + '.' + column);
    }
    add('db-columns', 'Структура полей', missingColumns.length === 0 ? 'ok' : 'error',
      missingColumns.length === 0 ? 'Ключевые поля актуальной схемы присутствуют.' :
        'Не найдены: ' + missingColumns.join(', '));

    const indexes = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type='index'");
    const requiredIndexes = ['idx_plantings_bed_id', 'idx_plantings_planted_on', 'idx_crop_catalog_category', 'idx_plantings_crop_catalog_id', 'idx_planner_date_status'];
    const missingIndexes = requiredIndexes.filter(name => !indexes.some(index => index.name === name));
    add('db-indexes', 'Индексы SQLite', missingIndexes.length === 0 ? 'ok' : 'warning',
      missingIndexes.length === 0 ? 'Ключевые индексы найдены.' : 'Отсутствуют: ' + missingIndexes.join(', '));

    const counts = await Promise.all(expectedTables.filter(name => presentTables.has(name)).map(async table => {
      const row = await db!.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM ' + table);
      return table + ': ' + String(row?.count ?? 0);
    }));
    add('db-record-counts', 'Сводка локальных данных', 'ok',
      'Количество записей без чтения их содержимого: ' + counts.join('; '));
  } catch (error) {
    add('db-audit-exception', 'Проверка базы данных', 'error',
      error instanceof Error ? error.name + ': ' + error.message : 'Неизвестная ошибка при проверке SQLite.');
    await recordDiagnostic('diagnostics.full_audit', error);
  }

  add('runtime-platform', 'Среда выполнения', 'ok',
    'Платформа: ' + Platform.OS + '; Android API/версия ОС: ' + String(Platform.Version) + '.');
  add('runtime-app', 'Сведения о приложении', 'ok',
    'Версия: ' + String(Constants.expoConfig?.version ?? 'не определена') +
    '; versionCode: ' + String(Constants.expoConfig?.android?.versionCode ?? 'не определён') + '.');

  const counts = {
    ok: items.filter(item => item.status === 'ok').length,
    warning: items.filter(item => item.status === 'warning').length,
    error: items.filter(item => item.status === 'error').length
  };
  return { checkedAt: new Date().toISOString(), items, counts };
}

export default function DiagnosticsScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [logs, setLogs] = useState<Log[]>([]);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setLogs(await listDiagnosticLogs());
      setAudit(await runLocalAudit());
      setLogs(await listDiagnosticLogs());
    } catch (error) {
      await recordDiagnostic('diagnostics.refresh', error);
      Alert.alert('Диагностика недоступна', 'Не удалось прочитать журнал или выполнить проверку. Попробуйте ещё раз.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const clear = () => Alert.alert('Очистить журнал?', 'Технические записи будут удалены. Результаты последней проверки останутся на экране до следующего запуска.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Очистить', style: 'destructive', onPress: async () => {
      try { await clearDiagnosticLogs(); await setLogs([]); }
      catch (error) { await recordDiagnostic('diagnostics.clear', error); Alert.alert('Ошибка', 'Не удалось очистить журнал.'); }
    } }
  ]);

  const exportReport = async () => {
    try {
      setExporting(true);
      const currentLogs = await listDiagnosticLogs();
      const currentAudit = audit ?? await runLocalAudit();
      const report = {
        format: 'my-ogorod-diagnostics',
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        app: { name: 'Мой огород', version: Constants.expoConfig?.version ?? 'unknown', versionCode: Constants.expoConfig?.android?.versionCode ?? null },
        runtime: { platform: Platform.OS, osVersion: Platform.Version },
        audit: currentAudit,
        events: currentLogs.map(log => ({
          area: log.area,
          errorType: getErrorType(log.message),
          errorCode: getErrorCode(log.message),
          stack: getErrorStack(log.message),
          // Do not export raw exception messages: they may contain user-entered values or SQL parameters.
          createdAt: log.created_at
        }))
      };
      const file = new File(Paths.cache, 'my-ogorod-diagnostics-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(report, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Отправить диагностический отчёт' });
      } else {
        Alert.alert('Отчёт создан', 'Файл сформирован в хранилище приложения, но системное меню отправки недоступно.');
      }
    } catch (error) {
      await recordDiagnostic('diagnostics.export', error);
      Alert.alert('Не удалось создать отчёт', error instanceof Error ? error.message : 'Попробуйте ещё раз.');
    } finally {
      setExporting(false);
    }
  };

  const statusColor = (status: AuditItem['status']) =>
    status === 'error' ? colors.danger : status === 'warning' ? colors.warning : colors.accent;

  return (
    <ScrollView style={[styles.page, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Диагностика и аудит</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Локальная проверка запускается при открытии этого раздела или вручную. Она не исправляет и не удаляет данные.
      </Text>

      <View style={[styles.summary, { backgroundColor: colors.surfaceAlt }]}>
        <Text style={[styles.summaryTitle, { color: colors.text }]}>Результаты последней проверки</Text>
        {loading || !audit ? <Text style={[styles.body, { color: colors.textSecondary }]}>Выполняем проверку…</Text> : <>
          <Text style={[styles.summaryCounts, { color: audit.counts.error ? colors.danger : colors.accent }]}>
            {audit.counts.error} ошибок · {audit.counts.warning} предупреждений · {audit.counts.ok} проверок без замечаний
          </Text>
          <Text style={[styles.date, { color: colors.muted }]}>{new Date(audit.checkedAt).toLocaleString('ru-RU')}</Text>
        </>}
      </View>

      {audit?.items.map(item => (
        <View key={item.id} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.itemHeader}>
            <View style={[styles.dot, { backgroundColor: statusColor(item.status) }]} />
            <Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text>
            <Text style={[styles.itemStatus, { color: statusColor(item.status) }]}>
              {item.status === 'error' ? 'ОШИБКА' : item.status === 'warning' ? 'ВНИМАНИЕ' : 'OK'}
            </Text>
          </View>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{item.detail}</Text>
        </View>
      ))}

      <Pressable disabled={loading} style={[styles.primary, { backgroundColor: colors.primary }, loading && styles.disabled]} onPress={() => void refresh()}>
        <Text style={[styles.primaryText, { color: colors.primaryText }]}>{loading ? 'Проверяем…' : 'Запустить полную проверку'}</Text>
      </Pressable>
      <Pressable disabled={loading || exporting} style={[styles.secondary, { backgroundColor: colors.surfaceAlt }, (loading || exporting) && styles.disabled]} onPress={() => void exportReport()}>
        <Text style={[styles.secondaryText, { color: colors.accent }]}>{exporting ? 'Формируем отчёт…' : 'Экспортировать отчёт'}</Text>
      </Pressable>
      <Text style={[styles.exportHint, { color: colors.muted }]}>
        В отчёт входят технические результаты и категории событий, но не содержимое грядок, заметок, посадок, резервных копий, пароли или токены. Проверка не заменяет серверную диагностику и внешний аудит исходного кода.
      </Text>

      <View style={styles.row}>
        <Text style={[styles.section, { color: colors.text }]}>Журнал ошибок ({logs.length})</Text>
        <Pressable onPress={clear}><Text style={[styles.clear, { color: colors.danger }]}>Очистить</Text></Pressable>
      </View>
      {logs.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Записей пока нет</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>Ошибки, зарегистрированные приложением, появятся здесь.</Text>
        </View>
      ) : logs.map(log => (
        <View key={log.id} style={[styles.log, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.logTitle, { color: colors.danger }]}>{log.area}</Text>
          <Text style={[styles.logBody, { color: colors.text }]}>{log.message}</Text>
          <Text style={[styles.date, { color: colors.muted }]}>{log.created_at}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) {
  return StyleSheet.create({
    page: { flex: 1 },
    content: { padding: 18, paddingTop: 22, paddingBottom: 35, gap: 12 },
    title: { fontSize: 26, fontWeight: '900' },
    subtitle: { fontSize: 12, lineHeight: 19 },
    summary: { padding: 15, borderRadius: 15, gap: 7 },
    summaryTitle: { fontWeight: '800', fontSize: 14 },
    summaryCounts: { fontWeight: '800', fontSize: 13 },
    item: { padding: 13, borderRadius: 13, borderWidth: 1, gap: 7 },
    itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    itemTitle: { flex: 1, fontSize: 13, fontWeight: '800' },
    itemStatus: { fontSize: 10, fontWeight: '900' },
    body: { fontSize: 12, lineHeight: 18 },
    date: { fontSize: 10 },
    primary: { padding: 13, borderRadius: 11, alignItems: 'center' },
    primaryText: { fontWeight: '800', fontSize: 13 },
    secondary: { padding: 13, borderRadius: 11, alignItems: 'center' },
    secondaryText: { fontWeight: '800', fontSize: 13 },
    exportHint: { fontSize: 10, lineHeight: 15 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    section: { fontSize: 16, fontWeight: '800' },
    clear: { fontSize: 12, fontWeight: '800' },
    empty: { padding: 18, borderRadius: 15, borderWidth: 1, gap: 6 },
    emptyTitle: { fontWeight: '800', fontSize: 13 },
    log: { padding: 13, borderRadius: 13, borderWidth: 1, gap: 5 },
    logTitle: { fontSize: 12, fontWeight: '800' },
    logBody: { fontSize: 11, lineHeight: 16 },
    disabled: { opacity: 0.5 }
  });
}
