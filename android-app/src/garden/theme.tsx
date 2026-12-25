import React, { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { readAppSetting, saveAppSetting, recordDiagnostic } from './repository';

export type ThemeMode = 'system' | 'light' | 'dark';
export type AppLanguage = 'ru' | 'en';

const translations = {
  ru: {
    home: 'Главная', garden: 'Огород', calendar: 'Календарь', diary: 'Дневник', more: 'Ещё',
    reference: 'Справочник растений', weather: 'Погода', settings: 'Настройки',
    diagnostics: 'Диагностика', planner: 'Планировщик задач',
    language: 'Язык приложения', russian: 'Русский', english: 'English',
    profile: 'Профиль', appearance: 'Оформление', system: 'Как в системе',
    light: 'Светлая', dark: 'Тёмная', save: 'Сохранить', saved: 'Сохранено',
    backup: 'Резервная копия', update: 'Обновление приложения'
  },
  en: {
    home: 'Home', garden: 'Garden', calendar: 'Calendar', diary: 'Diary', more: 'More',
    reference: 'Plant reference', weather: 'Weather', settings: 'Settings',
    diagnostics: 'Diagnostics', planner: 'Task planner',
    language: 'App language', russian: 'Русский', english: 'English',
    profile: 'Profile', appearance: 'Appearance', system: 'System default',
    light: 'Light', dark: 'Dark', save: 'Save', saved: 'Saved',
    backup: 'Backup', update: 'App updates'
  }
} as const;

const palettes = {
  light: {
    background: '#F4F7F0', surface: '#FFFFFF', surfaceAlt: '#E8F0E3',
    text: '#263A28', textSecondary: '#71806D', muted: '#879282',
    border: '#E4EBE0', input: '#FBFCFA', inputBorder: '#DDE5D8',
    primary: '#477A45', primaryText: '#FFFFFF', accent: '#365D34',
    danger: '#B14C43', warning: '#A16A37', subtle: '#EAF1E5',
    divider: '#EFF2EC'
  },
  dark: {
    background: '#151C16', surface: '#202A21', surfaceAlt: '#29382B',
    text: '#E7EFE3', textSecondary: '#B2C0AC', muted: '#9AA895',
    border: '#39483A', input: '#1B251C', inputBorder: '#465646',
    primary: '#78A970', primaryText: '#142015', accent: '#A9D19F',
    danger: '#E18B80', warning: '#D7A66F', subtle: '#2A3A2C',
    divider: '#344235'
  }
};

type Palette = typeof palettes.light;
type TranslationKey = keyof typeof translations.ru;
type ThemeContextValue = {
  mode: ThemeMode;
  isDark: boolean;
  colors: Palette;
  setMode: (mode: ThemeMode) => void;
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (key: TranslationKey) => string;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [language, setLanguageState] = useState<AppLanguage>('ru');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      readAppSetting('theme_mode', 'system'),
      readAppSetting('app_language', 'ru')
    ])
      .then(([savedMode, savedLanguage]) => {
        if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') setModeState(savedMode);
        if (savedLanguage === 'ru' || savedLanguage === 'en') setLanguageState(savedLanguage);
      })
      .catch(error => void recordDiagnostic('preferences.load', error))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    saveAppSetting('theme_mode', mode).catch(error => void recordDiagnostic('theme.save', error));
  }, [loaded, mode]);

  useEffect(() => {
    if (!loaded) return;
    saveAppSetting('app_language', language).catch(error => void recordDiagnostic('language.save', error));
  }, [loaded, language]);

  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    isDark,
    colors: isDark ? palettes.dark : palettes.light,
    setMode: setModeState,
    language,
    setLanguage: setLanguageState,
    t: (key: TranslationKey) => translations[language][key]
  }), [mode, isDark, language]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme must be used inside ThemeProvider');
  return value;
}
