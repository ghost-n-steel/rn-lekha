import type { LekhaContentPadding, MentionItem, WikiLinkItem } from './types';
export declare const DEFAULT_MENTIONS: MentionItem[];
export declare const DEFAULT_WIKILINKS: WikiLinkItem[];
export declare const CODE_LANGUAGES: {
    label: string;
    value: string;
}[];
export interface LekhaThemeCssOptions {
    isMobile?: boolean;
    placeholder?: string;
    backgroundColor?: string;
    contentPadding?: LekhaContentPadding;
    minHeight?: number | string;
    dynamicHeight?: boolean;
    customCss?: string;
}
/**
 * Returns theme-adaptive CSS injected into the rn-lekha TipTap editor surface.
 */
export declare function getLekhaThemeCss(isDark: boolean, isMobileOrOptions?: boolean | LekhaThemeCssOptions, customPlaceholder?: string): string;
