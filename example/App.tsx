import React, { useMemo, useState } from 'react';
import {
  Image,
  NativeModules,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TurboModuleRegistry,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LekhaEditor, type ThemeMode } from 'rn-lekha';

const LEKHA_ICON = require('./assets/rn-lekha-icon.png');

function readSafeTopInset(): number {
  if (Platform.OS === 'web') return 0;
  try {
    const mod =
      TurboModuleRegistry?.get?.('RNCSafeAreaContext') ??
      (NativeModules as Record<string, any> | undefined)?.RNCSafeAreaContext;
    const top = mod?.getConstants?.()?.initialWindowMetrics?.insets?.top;
    if (typeof top === 'number' && Number.isFinite(top) && top > 0) {
      return top;
    }
  } catch {}
  return Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 44;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');

  const isDark = theme === 'dark';
  const bgColor = isDark ? '#09090b' : '#ffffff';
  const textColor = isDark ? '#f4f4f5' : '#09090b';
  const borderColor = isDark ? '#27272a' : '#e2e8f0';

  const topInset = useMemo(() => readSafeTopInset(), []);

  const compactHeaderLeft = (
    <View style={styles.brandRow}>
      <Image source={LEKHA_ICON} style={styles.brandIcon} resizeMode="cover" />
      <Text style={[styles.headerTitle, { color: textColor }]} numberOfLines={1}>
        rn-lekha
      </Text>
      <TouchableOpacity
        testID="demo-theme-toggle"
        style={[
          styles.themeBtn,
          {
            borderColor,
            backgroundColor: isDark ? '#27272a' : '#f8fafc',
          },
        ]}
        onPress={() => setTheme(isDark ? 'light' : 'dark')}
        activeOpacity={0.7}
        accessibilityLabel="Toggle color theme"
      >
        <View
          style={[
            styles.themeDot,
            { backgroundColor: isDark ? '#818cf8' : '#09090b' },
          ]}
        />
        <Text style={[styles.themeBtnText, { color: textColor }]}>
          {isDark ? 'Light' : 'Dark'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: bgColor, paddingTop: topInset },
      ]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LekhaEditor isDark={isDark} headerLeft={compactHeaderLeft} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  brandIcon: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    marginLeft: 2,
  },
  themeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  themeBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
