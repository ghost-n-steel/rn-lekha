<p align="center">
  <img src="docs/hero-banner.svg" alt="rn-lekha animated hero banner" width="100%" />
</p>

<p align="center">
  <strong>A Notion-style, cross-platform Rich Text Editor library for React Native (iOS, Android &amp; Web)</strong><br />
  Powered by <a href="https://tiptap.dev/">TipTap</a> &amp; <a href="https://github.com/10play/10tap-editor">@10play/tentap-editor</a> · Built by <strong>Ghost &amp; Steel</strong>
</p>

<p align="center">
  <a href="https://github.com/ghost-n-steel/rn-lekha/blob/dev/package.json">
    <img src="https://img.shields.io/badge/version-2.0.0-6366f1?style=flat-square&logo=semanticrelease&logoColor=white" alt="Version 2.0.0" />
  </a>
  <a href="https://www.typescriptlang.org/">
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  </a>
  <img src="https://img.shields.io/badge/Platforms-iOS%20%7C%20Android%20%7C%20Web-10b981?style=flat-square&logo=react&logoColor=white" alt="Platforms: iOS | Android | Web" />
  <img src="https://img.shields.io/badge/Expo-Compatible-1C1E24?style=flat-square&logo=expo&logoColor=white" alt="Expo Compatible" />
  <a href="https://github.com/10play/10tap-editor">
    <img src="https://img.shields.io/badge/Powered%20by-10Tap%20%2B%20TipTap-4f46e5?style=flat-square" alt="Powered by 10Tap and TipTap" />
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square" alt="License: MIT" />
  </a>
</p>

<p align="center">
  <a href="#interactive-demo">Interactive Demo</a> •
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#triggers--shortcuts">Triggers</a> •
  <a href="#api-reference">API Reference</a> •
  <a href="#example-app--development">Example App</a>
</p>

---

## Interactive Demo

> **Inline `/`, `@`, and `#` / `[[` Notion-style dropdowns** anchor directly beneath your caret with an inline `Type to search` ghost hint, blue `#3b82f6` active selection border, side description tooltip, keyboard navigation, and a clickable `Close menu / esc` footer.

<p align="center">
  <img src="docs/triggers-demo.svg" alt="Animated walkthrough of / Slash Commands, @ Mentions, and # Link Note / Page dropdowns" width="100%" />
</p>

### Live Editor Previews (Adaptive Light & Dark Themes)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/preview-slash-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/preview-slash-light.png" />
    <img src="docs/preview-slash-light.png" alt="rn-lekha Notion-style inline slash command menu preview" width="88%" />
  </picture>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <strong><code>@</code> Mention Member (Dark Mode)</strong><br /><br />
      <img src="docs/preview-mention-dark.png" alt="Inline Mention Member dropdown in Dark mode" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong><code>#</code> / <code>[[</code> Link Note / Page (Light Mode)</strong><br /><br />
      <img src="docs/preview-wikilink-light.png" alt="Inline Link Note / Page dropdown in Light mode" width="100%" />
    </td>
  </tr>
</table>

---

## Features

| Capability | Highlights |
| :--- | :--- |
| **Notion-Style Inline Menus** | Anchored floating dropdowns for **`/`** (block commands), **`@`** (member mentions), and **`#` / `[[`** (internal note/page links) with live filtering, `↑`/`↓`/`Enter`/`Esc` keyboard control, and `Close menu` footer. |
| **Unified Single-Row Toolbar** | Consistent toolbar shared across iOS, Android, and Web: Undo, Redo, Bold, Italic, Underline, Inline Code, Checklist, Link, expandable `Aa` Heading bar (`H1`–`H3`), Strikethrough, Bullet/Ordered Lists, Quote, Indent/Outdent, plus quick inserts for Code Block, Callout, Toggle, Bookmark, YouTube, `@`, and `#`. |
| **Rich Custom TipTap Blocks** | Syntax-highlighted **Code Blocks** (12 languages via `lowlight`, selector dropdown, Copy button, `Shift+Enter` newline, `✕` remove), **Callouts**, collapsible **Toggle Accordions**, **Web Bookmarks**, and **YouTube Video Cards**. |
| **Theme-Adaptive UI** | Crisp Zinc & Indigo Dark/Light palette toggled via a single `isDark` prop, dynamically updating both editor CSS (`getLekhaThemeCss`) and inline trigger menus. |
| **Live Document Metrics** | Real-time word and character counter bar above the editor plus the `onStatsChange` callback. |
| **Customizable Data & Actions** | Pass custom `mentions`, `wikiLinks`, `placeholder`, `onMentionPress`, and `onWikiLinkPress` handlers cleanly from React Native or Web. |

