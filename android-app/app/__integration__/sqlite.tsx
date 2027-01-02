import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { runSqliteRuntimeProbe } from '../../src/garden/sqliteRuntimeProbe';

type ScreenState =
  | { status: 'disabled' }
  | { status: 'running' }
  | { status: 'passed'; details: string }
  | { status: 'failed'; details: string };

export default function SqliteIntegrationRoute() {
  const [state, setState] = useState<ScreenState>({ status: 'running' });

  useEffect(() => {
    if (process.env.EXPO_PUBLIC_ENABLE_DB_INTEGRATION_TESTS !== '1') {
      setState({ status: 'disabled' });
      console.log('DB_INTEGRATION_RESULT:DISABLED');
      return;
    }

    let mounted = true;
    void runSqliteRuntimeProbe()
      .then(result => {
        const details = JSON.stringify(result);
        console.log(`DB_INTEGRATION_RESULT:PASS ${details}`);
        if (mounted) setState({ status: 'passed', details });
      })
      .catch(error => {
        const details = error instanceof Error ? error.stack ?? error.message : String(error);
        console.error(`DB_INTEGRATION_RESULT:FAIL ${details}`);
        if (mounted) setState({ status: 'failed', details });
      });

    return () => {
      mounted = false;
    };
  }, []);

  const title =
    state.status === 'running' ? 'Проверка SQLite…' :
    state.status === 'passed' ? 'Проверка пройдена' :
    state.status === 'failed' ? 'Проверка не пройдена' :
    'Интеграционный тест отключён';

  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#F1F5E9' }}>
      {state.status === 'running' ? <ActivityIndicator size="large" color="#315B3B" /> : null}
      <Text style={{ marginTop: 16, fontSize: 22, fontWeight: '700', color: '#203326' }}>{title}</Text>
      <Text selectable style={{ marginTop: 12, fontSize: 13, color: '#34483A' }}>
        {state.status === 'passed' || state.status === 'failed' ? state.details : ''}
      </Text>
    </View>
  );
}
