import { useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface LekhaThemeColors {
  background: string;
  text: string;
  placeholder: string;
  border: string;
  toolbarBg: string;
  buttonBg: string;
  buttonBorder: string;
  buttonText: string;
  activeButtonBg: string;
  activeButtonBorder: string;
  activeButtonText: string;
  divider: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  activeBadgeBg: string;
  activeBadgeBorder: string;
  activeBadgeText: string;
  blockquoteBg: string;
  blockquoteBorder: string;
  blockquoteText: string;
  codeBg: string;
  codeBorder: string;
  codeText: string;
}

export const lightTheme: LekhaThemeColors = {
  background: '#ffffff',
  text: '#18181b',
  placeholder: '#a1a1aa',
  border: '#e2e8f0',
  toolbarBg: '#f8fafc',
  buttonBg: '#ffffff',
  buttonBorder: '#cbd5e1',
  buttonText: '#334155',
  activeButtonBg: '#e0e7ff',
  activeButtonBorder: '#6366f1',
  activeButtonText: '#4338ca',
  divider: '#cbd5e1',
  badgeBg: '#f1f5f9',
  badgeBorder: '#cbd5e1',
  badgeText: '#475569',
  activeBadgeBg: '#e0e7ff',
  activeBadgeBorder: '#6366f1',
  activeBadgeText: '#4338ca',
  blockquoteBg: '#f5f3ff',
  blockquoteBorder: '#6366f1',
  blockquoteText: '#4338ca',
  codeBg: '#f4f4f5',
  codeBorder: '#e4e4e7',
  codeText: '#be185d',
};

export const darkTheme: LekhaThemeColors = {
  background: '#09090b',
  text: '#f4f4f5',
  placeholder: '#71717a',
  border: '#27272a',
  toolbarBg: '#18181b',
  buttonBg: '#27272a',
  buttonBorder: '#3f3f46',
  buttonText: '#d4d4d8',
  activeButtonBg: '#4338ca',
  activeButtonBorder: '#818cf8',
  activeButtonText: '#ffffff',
  divider: '#3f3f46',
  badgeBg: '#27272a',
  badgeBorder: '#3f3f46',
  badgeText: '#a1a1aa',
  activeBadgeBg: '#4338ca',
  activeBadgeBorder: '#818cf8',
  activeBadgeText: '#ffffff',
  blockquoteBg: '#1e1b4b',
  blockquoteBorder: '#818cf8',
  blockquoteText: '#c7d2fe',
  codeBg: '#18181b',
  codeBorder: '#27272a',
  codeText: '#fb7185',
};

export function resolveThemeColors(mode: ThemeMode = 'light', systemScheme?: 'light' | 'dark' | null): { colors: LekhaThemeColors; isDark: boolean } {
  const isDark = mode === 'dark' || (mode === 'auto' && systemScheme === 'dark');
  return {
    colors: isDark ? darkTheme : lightTheme,
    isDark,
  };
}

export function useLekhaTheme(mode: ThemeMode = 'light'): { colors: LekhaThemeColors; isDark: boolean } {
  const systemScheme = useColorScheme();
  return resolveThemeColors(mode, systemScheme);
}