---

## Installation

### Peer Requirements

| Dependency | Supported Version | Notes |
| :--- | :--- | :--- |
| `react` | `>= 18.0.0` | Compatible with React 18 & 19 |
| `react-native` | `>= 0.70.0` | Supports New & Old Architecture |
| `@10play/tentap-editor` | `^1.1.0` | Core bridge & keyboard avoiding toolbar |
| `react-native-webview` | `>= 11.0.0` | Native iOS & Android WebView runtime |
| `@10play/react-native-web-webview` | `^0.0.3` | Required only if targeting React Native Web |

### Expo (Recommended)

```bash
npm install rn-lekha
npx expo install @10play/tentap-editor react-native-webview

# Optional: add React Native Web support
npm install @10play/react-native-web-webview
```

### Bare React Native

```bash
npm install rn-lekha @10play/tentap-editor react-native-webview
cd ios && pod install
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
        placeholder="Type '/' for commands, '@' to mention, or '#' to link pages..."
        onStatsChange={(stats) => console.log(stats.words, stats.chars)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
```

<details>
<summary><strong>Full-Featured Example (Dark Mode Toggle, Custom Mentions, WikiLinks & Callbacks)</strong></summary>

```tsx
import React, { useState } from 'react';
import { Alert, Button, SafeAreaView, StyleSheet, View } from 'react-native';
import {
  LekhaEditor,
  type EditorStats,
  type MentionItem,
  type WikiLinkItem,
} from 'rn-lekha';

const TEAM_MENTIONS: MentionItem[] = [
  { id: 'u1', name: 'Aarav Sharma', role: 'Engineering', initials: 'AS' },
  { id: 'u2', name: 'Maya Patel', role: 'Design Lead', initials: 'MP' },
];

const WORKSPACE_PAGES: WikiLinkItem[] = [
  { id: 'p1', title: 'Q4 Product Spec', category: 'Product', pageId: 'q4-spec' },
  { id: 'p2', title: 'API Architecture', category: 'Engineering', pageId: 'api-arch' },
];

export default function NotesScreen() {
  const [isDark, setIsDark] = useState(true);
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: isDark ? '#09090b' : '#ffffff' }]}>
      <View style={styles.header}>
        <Button
          title={isDark ? 'Switch to Light' : 'Switch to Dark'}
          onPress={() => setIsDark((prev) => !prev)}
        />
      </View>

      <LekhaEditor
        isDark={isDark}
        initialContent="<h1>Project Notes</h1><p>Try typing /, @, or # below.</p>"
        mentions={TEAM_MENTIONS}
        wikiLinks={WORKSPACE_PAGES}
        showStatsBar
        autofocus
        onStatsChange={setStats}
        onMentionPress={(m) => Alert.alert('Mentioned', `@${m.label || m.id}`)}
        onWikiLinkPress={(link) => Alert.alert('Navigate to Page', link.pageId || link.title)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { padding: 8, alignItems: 'flex-end' },
});
```

</details>

---

## Triggers & Shortcuts

| Trigger | Action | Behavior |
| :--- | :--- | :--- |
| **`/`** | Block Slash Menu | Opens grouped inline menu (`Basic blocks`, `Blocks`, `Media`) with `Type to search` hint and side tooltip. |
| **`@`** | Mention Member | Opens inline member picker (`Mention member`); filters by name or role; inserts interactive `@Name` chip. |
| **`#`** or **`[[`** | Link Note / Page | Opens inline page picker (`Link note / page`); filters by title or category; inserts `# Title` chip. |
| **`# `** *(with space)* | Markdown H1 | Dismisses inline page picker immediately and converts `# ` into a `Heading 1`. |
| **`ArrowUp` / `ArrowDown`** | Navigate Menu | Moves active `#3b82f6` highlight row and updates description tooltip. |
| **`Enter`** | Select Item | Removes trigger text atomically and inserts the selected block, mention, or wiki-link chip. |
| **`Escape`** / **Outside Click** | Dismiss Menu | Closes menu cleanly (leaving typed text intact) or click `Close menu / esc`. |
| **`Shift + Enter`** | Code Newline | Inserts a clean line break inside Syntax-Highlighted Code Blocks. |

<details>
<summary><strong>Supported Languages in Code Block (12 Languages via Lowlight)</strong></summary>

