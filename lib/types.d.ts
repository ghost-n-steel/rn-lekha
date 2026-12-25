import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
export type ThemeMode = 'light' | 'dark';
export type ToolbarPosition = 'top' | 'bottom' | 'hidden';
export type LekhaContentPadding = number | {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
    horizontal?: number;
    vertical?: number;
};
export type LekhaDocumentFormat = 'docx' | 'pdf' | 'markdown' | 'html' | 'json' | 'text';
export type LekhaImportFormat = LekhaDocumentFormat;
export type LekhaImportMode = 'replace' | 'insert';
export interface EditorStats {
    words: number;
    chars: number;
}
export interface SlashItem {
    id: string;
    label: string;
    description: string;
    category: 'Basic' | 'Structure' | 'Blocks' | 'Media';
    badge: string;
    badgeColor?: string;
    shortcut?: string;
}
export interface MentionItem {
    id: string;
    name: string;
    role?: string;
    initials?: string;
}
export interface WikiLinkItem {
    id: string;
    title: string;
    category?: string;
    pageId: string;
}
export interface LekhaUser {
    id: string;
    name: string;
    color?: string;
    avatarUrl?: string;
}
export interface LekhaCollaborator {
    user: LekhaUser;
    selectedBlock?: string;
    cursorOffset?: number;
    isTyping?: boolean;
    updatedAt?: number;
}
export interface LekhaStorageAdapter {
    getItem: (key: string) => string | null | Promise<string | null>;
    setItem: (key: string, value: string) => void | Promise<void>;
    removeItem?: (key: string) => void | Promise<void>;
}
export interface LekhaStoredDocument {
    content: string | Record<string, any>;
    format: 'html' | 'json';
    rev: number;
    updatedAt: number;
    senderId: string;
}
export type LekhaSyncEvent = {
    type: 'doc';
    key: string;
    content: string | Record<string, any>;
    format: 'html' | 'json';
    rev: number;
    updatedAt: number;
    senderId: string;
} | {
    type: 'presence';
    key: string;
    presence: LekhaCollaborator;
    senderId: string;
    updatedAt: number;
} | {
    type: 'clear';
    key: string;
    senderId: string;
    updatedAt: number;
};
export interface LekhaDocumentPackage {
    format: 'rn-lekha';
    version: 1;
    title?: string;
    exportedAt: string;
    stats?: EditorStats;
    content: {
        html: string;
        markdown: string;
        text: string;
        tiptapJson?: Record<string, any>;
    };
}
export interface LekhaExportPayload {
    format: LekhaDocumentFormat;
    filename: string;
    mimeType: string;
    content: string;
    binaryContent?: Uint8Array;
    base64?: string;
    html: string;
    markdown: string;
    text: string;
    tiptapJson?: Record<string, any>;
    stats: EditorStats;
    title?: string;
}
export interface LekhaImportOptions {
    /** Format hint, or 'auto' to inspect input automatically (default: 'auto') */
    format?: LekhaImportFormat | 'auto';
    /** Replace the full document or insert at cursor (default: 'replace') */
    mode?: LekhaImportMode;
    /** Emit onChange / onHtmlChange updates after import (default: true) */
    emitChange?: boolean;
}
export interface LekhaImportedResult {
    format: LekhaImportFormat;
    mode: LekhaImportMode;
    html: string;
    tiptapJson?: Record<string, any>;
    title?: string;
}
export type LekhaImportRequestResult = string | ArrayBuffer | Uint8Array | {
    content: string | ArrayBuffer | Uint8Array | Record<string, any>;
    format?: LekhaImportFormat | 'auto';
    mode?: LekhaImportMode;
    filename?: string;
};
export interface LekhaEditorRef {
    /** Read current document as serialized HTML */
    getHTML: () => Promise<string>;
    /** Read current document as ProseMirror / TipTap JSON */
    getJSON: () => Promise<Record<string, any>>;
    /** Read current document as plain text */
    getText: () => Promise<string>;
    /** Read current document converted to Markdown */
    getMarkdown: () => Promise<string>;
    /** Export the live document in PDF, Markdown, HTML, JSON package, or Plain Text */
    exportDocument: (format?: LekhaDocumentFormat, options?: {
        title?: string;
        standaloneHtml?: boolean;
    }) => Promise<LekhaExportPayload>;
    /** Replace editor content directly with HTML string or TipTap JSON */
    setContent: (content: string | Record<string, any>, options?: {
        emitChange?: boolean;
    }) => void;
    /** Apply remote collaborator / multi-tab content cleanly without echo loops */
    applyRemoteContent: (content: string | Record<string, any>) => void;
    /** Toggle editable / read-only mode imperatively */
    setEditable: (editable: boolean) => void;
    /** Hide or show the formatting toolbar imperatively */
    setToolbarHidden: (hidden: boolean) => void;
    /** Parse and load DOCX, Markdown, HTML, JSON package, TipTap JSON, or Plain Text */
    importDocument: (input: string | ArrayBuffer | Uint8Array | Record<string, any>, options?: LekhaImportOptions) => Promise<LekhaImportedResult>;
    /** Insert HTML, text, or TipTap JSON at the current cursor position */
    insertContent: (content: string | Record<string, any>) => void;
    /** Reset the document to empty */
    clear: (options?: {
        emitChange?: boolean;
    }) => void;
    /** Focus the editor at an optional position */
    focus: (pos?: 'start' | 'end' | 'all' | number | boolean | null) => void;
    /** Blur the editor */
    blur: () => void;
    /** Open the built-in Export dropdown menu */
    openExportModal: (defaultFormat?: LekhaDocumentFormat) => void;
    /** Trigger the built-in Import flow */
    openImportModal: () => void;
}
export interface LekhaEditorProps {
    /** Enable dark mode styling (default: false) */
    isDark?: boolean;
    /** Initial HTML content loaded into the editor (default: '<p></p>') */
    initialContent?: string;
    /** Custom placeholder when the editor is empty */
    placeholder?: string;
    /** Mention suggestions for '@' triggers and toolbar picker */
    mentions?: MentionItem[];
    /** Internal wiki-link suggestions for '[[' triggers and toolbar picker */
    wikiLinks?: WikiLinkItem[];
    /** Show the floating live word and character count badge at the bottom-right corner on Web (default: true on Web, always hidden on Mobile) */
    showStatsBar?: boolean;
    /** Show built-in Copy, Import & Export action buttons in the compact top bar (default: true) */
    showExportImport?: boolean;
    /** Optional custom content (brand title, toggles, etc.) rendered on the left of the compact top bar alongside Copy/Import/Export */
    headerLeft?: ReactNode;
    /** Document title used in exported filenames, standalone HTML, PDF header, and JSON metadata */
    documentTitle?: string;
    /** Formats offered in the Export dropdown (default: ['docx', 'pdf', 'json', 'markdown', 'html', 'text']) */
    exportFormats?: LekhaDocumentFormat[];
    /** Focus the editor automatically on mount (default: false) */
    autofocus?: boolean;
    /** Position of the formatting toolbar (default: 'top' on Web, 'bottom' above the keyboard on Mobile) */
    toolbarPosition?: ToolbarPosition;
    /** Show the single-icon Hide/Show toolbar toggle button (default: true). No effect when toolbarPosition is 'hidden' or editor is read-only. */
    showToolbarToggle?: boolean;
    /** Start with the formatting toolbar hidden so the editor takes the full space (default: false) */
    initialToolbarHidden?: boolean;
    /** Called whenever the toolbar is hidden or shown via the toggle button or Ctrl+Shift+H */
    onToolbarHiddenChange?: (hidden: boolean) => void;
    /** Enable or disable editing (default: true) */
    editable?: boolean;
    /** Shorthand to put editor into read-only mode (default: false) */
    readOnly?: boolean;
    /** Storage key for automatic persistence and multi-tab sync */
    persistKey?: string | null;
    /** Custom sync/async storage adapter (e.g. AsyncStorage or MMKV on Expo Mobile) */
    storageAdapter?: LekhaStorageAdapter;
    /** Enable multi-tab / multi-instance sync when persistKey is provided (default: true) */
    enableMultiTabSync?: boolean;
    /** Current user metadata for local presence broadcasting */
    user?: LekhaUser;
    /** External collaborator presence badges displayed in the editor */
    collaborators?: LekhaCollaborator[];
    /** Callback fired when remote/tab collaborator presence changes */
    onPresenceChange?: (presence: LekhaCollaborator) => void;
    /** Test ID prefix for all internal controls (default: 'lekha') */
    testID?: string;
    /** Custom style applied to the outer LekhaEditor container View */
    containerStyle?: StyleProp<ViewStyle>;
    /** Custom style applied to the inner RichText WebView / iframe surface */
    editorStyle?: StyleProp<ViewStyle>;
    /** Override root and editor surface background color (supports 'transparent') */
    backgroundColor?: string;
    /** Custom inner padding (px) for the editable TipTap ProseMirror area */
    contentPadding?: LekhaContentPadding;
    /** Custom CSS min-height for the editable TipTap ProseMirror area (e.g., 44 or 'auto') */
    minHeight?: number | string;
    /** Auto-resize editor height to fit its content (ideal for compact/inline composers, default: false) */
    dynamicHeight?: boolean;
    /** Additional raw CSS appended to the injected TipTap stylesheet */
    customCss?: string;
    /** Callback fired when editor document content changes */
    onChange?: () => void;
    /** Callback fired with debounced HTML string when user edits content */
    onHtmlChange?: (html: string) => void;
    /** Callback fired with debounced TipTap JSON object when user edits content */
    onJsonChange?: (json: Record<string, any>) => void;
    /** Callback fired whenever word or character count updates */
    onStatsChange?: (stats: EditorStats) => void;
    /** Custom handler when user exports via built-in Export menu (overrides default download/share) */
    onExport?: (payload: LekhaExportPayload) => void | Promise<void>;
    /** Callback fired after a document is imported via file picker or ref.importDocument */
    onImport?: (result: LekhaImportedResult) => void;
    /** Custom file picker hook invoked when pressing "Import" (ideal for mobile apps with expo-document-picker) */
    onImportRequest?: () => Promise<LekhaImportRequestResult | null | void>;
    /** Custom handler when a mention chip is pressed */
    onMentionPress?: (mention: {
        id: string;
        label?: string;
    }) => void;
    /** Custom handler when a wiki-link chip is pressed */
    onWikiLinkPress?: (link: {
        title: string;
        pageId?: string;
    }) => void;
    /** Custom handler when an external URL or bookmark is opened */
    onOpenUrl?: (url: string) => void;
}
