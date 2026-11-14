import React, { useRef, useState } from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  EditorStats,
  FormatCommand,
  LekhaEditor,
  LekhaEditorRef,
  LekhaKeyboardAccessory,
  LekhaLivePreview,
  LekhaToolbar,
  ThemeMode,
} from 'rn-lekha';

const SAMPLE_DOCUMENT = `
<h1>Welcome to rn-lekha 🚀</h1>
<p>A touch-first, desktop-grade rich text editor designed specifically for React Native.</p>
<blockquote>"Simplicity is the ultimate sophistication." — Leonardo da Vinci</blockquote>
<h2>Key Features</h2>
<ul>
  <li>Instant active toolbar feedback under your fingers.</li>
  <li>Seamless dark mode with modern slate & zinc palettes.</li>
  <li>Markdown live shortcuts: type <code># </code>, <code>- </code>, or <code>&gt; </code>.</li>
  <li>Mobile keyboard accessory docking.</li>
  <li>Embedded hyperlinks and responsive media images.</li>
  <li>Built-in bi-directional Markdown serialization & Live Preview.</li>
</ul>
<p>Check out the <a href="https://github.com/ghost-n-steel/rn-lekha">GitHub Repository</a> for full documentation.</p>
<pre>const editor = ref.current;
const md = await editor.getMarkdown();</pre>
`;

type TabType = 'edit' | 'preview' | 'markdown';

