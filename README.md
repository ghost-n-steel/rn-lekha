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
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square" alt="License: MIT" />
  </a>
</p>

<p align="center">
  <a href="#preview">Preview</a> •
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#documentation">Documentation</a> •
  <a href="#export-import--smart-paste">Export &amp; Import</a> •
  <a href="#platform-notes">Platform Notes</a>
</p>

---

## Preview

<p align="center">
  <img src="docs/triggers-demo.svg" alt="rn-lekha animated workflow covering slash commands, mentions, wiki-links, export dropdown, and smart paste" width="100%" />
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Light Mode &amp; Keyboard Export Dropdown</strong><br /><br />
      <img src="docs/preview-light.png" alt="rn-lekha Light Mode with compact top bar, formatting toolbar, code block, bottom-right stats badge, and Export Format dropdown" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>Dark Mode &amp; Adaptive Rich Blocks</strong><br /><br />
      <img src="docs/preview-dark.png" alt="rn-lekha Dark Mode with callout, checklist, mention chips, wiki-link chips, syntax-highlighted TypeScript, and bottom-right stats badge" width="100%" />
    </td>
  </tr>
</table>

<details>
<summary><strong>Inline Popups Preview (<code>/</code> Slash, <code>@</code> Mention, <code>#</code> / <code>[[</code> WikiLink)</strong></summary>

<br />

<table>
  <tr>
    <td align="center" width="33.3%">
      <strong><code>/</code> Slash Menu</strong><br /><br />
      <img src="docs/preview-slash-light.png" alt="Slash command popup" width="100%" />
    </td>
    <td align="center" width="33.3%">
      <strong><code>@</code> Mention Picker</strong><br /><br />
      <img src="docs/preview-mention-dark.png" alt="Mention dropdown" width="100%" />
    </td>
    <td align="center" width="33.3%">
      <strong><code>#</code> / <code>[[</code> Page Linker</strong><br /><br />
      <img src="docs/preview-wikilink-light.png" alt="WikiLink dropdown" width="100%" />
    </td>
  </tr>
</table>

</details>

---

## Features

- **Compact Single-Line Chrome & Maximized Canvas**: Clean top action bar (`headerLeft` + `Copy`, `Import`, `Export ▾`), slim top formatting toolbar by default (`toolbarPosition?: 'top' | 'bottom' | 'hidden'`), and a non-blocking **bottom-right floating word & character counter** that stays pinned while scrolling.
- **Notion-Style Inline Triggers**: Type **`/`** for block commands, **`@`** for member mentions, **`#`** or **`[[`** for internal page links, and **`# `** (with space) to turn a line into `Heading 1`.
- **Keyboard-Navigable Export Dropdown**: Anchored directly beneath `Export ▾` with **`PDF`**, **`TipTap JSON`**, **`Markdown`**, **`HTML`**, and **`Plain Text`** — supports `↑`/`↓`/`Home`/`End`/`Enter`/`Esc` keyboard navigation & scrolling on Web and crisp native touch/Share sheets on iOS & Android.
- **1-Click Multi-Format Import**: Opens computer storage directly on Web (`<input type="file">`) or native pickers (`onImportRequest` / built-in quick paste fallback) on Mobile for **`.docx`** (via `mammoth`), **Markdown** (`.md`), **TipTap JSON** (`.json`), **HTML** (`.html`), and **Plain Text** (`.txt`) with automatic format detection.
- **Smart Clipboard Paste**: Automatically detects pasted **Markdown** (headings, task checklists, callouts, toggles, tables, wiki-links), **unfenced source code** across **12 languages** with `lowlight` syntax highlighting, **TipTap JSON**, and **rich HTML**.
- **Directional Hover Tooltips (Web) & Native Touch Ergonomics (Mobile)**: Web toolbar & header controls display viewport-aware tooltips (`below` or `above`), while mobile omits unnecessary desktop hover/shortcut UI clutter.
- **Rich Custom TipTap Blocks**: Syntax-highlighted **Code Blocks** (`lowlight`), **Callouts**, collapsible **Toggle Accordions**, **Web Bookmarks**, and **YouTube Video Cards** synced dynamically via [`getLekhaThemeCss`](src/lekhaTheme.ts).

---

## Installation

### Peer Dependencies

| Package | Version | Purpose |
| :--- | :--- | :--- |
| `react` | `>= 18.0.0` | React runtime (18 & 19 supported) |
| `react-native` | `>= 0.70.0` | Native & Web core components |
| `@10play/tentap-editor` | `^1.1.0` | TipTap WebView bridge |
| `react-native-webview` | `>= 11.0.0` | Native iOS & Android WebView container |
| `@10play/react-native-web-webview` | `^0.0.3` | Required only when targeting Expo / React Native Web |

### Expo (Recommended)

```bash
npm install rn-lekha
npx expo install @10play/tentap-editor react-native-webview

# Add only if targeting Web:
npm install @10play/react-native-web-webview
```

### Direct GitHub Install (Prebuilt `lib/` Shipped)

```bash
# Works seamlessly with bun, npm, pnpm, or yarn (prebuilt JS, .d.ts & icons tracked in lib/)
bun install github:ghost-n-steel/rn-lekha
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
        documentTitle="Engineering Spec"
        placeholder="Type '/' for commands, '@' to mention, or '#' to link pages..."
        onHtmlChange={(html) => console.log('Debounced HTML updated:', html.length)}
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

## Documentation

### `<LekhaEditor />` Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `isDark` | `boolean` | `false` | Toggles Dark (`#09090b`) and Light (`#ffffff`) editor, toolbar, dropdown, and block styles. |
| `initialContent` | `string` | `'<p></p>'` | Initial HTML content loaded on mount (does not trigger `onHtmlChange`). |
| `placeholder` | `string` | Platform default | Custom empty editor placeholder (`Type "/" for commands...` on Web, `Start writing...` on Mobile). |
| `headerLeft` | `ReactNode` | — | Optional left-side brand badge or custom controls rendered on the same single line as `Copy`, `Import`, and `Export ▾`. |
| `toolbarPosition` | `'top' \| 'bottom' \| 'hidden'` | `'top'` | Places the formatting toolbar above the editor, below it, or hides it completely. |
| `showStatsBar` | `boolean` | `true` | Displays the floating word & character counter badge anchored at the bottom-right corner. |
| `showExportImport` | `boolean` | `true` | Shows built-in **Copy**, **Import**, and **Export ▾** buttons in the compact top bar. |
| `documentTitle` | `string` | `'lekha-document'` | Base filename for `.pdf` / `.json` / `.md` / `.html` / `.txt` exports and PDF/HTML document title. |
| `exportFormats` | `LekhaDocumentFormat[]` | `['pdf', 'json', 'markdown', 'html', 'text']` | Configures which formats appear inside the Export dropdown. |
| `mentions` | `MentionItem[]` | `DEFAULT_MENTIONS` | Suggestions rendered in the `@` inline popup and `@` toolbar picker. |
| `wikiLinks` | `WikiLinkItem[]` | `DEFAULT_WIKILINKS` | Suggestions rendered in `#` / `[[` inline links and `#` toolbar picker. |
| `autofocus` | `boolean` | `false` | Automatically focuses the editor when mounted. |
| `onChange` | `() => void` | — | Fired on every editor transaction after user interaction. |
| `onHtmlChange` | `(html: string) => void` | — | Debounced (`150ms`) HTML update callback, suppressed on initial mount. |
| `onStatsChange` | `(stats: EditorStats) => void` | — | Fired with `{ words, chars }` whenever document counts update. |
| `onExport` | `(payload: LekhaExportPayload) => void \| Promise<void>` | Download / Share | Intercepts exports from the Export dropdown to upload or write custom storage instead of downloading/sharing. |
| `onImport` | `(result: LekhaImportedResult) => void` | — | Fired after a file or payload is imported via UI or `ref.importDocument`. |
| `onImportRequest` | `() => Promise<LekhaImportRequestResult \| null \| void>` | Web picker / Mobile paste sheet | Custom picker hook triggered when pressing **Import** (ideal for `expo-document-picker` on iOS/Android). |
| `onMentionPress` | `(mention: { id: string; label?: string }) => void` | `Alert` | Custom press handler when tapping a rendered `@mention` chip. |
| `onWikiLinkPress` | `(link: { title: string; pageId?: string }) => void` | `Alert` | Custom press handler when tapping a rendered `#wiki` chip. |

### `LekhaEditorRef` Imperative API

Attach `ref={editorRef}` to `<LekhaEditor ref={editorRef} />`:

| Method | Signature | Description |
| :--- | :--- | :--- |
| `getHTML` | `() => Promise<string>` | Reads current editor HTML. |
| `getJSON` | `() => Promise<Record<string, any>>` | Reads ProseMirror / TipTap JSON AST. |
| `getText` | `() => Promise<string>` | Reads clean plain text. |
| `getMarkdown` | `() => Promise<string>` | Serializes current document to GFM Markdown. |
| `exportDocument` | `(format?: LekhaDocumentFormat, options?: { title?: string; standaloneHtml?: boolean }) => Promise<LekhaExportPayload>` | Generates export payload (including `binaryContent` / `base64` for PDF). |
| `importDocument` | `(input: string \| ArrayBuffer \| Uint8Array \| Record<string, any>, options?: LekhaImportOptions) => Promise<LekhaImportedResult>` | Parses and replaces/inserts `.docx`, Markdown, HTML, TipTap JSON, or Plain Text. |
| `setContent` | `(content: string \| Record<string, any>, options?: { emitChange?: boolean }) => void` | Replaces full document content programmatically. |
| `insertContent` | `(content: string \| Record<string, any>) => void` | Inserts content at the current selection. |
| `clear` | `(options?: { emitChange?: boolean }) => void` | Clears the document to `<p></p>`. |
| `openExportModal` | `(defaultFormat?: LekhaDocumentFormat) => void` | Opens the anchored Export dropdown (highlighting `defaultFormat` if supplied). |
| `openImportModal` | `() => void` | Triggers the built-in Import flow. |
| `focus` / `blur` | `(pos?: 'start' \| 'end' \| 'all' \| number \| boolean \| null) => void` | Controls editor focus. |

### Triggers & Keyboard Shortcuts

| Trigger / Key | Action | Behavior |
| :--- | :--- | :--- |
| **`/`** | Block Slash Menu | Opens grouped block menu (`Basic blocks`, `Blocks`, `Media`) with `Type to search` ghost hint & side tooltip. |
| **`@`** | Mention Member | Filters members by name or role and inserts an interactive `@Name` chip. |
| **`#`** / **`[[`** | Link Note / Page | Filters workspace pages by title or category and inserts a `# Title` chip. |
| **`# `** *(with space)* | Heading 1 Shortcut | Converts `# ` immediately into an `<h1>` heading. |
| **`↑` / `↓` / `Enter` / `Esc`** | Menu & Dropdown Control | Navigates both inline slash/mention popups and the header **Export Format** dropdown cleanly via keyboard. |
| **`Shift + Enter`** | Code Block Newline | Inserts a clean line break inside Syntax-Highlighted Code Blocks. |

<details>
<summary><strong>Supported Code Block Languages (12 Languages via Lowlight)</strong></summary>

`TypeScript` · `JavaScript` · `Python` · `HTML` · `CSS` · `JSON` · `SQL` · `Bash` · `Rust` · `Go` · `C++` · `Markdown`

</details>

---

## Export, Import & Smart Paste

`rn-lekha` runs pure-JS serializers powered by **`markdown-it`**, **`turndown`**, **`turndown-plugin-gfm`**, **`node-html-parser`**, **`html-to-text`**, **`front-matter`**, **`mammoth`** (`.docx` import), and **`pdf-lib`** (multi-page `.pdf` generation) — verified across Node, Android Hermes, iOS, and Expo Web.

```tsx
import React, { useRef } from 'react';
import {
  LekhaEditor,
  markdownToHtml,
  htmlToMarkdown,
  parseImportedDocumentAsync,
  buildExportPayloadAsync,
  type LekhaEditorRef,
} from 'rn-lekha';

// Programmatic multi-format import & export
export async function roundtripExample(editorRef: React.RefObject<LekhaEditorRef | null>) {
  await editorRef.current?.importDocument('# Roadmap\n\n- [x] Ship **PDF & DOCX**', {
    format: 'auto', // auto | docx | markdown | html | json | text
    mode: 'replace', // replace | insert
  });

  const pdfPayload = await editorRef.current?.exportDocument('pdf', { title: 'Roadmap' });
  // pdfPayload => { format, filename, mimeType, content (data URI), binaryContent (Uint8Array), base64, stats }
}

// Standalone conversion helpers also run outside React (Node, workers, storage sync):
const html = markdownToHtml('> [!INFO]\n> Written by @Alex Rivera in [[Design System & Tokens]]');
const md = htmlToMarkdown(html);
```

### Hook Native File Picking on iOS & Android (`expo-document-picker`)

```tsx
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

<LekhaEditor
  onImportRequest={async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return null;
    const asset = res.assets[0];
    const isDocx = asset.name?.toLowerCase().endsWith('.docx');
    const content = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: isDocx ? FileSystem.EncodingType.Base64 : FileSystem.EncodingType.UTF8,
    });
    return { filename: asset.name, content };
  }}
/>
```

---

## Platform Notes

- **Web**: Supports direct `<input type="file">` storage upload, `ClipboardItem` rich HTML + Markdown copying, directional toolbar/header hover tooltips, and full keyboard navigation (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Escape`) inside both inline trigger menus and the Export dropdown.
- **iOS & Android (Hermes)**: Uses `pdf-lib/cjs/index.js` and dual `{ arrayBuffer, buffer }` `mammoth` handling for full Hermes compatibility; suppresses desktop-only hover tooltips and keyboard shortcut footers to keep mobile touch bars fast and uncluttered; falls back to an inline Paste/Quick Import sheet when `onImportRequest` is omitted.
- **Custom Header Consolidation**: Pass compact brand UI or theme switches into `headerLeft` so your app header shares the exact same `38px` row as `Copy`, `Import`, and `Export ▾`, maximizing editor viewport height on phones and tablets.

---

## Architecture & Development

```mermaid
flowchart LR
  App["React Native / Expo App"] -->|"headerLeft, isDark, toolbarPosition, onHtmlChange"| Lekha["LekhaEditor.tsx"]
  Lekha <-->|"DOCX / PDF / MD / HTML / JSON / Text"| Serializers["serializers.ts"]
  Lekha -->|"CSS, Suggestions & Commands"| Bridge["@10play/tentap-editor Bridge"]
  Bridge <-->|"postMessage + Smart Paste"| Runtime["AdvancedEditor.tsx (TipTap WebView)"]
```

```bash
# 1. Install root & example dependencies
npm install
npm --prefix example install

# 2. Rebuild TipTap WebView bundle (updates src/editorHtml.js)
npm --prefix example run editor:build

# 3. Compile TypeScript library -> outputs lib/ (tracked in git)
npm run build

# 4. Run the included Expo example app
npm --prefix example run web
```

---

## License

MIT © [Ghost & Steel](https://github.com/ghost-n-steel/rn-lekha)
