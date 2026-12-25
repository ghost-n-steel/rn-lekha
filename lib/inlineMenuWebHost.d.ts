/**
 * Web-only imperative DOM portal for the inline `/`, `@`, `#` / `[[` menu.
 * Mounted directly on `document.body` so the popup escapes compact/overflow-hidden
 * iframe containers without using a React Native Web `<Modal>` (which traps focus).
 *
 * Intentionally avoids importing `react-dom` so Metro Android/iOS and tsc stay clean.
 */
export interface InlineMenuHostItem {
    id: string;
    label: string;
    description: string;
    category: string;
    iconText: string;
    shortcut?: string;
    meta?: string;
}
export interface InlineMenuHostCaretRect {
    left: number;
    caretLeft: number;
    top: number;
    bottom: number;
    right: number;
    lineHeight: number;
}
export interface InlineMenuHostState {
    open: boolean;
    mode: 'slash' | 'mention' | 'wikilink';
    triggerChar: '/' | '@' | '[[' | '#' | null;
    query: string;
    selectedIndex: number;
    caretRect: InlineMenuHostCaretRect;
    items: InlineMenuHostItem[];
}
export interface WebInlineMenuHostCallbacks {
    onSelect: (itemId: string) => void;
    onHover: (index: number) => void;
    onClose: () => void;
}
export interface WebInlineMenuHostHandle {
    update: (params: {
        state: InlineMenuHostState | null;
        anchorEl: HTMLElement | null;
        isDark: boolean;
    }) => void;
    destroy: () => void;
}
export declare function createWebInlineMenuHost(callbacks: WebInlineMenuHostCallbacks): WebInlineMenuHostHandle;
