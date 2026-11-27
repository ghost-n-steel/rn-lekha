# rn-lekha

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Platforms](https://img.shields.io/badge/Platforms-iOS%20%7C%20Android%20%7C%20Web-green.svg)](#features)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A Notion-style cross-platform Rich Text Editor library for React Native (iOS, Android, and Web), powered by TipTap and `@10play/tentap-editor`.

Part of the **Ghost & Steel** open-source suite.

---

## Features

- **Unified Single-Row Toolbar (Web & Mobile)**: Bold, Italic, Underline, Inline Code, Checklist, Link, Headings (`Aa` → H1–H3), Strikethrough, Lists, Quote, Indent/Outdent, and rich block inserts.
- **Rich Blocks**: Syntax-highlighted Code Blocks (12 languages with language picker, copy button, and `✕` remove), Callouts, Collapsible Toggles, Web Bookmarks, and YouTube Video Cards.
- **Slash Commands & Smart Pickers**: `/` block menu (Web), `@Mentions`, and `[[WikiLinks]]` with customizable suggestion data and press handlers.
- **Built-in Dark Mode**: Clean Zinc & Indigo light/dark themes controlled via `isDark`.
- **Live Metrics**: Real-time word and character count bar (plus `onStatsChange` callback).

---

## Installation

```bash
npm install rn-lekha @10play/tentap-editor react-native-webview
# For React Native Web support:
npm install @10play/react-native-web-webview
```

---

## Quick Start

```tsx
import React, { useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { LekhaEditor } from 'rn-lekha';

export default function App() {
  const [isDark, setIsDark] = useState(false);

  return (
    <SafeAreaView style={styles.container}>
      <LekhaEditor
        isDark={isDark}
        placeholder="Start writing..."
        onStatsChange={(stats) => console.log(stats.words, stats.chars)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
```

---

## `LekhaEditor` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `isDark` | `boolean` | `false` | Toggle dark/light theme |
| `initialContent` | `string` | `'<p></p>'` | Initial HTML content |
| `placeholder` | `string` | Platform default | Custom empty editor placeholder |
| `mentions` | `MentionItem[]` | `DEFAULT_MENTIONS` | `@` mention picker items |
| `wikiLinks` | `WikiLinkItem[]` | `DEFAULT_WIKILINKS` | `[[` internal note link items |
| `showStatsBar` | `boolean` | `true` | Show word/character bar above editor |
| `autofocus` | `boolean` | `false` | Focus editor on mount |
| `onChange` | `() => void` | — | Fired when editor document updates |
| `onStatsChange` | `(stats: EditorStats) => void` | — | Fired when word/char count updates |
| `onMentionPress` | `(mention: { id: string; label?: string }) => void` | `Alert` | Custom press handler for mention chips |
| `onWikiLinkPress` | `(link: { title: string; pageId?: string }) => void` | `Alert` | Custom press handler for wiki-link chips |

---

## License

MIT