`TypeScript` · `JavaScript` · `Python` · `HTML` · `CSS` · `JSON` · `SQL` · `Bash` · `Rust` · `Go` · `C++` · `Markdown`

</details>

---

## API Reference

### `<LekhaEditor />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `isDark` | `boolean` | `false` | Toggles Dark (`#09090b`) and Light (`#ffffff`) editor, toolbar, modal, and dropdown themes. |
| `initialContent` | `string` | `'<p></p>'` | Initial HTML content loaded into the TipTap document. |
| `placeholder` | `string` | Platform default | Custom empty editor placeholder (`"Type \"/\" for commands..."` on Web, `"Start writing..."` on Mobile). |
| `mentions` | `MentionItem[]` | `DEFAULT_MENTIONS` | Suggestions rendered in the `@` inline dropdown and `@` toolbar picker. |
| `wikiLinks` | `WikiLinkItem[]` | `DEFAULT_WIKILINKS` | Suggestions rendered in the `#` / `[[` inline dropdown and `#` toolbar picker. |
| `showStatsBar` | `boolean` | `true` | Displays the live word & character count bar above the editor. |
| `autofocus` | `boolean` | `false` | Focuses the editor automatically when mounted. |
| `onChange` | `() => void` | — | Callback fired whenever document content changes. |
| `onStatsChange` | `(stats: EditorStats) => void` | — | Callback fired with updated `{ words, chars }` metrics. |
| `onMentionPress` | `(mention: { id: string; label?: string }) => void` | `Alert` | Custom press handler when a user taps a rendered `@mention` chip. |
| `onWikiLinkPress` | `(link: { title: string; pageId?: string }) => void` | `Alert` | Custom press handler when a user taps a rendered `#page` wiki-link chip. |

### TypeScript Types & Utility Exports

<details>
<summary><strong>Exported Types, Constants & Helpers (<code>rn-lekha</code>)</strong></summary>

```ts
import {
  LekhaEditor,
  getLekhaThemeCss,
  DEFAULT_MENTIONS,
  DEFAULT_WIKILINKS,
  CODE_LANGUAGES,
  type LekhaEditorProps,
  type EditorStats,
  type MentionItem,
  type WikiLinkItem,
  type SlashItem,
  type ThemeMode,
} from 'rn-lekha';

export interface EditorStats {
  words: number;
  chars: number;
}

export interface MentionItem {
  id: string;
  name: string;
  role: string;
  initials: string;
}

export interface WikiLinkItem {
  id: string;
  title: string;
  category: string;
  pageId: string;
}
```

</details>

---

## Architecture

```mermaid
flowchart LR
  App["React Native / Expo App"] -->|"Props (isDark, mentions, wikiLinks)"| Lekha["LekhaEditor.tsx"]
  Lekha -->|"CSS & Suggestions (injectCSS / injectJS)"| Bridge["@10play/tentap-editor Bridge"]
  Bridge <-->|"postMessage Events"| Runtime["AdvancedEditor.tsx (TipTap WebView)"]
  Runtime -->|"Inline Popups"| Triggers["/ Blocks · @ Mention · # Page"]
  Runtime -->|"Custom NodeViews"| Blocks["CodeBlock · Callout · Toggle · Bookmark · YouTube"]
```

```text
rn-lekha/
├── src/
│   ├── LekhaEditor.tsx      # Public RN editor component, toolbar, embeds & host bridge
│   ├── lekhaTheme.ts        # Theme-adaptive CSS engine + default mention/wiki data
│   ├── editorHtml.js        # Pre-bundled single-file TipTap web runtime
│   ├── types.ts             # Public TypeScript interfaces
│   └── index.ts             # Package entry exports
├── example/
│   ├── App.tsx              # Branded Expo demo app with Light/Dark switcher
│   └── editor-web/
│       └── AdvancedEditor.tsx # TipTap extensions, NodeViews & inline trigger UI
└── docs/                    # Animated SVGs & verified browser screenshots
```

---

## Example App & Development

Run the included Expo demo app or rebuild the TipTap editor bundle after customizing `example/editor-web/AdvancedEditor.tsx`:

```bash
# 1. Install root & example dependencies
npm install
npm --prefix example install

# 2. Rebuild TipTap web bundle -> updates src/editorHtml.js
npm --prefix example run editor:build

# 3. Compile TypeScript library -> outputs lib/
npm run build

# 4. Launch the Expo demo app (Web / iOS / Android)
npm --prefix example run web
```

---

## License

MIT © [Ghost & Steel](https://github.com/ghost-n-steel/rn-lekha)
