# rn-lekha

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Platforms](https://img.shields.io/badge/Platforms-iOS%20%7C%20Android%20%7C%20Web-green.svg)](#features)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/ghost-n-steel/rn-lekha/pulls)

A lightweight, high-performance, cross-platform Rich Text Editor for React Native (iOS, Android, and Web) with desktop-grade formatting, active state ribbon feedback, dark mode, keyboard docking, hyperlink/media support, live markdown shortcuts, and a dedicated Live Preview component.

Part of the **Ghost & Steel** open-source suite.

---

## Features

- **Active State Highlighting**: The formatting ribbon automatically highlights active styles under the cursor (Bold, Italic, Headings, Lists, Quotes, Code, Links) in real time.
- **Built-in Dark Mode**: First-class support for `'light'`, `'dark'`, and `'auto'` (system-following) themes with sleek Zinc & Indigo palettes.
- **Markdown Typing Shortcuts**: Type `# `, `## `, `### `, `- `, `* `, `1. `, `> `, or ```` ``` ```` directly in the editor to instantly convert into rich blocks on the fly.
- **Bi-directional Markdown Engine**: Native, zero-dependency `getMarkdown()`, `setMarkdown()`, and `onChangeMarkdown` to easily sync documents with backend markdown databases.
- **Clean Live Preview**: `<LekhaLivePreview />` renders beautiful, theme-aware read-only views of HTML or Markdown documents anywhere in your app.
- **Hyperlinks & Media**: Tap the ribbon or call imperative methods to insert hyperlinks and responsive embedded images with built-in modal dialogs.
- **Mobile Keyboard Accessory**: Dock the toolbar directly above the software keyboard using `<LekhaKeyboardAccessory />` or the `dockToKeyboard` prop.
- **Android & iOS Selection Preservation**: Zero focus loss or dropped text selections when interacting with native ribbon buttons.
- **Zero-Lag Typing**: Fast, native-backed HTML canvas powered by `react-native-webview`.
- **Real-time Metrics**: Live word and character counting callbacks with microsecond latency.

---

## Installation

```bash
npm install rn-lekha react-native-webview
# or
yarn add rn-lekha react-native-webview
# or
npx expo install rn-lekha react-native-webview
```

---

## Quick Start

```tsx
import React, { useRef, useState } from 'react';
import { SafeAreaView, StyleSheet, View, Text } from 'react-native';
import { LekhaEditor, LekhaToolbar, LekhaEditorRef, EditorStats, ThemeMode } from 'rn-lekha';

export default function DocumentScreen() {
  const editorRef = useRef<LekhaEditorRef>(null);
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });
  const [theme, setTheme] = useState<ThemeMode>('auto');

  return (
    <SafeAreaView style={styles.container}>
      {/* Top formatting ribbon with automatic active state highlighting */}
      <LekhaToolbar editorRef={editorRef} theme={theme} />

      {/* Rich Editor Canvas */}
      <LekhaEditor
        ref={editorRef}
        theme={theme}
        placeholder="Start capturing your ideas (or type # for headings)..."
        initialContent="<h1>Welcome to rn-lekha</h1><p>Type smoothly on mobile.</p>"
        onChangeHtml={(html) => console.log('Updated HTML:', html)}
        onChangeMarkdown={(md) => console.log('Updated Markdown:', md)}
        onStatsChange={(newStats) => setStats(newStats)}
      />

      {/* Live Stats Footer */}
      <View style={styles.footer}>
        <Text style={styles.statsText}>
          {stats.words} words • {stats.chars} characters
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

## Live Preview Component

Render clean read-only documents with theme support:

```tsx
import { LekhaLivePreview } from 'rn-lekha';

// Using HTML
<LekhaLivePreview html="<h1>Hello World</h1><p>Rich text preview</p>" theme="dark" />

// Or using Markdown directly
<LekhaLivePreview markdown="# Hello World\n- Bullet list\n> Blockquote" theme="light" />
```

---

## Working with Markdown

`rn-lekha` includes bi-directional Markdown converters and live shortcuts:

```tsx
// Export document as Markdown string
const markdown = await editorRef.current?.getMarkdown();

// Load document from Markdown string
editorRef.current?.setMarkdown('# New Document\n- Bullet item\n> A quote');

// Standalone conversion helpers
import { htmlToMarkdown, markdownToHtml } from 'rn-lekha';
const md = htmlToMarkdown('<h2>Hello</h2>');
const html = markdownToHtml('**Bold text**');
```

---

## Keyboard Accessory Docking

Dock the toolbar directly above the mobile software keyboard:

```tsx
import { LekhaEditor, LekhaKeyboardAccessory, LekhaEditorRef } from 'rn-lekha';

export default function Screen() {
  const editorRef = useRef<LekhaEditorRef>(null);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <LekhaEditor ref={editorRef} placeholder="Tap here to write..." />
      {/* Automatically appears above the iOS / Android soft keyboard */}
      <LekhaKeyboardAccessory editorRef={editorRef} />
    </SafeAreaView>
  );
}
```

---

## Try the Example App

An interactive Expo demo with Editor, Live Preview, and Markdown tabs is included in the [`example`](./example) folder:

```bash
cd example
npx expo start -c
```

---

## API Reference

### `<LekhaEditor />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `initialContent` | `string` | `''` | Initial HTML document rendered on mount. |
| `initialMarkdown` | `string` | `undefined` | Initial markdown content (alternative to initialContent). |
| `placeholder` | `string` | `'Start typing...'` | Empty state placeholder message. |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'light'` | Color scheme preset. `'auto'` matches system appearance. |
| `onChangeHtml` | `(html: string) => void` | `undefined` | Callback fired whenever document HTML updates. |
| `onChangeMarkdown` | `(markdown: string) => void` | `undefined` | Callback fired with live markdown on every change. |
| `onStatsChange` | `(stats: EditorStats) => void` | `undefined` | Callback delivering real-time word and character counts. |
| `onActiveCommandsChange` | `(commands: FormatCommand[]) => void` | `undefined` | Callback fired when active styles under cursor change. |
| `customCss` | `string` | `''` | Custom CSS injected into the HTML document. |
| `readOnly` | `boolean` | `false` | Disables user editing. |
| `preview` | `boolean` | `false` | Read-only preview mode. |
| `style` | `ViewStyle` | `undefined` | Custom container styling. |

### `<LekhaLivePreview />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `html` | `string` | `undefined` | HTML document content to render. |
| `markdown` | `string` | `undefined` | Markdown text to parse and render. |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'light'` | Color scheme preset. |
| `customCss` | `string` | `''` | Custom CSS injected into the preview. |
| `style` | `ViewStyle` | `undefined` | Custom wrapper styling. |

### `<LekhaToolbar />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `editorRef` | `React.RefObject<LekhaEditorRef>` | Required | Reference to the `LekhaEditor`. |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'light'` | Color scheme preset. |
| `actions` | `FormatCommand[]` | All | Optional subset of action buttons to display. |
| `activeCommands` | `FormatCommand[]` | Auto | Override active states manually (defaults to auto-subscription). |
| `dockToKeyboard` | `boolean` | `false` | Wrap in `KeyboardAvoidingView` to dock above keyboard. |
| `onPressLink` | `() => void` | `undefined` | Custom hyperlink press handler (defaults to built-in dialog modal). |
| `onPressImage` | `() => void` | `undefined` | Custom image press handler (defaults to built-in dialog modal). |
| `style` | `ViewStyle` | `undefined` | Custom toolbar container styling. |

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
editorRef.current?.insertLink('https://github.com', 'GitHub');
editorRef.current?.insertImage('https://example.com/photo.png', 'Caption');
const html = await editorRef.current?.getHtml();
const text = await editorRef.current?.getText();
const markdown = await editorRef.current?.getMarkdown();
editorRef.current?.setMarkdown('## Hello World');
editorRef.current?.getActiveCommands(); // ['bold', 'h1', 'link']
editorRef.current?.subscribeActiveCommands((commands) => console.log(commands));
```

---

## License

MIT © [Ghost & Steel](https://github.com/ghost-n-steel)
