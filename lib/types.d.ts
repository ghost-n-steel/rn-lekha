export type ThemeMode = 'light' | 'dark';
export type ToolbarPosition = 'top' | 'bottom' | 'hidden';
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
    role: string;
    initials: string;
}
export interface WikiLinkItem {
    id: string;
    title: string;
    category: string;
    pageId: string;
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
    /** Show the live word and character count bar above the editor (default: true) */
    showStatsBar?: boolean;
    /** Focus the editor automatically on mount (default: false) */
    autofocus?: boolean;
    /** Position of the formatting toolbar (default: 'bottom') */
    toolbarPosition?: ToolbarPosition;
    /** Callback fired when editor document content changes */
    onChange?: () => void;
    /** Callback fired with debounced HTML string when user edits content */
    onHtmlChange?: (html: string) => void;
    /** Callback fired whenever word or character count updates */
    onStatsChange?: (stats: EditorStats) => void;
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
}
