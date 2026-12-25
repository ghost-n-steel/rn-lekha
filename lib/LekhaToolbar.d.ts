import React from 'react';
import { type ImageSourcePropType } from 'react-native';
import { type ArgsToolbarCB, type EditorBridge } from '@10play/tentap-editor';
import type { ToolbarPosition } from './types';
/**
 * Validates and normalizes external URLs for links, bookmarks, YouTube embeds, and OPEN_URL.
 * Allows http:, https:, mailto:, tel: (unless allowMailtoTel is false), and normalizes bare
 * domains (e.g. "example.com" -> "https://example.com"). Blocks javascript:, vbscript:, data:, etc.
 */
export declare function sanitizeExternalUrl(rawUrl: unknown, options?: {
    allowMailtoTel?: boolean;
    defaultProtocol?: 'http' | 'https';
}): string | null;
export interface TooltipRect {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface LekhaTooltipPayload {
    id: string;
    title: string;
    description?: string;
    shortcut?: string;
    preferredPlacement: 'above' | 'below';
    rect: TooltipRect;
}
export interface LekhaToolbarItem {
    id: string;
    label: string;
    description: string;
    shortcut?: string;
    onPress: (args: ArgsToolbarCB) => () => void;
    active: (args: ArgsToolbarCB) => boolean;
    disabled: (args: ArgsToolbarCB) => boolean;
    image: (args: ArgsToolbarCB) => ImageSourcePropType;
}
export declare function measureElementRect(node: any): Promise<TooltipRect | null>;
export declare const LekhaTooltipOverlay: React.FC<{
    tooltip: LekhaTooltipPayload | null;
    rootRect: TooltipRect | null;
    isDark: boolean;
    testIDPrefix?: string;
}>;
export interface ToolbarToggleIconProps {
    color: string;
    size?: number;
    placement?: 'top' | 'bottom';
}
/**
 * Pure-View vector icons matching rn-bahi's 20x20 grid toolbar hide/show glyphs.
 * Zero extra dependencies or image assets across iOS, Android, and Web.
 */
export declare const HideToolbarIcon: React.FC<ToolbarToggleIconProps>;
export declare const ShowToolbarIcon: React.FC<ToolbarToggleIconProps>;
interface TooltipButtonProps {
    id: string;
    title: string;
    description?: string;
    shortcut?: string;
    preferredPlacement: 'above' | 'below';
    onShowTooltip: (payload: LekhaTooltipPayload) => void;
    onHideTooltip: (id?: string) => void;
    onTooltipHoverStart?: (id: string) => void;
    onPress: () => void;
    disabled?: boolean;
    active?: boolean;
    style?: any;
    testID?: string;
    accessibilityLabel?: string;
    children: React.ReactNode;
}
export declare const TooltipTouchable: React.FC<TooltipButtonProps>;
export interface LekhaToolbarProps {
    editor: EditorBridge;
    items: LekhaToolbarItem[];
    headingItems: LekhaToolbarItem[];
    preferredTooltipPlacement: 'above' | 'below';
    onShowTooltip: (payload: LekhaTooltipPayload) => void;
    onHideTooltip: (id?: string) => void;
    onTooltipHoverStart?: (id: string) => void;
    toolbarPosition?: ToolbarPosition;
    isDark?: boolean;
    testIDPrefix?: string;
    hidden?: boolean;
    showToolbarToggle?: boolean;
    onHideToolbar?: () => void;
}
export declare const LekhaToolbar: React.FC<LekhaToolbarProps>;
export {};
