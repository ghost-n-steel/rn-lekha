import type { MentionItem, WikiLinkItem } from './types';
export declare const DEFAULT_MENTIONS: MentionItem[];
export declare const DEFAULT_WIKILINKS: WikiLinkItem[];
export declare const CODE_LANGUAGES: {
    label: string;
    value: string;
}[];
/**
 * Returns theme-adaptive CSS injected into the rn-lekha TipTap editor surface.
 */
export declare function getLekhaThemeCss(isDark: boolean, isMobile?: boolean, customPlaceholder?: string): string;
