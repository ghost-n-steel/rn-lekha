import React, { useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  EditorStats,
  FormatCommand,
  LekhaEditor,
  LekhaEditorRef,
  LekhaToolbar,
  ThemeMode,
} from 'rn-lekha';
import { TenTapScreen } from './TenTapScreen';

type TabType = 'edit' | 'tentap';

export default function App() {
  const editorRef = useRef<LekhaEditorRef>(null);
  const [activeTab, setActiveTab] = useState<TabType>('tentap');
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });
  const [activeCmds, setActiveCmds] = useState<FormatCommand[]>([]);
  const [theme, setTheme] = useState<ThemeMode>('light');

  const [currentHtml, setCurrentHtml] = useState<string>('');
  const [currentMarkdown, setCurrentMarkdown] = useState<string>('');
  const [htmlModalVisible, setHtmlModalVisible] = useState<boolean>(false);
  const [isKeyboardUp, setIsKeyboardUp] = useState<boolean>(false);

  React.useEffect(() => {
    const showSub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setIsKeyboardUp(true));
    const hideSub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setIsKeyboardUp(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const isDark = theme === 'dark';
  const bgColor = isDark ? '#09090b' : '#ffffff';
  const headerBg = isDark ? '#18181b' : '#f8fafc';
  const textColor = isDark ? '#f4f4f5' : '#09090b';
  const subtextColor = isDark ? '#a1a1aa' : '#64748b';
  const borderColor = isDark ? '#27272a' : '#e2e8f0';
  const activeColor = isDark ? '#4338ca' : '#6366f1';

  const handleClear = () => {
    editorRef.current?.clear();
    setCurrentHtml('');
    setCurrentMarkdown('');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      {/* App Header */}
      <View style={[styles.header, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
        <View>
          <Text style={[styles.headerTitle, { color: textColor }]}>rn-lekha</Text>
          <Text style={[styles.headerSubtitle, { color: subtextColor }]}>Touch-first Rich Text Editor</Text>
        </View>

        {/* Theme Switcher */}
        <TouchableOpacity
          style={[
            styles.themeBtn,
            {
              borderColor,
              backgroundColor: isDark ? '#27272a' : '#f1f5f9',
            },
          ]}
          onPress={() => setTheme(isDark ? 'light' : 'dark')}
          activeOpacity={0.7}
        >
          <Text style={styles.themeBtnText}>
            {isDark ? '☀️' : '🌙'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Mode Switcher Tabs: Only Lekha and 10Tap (Bug 9 fix) */}
      <View style={[styles.tabBar, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
        <TouchableOpacity
          style={[
            styles.tabItem,
            activeTab === 'edit' && [styles.activeTabItem, { borderBottomColor: activeColor }],
          ]}
          onPress={() => setActiveTab('edit')}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'edit' ? activeColor : subtextColor, fontWeight: activeTab === 'edit' ? '800' : '600' },
            ]}
          >
            ✏️ Lekha
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabItem,
            activeTab === 'tentap' && [styles.activeTabItem, { borderBottomColor: activeColor }],
          ]}
          onPress={() => setActiveTab('tentap')}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'tentap' ? activeColor : subtextColor, fontWeight: activeTab === 'tentap' ? '800' : '600' },
            ]}
          >
            🔟 10Tap
          </Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Bar (Only on Lekha tab) */}
      {activeTab === 'edit' && (
        <View style={[styles.controlBar, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
          <TouchableOpacity
            style={[styles.chipBtn, { borderColor }]}
            onPress={() => setHtmlModalVisible(true)}
          >
            <Text style={[styles.chipText, { color: textColor }]}>View HTML</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.chipBtn, { borderColor: '#fca5a5' }]}
            onPress={handleClear}
          >
            <Text style={[styles.chipText, { color: '#dc2626' }]}>🗑️ Clear</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* TAB 1: rn-lekha Editor View */}
      <View style={[styles.editorContainer, { display: activeTab === 'edit' ? 'flex' : 'none' }]}>
        <LekhaToolbar
          editorRef={editorRef}
          theme={theme}
        />
        <LekhaEditor
          ref={editorRef}
          theme={theme}
          initialContent=""
          placeholder="Type here or use markdown: # Heading, - List, > Quote, / Blocks..."
          onChangeHtml={(html) => setCurrentHtml(html)}
          onChangeMarkdown={(md) => setCurrentMarkdown(md)}
          onStatsChange={(newStats) => setStats(newStats)}
          onActiveCommandsChange={(cmds) => setActiveCmds(cmds)}
        />
      </View>

      {/* TAB 2: 10Tap Editor View (Persisted across tab switches) */}
      <View style={{ flex: 1, display: activeTab === 'tentap' ? 'flex' : 'none' }}>
        <TenTapScreen isDark={isDark} />
      </View>

      {/* Live Metrics Footer (Lekha tab only) */}
      {!isKeyboardUp && activeTab === 'edit' && (
        <View style={[styles.footer, { backgroundColor: headerBg, borderTopColor: borderColor }]}>
          <Text style={[styles.statsText, { color: subtextColor }]}>
            {stats.words} words • {stats.chars} characters
          </Text>
          {activeCmds.length > 0 && (
            <View style={styles.activePills}>
              {activeCmds.map((cmd) => (
                <View key={cmd} style={[styles.activePill, { backgroundColor: isDark ? '#312e81' : '#e0e7ff' }]}>
                  <Text style={[styles.activePillText, { color: isDark ? '#c7d2fe' : '#4338ca' }]}>
                    {cmd}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* HTML Output Modal */}
      <Modal
        visible={htmlModalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setHtmlModalVisible(false)}
      >
        <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
          <View style={[styles.header, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
            <Text style={[styles.headerTitle, { color: textColor }]}>Generated HTML Output</Text>
            <TouchableOpacity
              style={[styles.themeBtn, { backgroundColor: activeColor, borderColor: isDark ? '#818cf8' : '#4f46e5' }]}
              onPress={() => setHtmlModalVisible(false)}
            >
              <Text style={{ color: '#ffffff', fontWeight: '700' }}>Done</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
            <Text style={{ fontFamily: 'monospace', fontSize: 13, color: textColor, lineHeight: 20 }}>
              {currentHtml || 'No content yet.'}
            </Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  themeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  themeBtnText: {
    fontSize: 18,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabItem: {
    borderBottomWidth: 2,
  },
  tabText: {
    fontSize: 13,
  },
  controlBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  editorContainer: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statsText: {
    fontSize: 12,
    fontWeight: '600',
  },
  activePills: {
    flexDirection: 'row',
    gap: 4,
  },
  activePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activePillText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
