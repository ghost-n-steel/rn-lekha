import React from 'react';
import { type ImageSourcePropType } from 'react-native';
import { type ArgsToolbarCB, type EditorBridge } from '@10play/tentap-editor';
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
}>;
interface TooltipButtonProps {
    id: string;
    title: string;
    description?: string;
    shortcut?: string;
    preferredPlacement: 'above' | 'below';
    onShowTooltip: (payload: LekhaTooltipPayload) => void;
    onHideTooltip: (id?: string) => void;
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
    hidden?: boolean;
}
export declare const LekhaToolbar: React.FC<LekhaToolbarProps>;
export {};