export default function App() {
  const editorRef = useRef<LekhaEditorRef>(null);
  const [activeTab, setActiveTab] = useState<TabType>('edit');
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });
  const [activeCmds, setActiveCmds] = useState<FormatCommand[]>([]);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [isReadOnly, setIsReadOnly] = useState<boolean>(false);
  const [dockToKeyboard, setDockToKeyboard] = useState<boolean>(false);

  // HTML & Markdown states
  const [currentHtml, setCurrentHtml] = useState<string>(SAMPLE_DOCUMENT);
  const [currentMarkdown, setCurrentMarkdown] = useState<string>('');
  const [htmlModalVisible, setHtmlModalVisible] = useState<boolean>(false);

  const isDark = theme === 'dark';
  const bgColor = isDark ? '#09090b' : '#ffffff';
  const headerBg = isDark ? '#18181b' : '#f8fafc';
  const textColor = isDark ? '#f4f4f5' : '#09090b';
  const subtextColor = isDark ? '#a1a1aa' : '#64748b';
  const borderColor = isDark ? '#27272a' : '#e2e8f0';
  const activeColor = isDark ? '#4338ca' : '#6366f1';

  const handleApplyMarkdownToEditor = () => {
    if (editorRef.current) {
      editorRef.current.setMarkdown(currentMarkdown);
      setActiveTab('edit');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      {/* App Header */}
      <View style={[styles.header, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
        <View>
          <Text style={[styles.headerTitle, { color: textColor }]}>rn-lekha</Text>
          <Text style={[styles.headerSubtitle, { color: subtextColor }]}>Editor & Live Preview Showcase</Text>
        </View>

        {/* Theme Switcher */}
        <View style={styles.themeRow}>
          {(['light', 'dark'] as ThemeMode[]).map((mode) => (
            <TouchableOpacity
              key={mode}
              style={[
                styles.themeBtn,
                theme === mode && {
                  backgroundColor: activeColor,
                  borderColor: isDark ? '#818cf8' : '#4f46e5',
                },
                theme !== mode && { borderColor },
              ]}
              onPress={() => setTheme(mode)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: theme === mode ? '#ffffff' : subtextColor },
                ]}
              >
                {mode === 'light' ? '☀️ Light' : '🌙 Dark'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Mode Switcher Tabs: Write | Live Preview | Markdown */}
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
            ✏️ Editor
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabItem,
            activeTab === 'preview' && [styles.activeTabItem, { borderBottomColor: activeColor }],
          ]}
          onPress={() => setActiveTab('preview')}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'preview' ? activeColor : subtextColor, fontWeight: activeTab === 'preview' ? '800' : '600' },
            ]}
          >
            👁️ Live Preview
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabItem,
            activeTab === 'markdown' && [styles.activeTabItem, { borderBottomColor: activeColor }],
          ]}
          onPress={() => setActiveTab('markdown')}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'markdown' ? activeColor : subtextColor, fontWeight: activeTab === 'markdown' ? '800' : '600' },
            ]}
          >
            📝 Markdown
          </Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Ribbon */}
      <View style={[styles.controlBar, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
        <TouchableOpacity
          style={[styles.chipBtn, { borderColor }]}
          onPress={() => editorRef.current?.setContent(SAMPLE_DOCUMENT)}
        >
          <Text style={[styles.chipText, { color: textColor }]}>📄 Template</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chipBtn, { borderColor }]}
          onPress={() => setIsReadOnly(!isReadOnly)}
        >
          <Text style={[styles.chipText, { color: isReadOnly ? '#e11d48' : textColor }]}>
            {isReadOnly ? '🔒 Read-Only' : '✏️ Editable'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chipBtn, { borderColor }]}
          onPress={() => setDockToKeyboard(!dockToKeyboard)}
        >
          <Text style={[styles.chipText, { color: dockToKeyboard ? activeColor : textColor }]}>
            {dockToKeyboard ? '⌨️ Keyboard Dock' : '📌 Top Ribbon'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chipBtn, { borderColor }]}
          onPress={() => setHtmlModalVisible(true)}
        >
          <Text style={[styles.chipText, { color: textColor }]}>HTML</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chipBtn, { borderColor: '#fca5a5' }]}
          onPress={() => editorRef.current?.clear()}
        >
          <Text style={[styles.chipText, { color: '#dc2626' }]}>🗑️ Clear</Text>
        </TouchableOpacity>
      </View>

      {/* TAB 1: Editor View */}
      {activeTab === 'edit' && (
        <View style={styles.editorContainer}>
          {!dockToKeyboard && (
            <LekhaToolbar
              editorRef={editorRef}
              theme={theme}
            />
          )}

          <LekhaEditor
            ref={editorRef}
            theme={theme}
            readOnly={isReadOnly}
            initialContent={SAMPLE_DOCUMENT}
            placeholder="Type here or use markdown: # Heading, - List, > Quote..."
            onChangeHtml={(html) => setCurrentHtml(html)}
            onChangeMarkdown={(md) => setCurrentMarkdown(md)}
            onStatsChange={(newStats) => setStats(newStats)}
            onActiveCommandsChange={(cmds) => setActiveCmds(cmds)}
          />

          {dockToKeyboard && (
            <LekhaKeyboardAccessory
              editorRef={editorRef}
              theme={theme}
              alwaysVisible={true}
            />
          )}
        </View>
      )}

      {/* TAB 2: Clean Live Preview View */}
      {activeTab === 'preview' && (
        <View style={styles.previewContainer}>
          <View style={[styles.previewBanner, { backgroundColor: isDark ? '#1e1b4b' : '#eff6ff', borderColor: isDark ? '#312e81' : '#bfdbfe' }]}>
            <Text style={[styles.previewBannerText, { color: isDark ? '#c7d2fe' : '#1d4ed8' }]}>
              ✨ Live Preview rendered using &lt;LekhaLivePreview /&gt;
            </Text>
          </View>
          <LekhaLivePreview
            html={currentHtml}
            theme={theme}
          />
        </View>
      )}

      {/* TAB 3: Markdown View & Real-time Sync */}
      {activeTab === 'markdown' && (
        <View style={styles.markdownContainer}>
          <View style={[styles.markdownActionBar, { backgroundColor: headerBg, borderBottomColor: borderColor }]}>
            <Text style={[styles.markdownNotice, { color: subtextColor }]}>
              Edit raw Markdown below and sync it live to the editor:
            </Text>
            <TouchableOpacity
              style={[styles.applyBtn, { backgroundColor: '#10b981' }]}
              onPress={handleApplyMarkdownToEditor}
            >
              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12 }}>Sync to Editor</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1, padding: 16 }}>
            <TextInput
              style={{
                fontFamily: 'monospace',
                fontSize: 14,
                color: textColor,
                lineHeight: 22,
                minHeight: 250,
              }}
              multiline
              value={currentMarkdown}
              onChangeText={setCurrentMarkdown}
              placeholder="Write Markdown here..."
              placeholderTextColor={subtextColor}
            />
          </ScrollView>
        </View>
      )}

      {/* Live Metrics & Active Styles Footer */}
      <View style={[styles.footer, { backgroundColor: headerBg, borderTopColor: borderColor }]}>
        <Text style={[styles.statsText, { color: subtextColor }]}>
          {stats.words} words • {stats.chars} characters
        </Text>
        {activeCmds.length > 0 && activeTab === 'edit' && (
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
          <ScrollView style={{ padding: 16 }}>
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
  themeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  themeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '700',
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
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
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
  previewContainer: {
    flex: 1,
  },
  previewBanner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  previewBannerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  markdownContainer: {
    flex: 1,
  },
  markdownActionBar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  markdownNotice: {
    fontSize: 12,
    flex: 1,
  },
  applyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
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
