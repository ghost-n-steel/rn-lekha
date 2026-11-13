# @ghost-n-steel/rn-lekha ??

A lightweight, high-performance, cross-platform Rich Text Editor for React Native (iOS, Android, and Web) with desktop-grade formatting and touch-first mobile ribbon.

Part of the **Ghost & Steel** open-source suite.

---

## ?? Features

- ?? **Mobile Touch-First**: Pinned formatting ribbon designed specifically for thumbs and soft keyboards.
- ?? **Rich Typography**: Full support for Headings (`H1`, `H2`, `H3`), Body (`Text`), Bold, Italic, Underline, and Strikethrough.
- ?? **Structured Blocks**: Bulleted lists, numbered lists, blockquotes, and inline/block code fences.
- ?? **Android Selection Preservation**: Zero focus loss or dropped text selections when interacting with native ribbon buttons.
- ? **Zero-Lag Typing**: Fast, native-backed HTML canvas powered by `react-native-webview`.
- ?? **Real-time Metrics**: Live word and character counting callbacks with microsecond latency.
- ??? **Declarative & Imperative**: Control via reactive props or imperative `ref` methods (`format`, `undo`, `redo`, `setContent`, `clear`).

---

## ?? Installation

```bash
npm install @ghost-n-steel/rn-lekha react-native-webview
# or
yarn add @ghost-n-steel/rn-lekha react-native-webview
# or
npx expo install @ghost-n-steel/rn-lekha react-native-webview
```

---

## ?? Quick Start

```tsx
import React, { useRef, useState } from 'react';
import { SafeAreaView, StyleSheet, View, Text } from 'react-native';
import { LekhaEditor, LekhaToolbar, LekhaEditorRef, EditorStats } from '@ghost-n-steel/rn-lekha';

export default function DocumentScreen() {
  const editorRef = useRef<LekhaEditorRef>(null);
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });

  return (
    <SafeAreaView style={styles.container}>
      {/* Top formatting ribbon */}
      <LekhaToolbar editorRef={editorRef} />

      {/* Rich Editor Canvas */}
      <LekhaEditor
        ref={editorRef}
        placeholder="Start capturing your ideas..."
        initialContent="<h1>Welcome to Lekha</h1><p>Type smoothly on mobile.</p>"
        onChangeHtml={(html) => console.log('Updated HTML:', html)}
        onStatsChange={(newStats) => setStats(newStats)}
      />

      {/* Live Stats Footer */}
      <View style={styles.footer}>
        <Text style={styles.statsText}>
          {stats.words} words � {stats.chars} characters
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  footer: { padding: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  statsText: { fontSize: 12, color: '#64748b' }
});
```

---

## ?? API Reference

### `<LekhaEditor />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `initialContent` | `string` | `''` | Initial HTML document rendered on mount. |
| `placeholder` | `string` | `'Start typing...'` | Empty state placeholder message. |
| `onChangeHtml` | `(html: string) => void` | `undefined` | Callback fired whenever document HTML updates. |
| `onStatsChange` | `(stats: EditorStats) => void` | `undefined` | Callback delivering real-time word and character counts. |
| `customCss` | `string` | `''` | Custom CSS injected into the HTML document. |
| `readOnly` | `boolean` | `false` | Disables user editing. |
| `style` | `ViewStyle` | `undefined` | Custom container styling. |

### Imperative `LekhaEditorRef` Methods

Access via `ref.current`:

```ts
editorRef.current?.format('bold');
editorRef.current?.format('h1');
editorRef.current?.undo();
editorRef.current?.redo();
editorRef.current?.setContent('<p>New content</p>');
editorRef.current?.clear();
editorRef.current?.focus();
editorRef.current?.blur();
```

---

## ??? Maintenance & Roadmap (Ghost & Steel)

`@ghost-n-steel/rn-lekha` is maintained by **Ghost & Steel** as part of its long-term open-source initiative.

- [x] **v1.0**: Core rich text engine, touch ribbon, selection preservation, live statistics.
- [ ] **v2.0**: Collaborative editing (CRDT / Yjs), image upload adapters, markdown export pipeline.

---

## ?? License

MIT � [Ghost & Steel](https://github.com/ghost-n-steel)
