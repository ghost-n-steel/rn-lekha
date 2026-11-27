import React, { useState } from 'react';
import {
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LekhaEditor, type ThemeMode } from 'rn-lekha';

const LEKHA_ICON = require('./assets/rn-lekha-icon.png');

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');

  const isDark = theme === 'dark';
  const bgColor = isDark ? '#09090b' : '#ffffff';
  const headerBg = isDark ? '#18181b' : '#f8fafc';
  const textColor = isDark ? '#f4f4f5' : '#09090b';
  const subtextColor = isDark ? '#a1a1aa' : '#64748b';
  const borderColor = isDark ? '#27272a' : '#e2e8f0';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      <View style={[styles.header, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
        <View style={styles.brandRow}>
          <Image source={LEKHA_ICON} style={styles.brandIcon} resizeMode="cover" />
          <View>
            <Text style={[styles.headerTitle, { color: textColor }]}>rn-lekha</Text>
            <Text style={[styles.headerSubtitle, { color: subtextColor }]}>
              Rich Text Editor
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.themeBtn,
            {
              borderColor,
              backgroundColor: isDark ? '#27272a' : '#ffffff',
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

      <View style={styles.editorArea}>
        <LekhaEditor isDark={isDark} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  brandIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  themeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  themeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  editorArea: {
    flex: 1,
  },
});
