import type { LekhaExportPayload } from './types';
export interface SafeAreaMetricsSnapshot {
    insets: {
        top: number;
        right: number;
        bottom: number;
        left: number;
    };
    frame: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}
export interface MobilePickedFile {
    name?: string;
    mimeType?: string;
    bytes: Uint8Array;
}
export type MobilePickFileResult = {
    status: 'picked';
    file: MobilePickedFile;
} | {
    status: 'canceled';
} | {
    status: 'unavailable';
};
/**
 * Reads initial safe area metrics from RNCSafeAreaContext when linked (Expo Go & Expo builds).
 */
export declare function getInitialSafeAreaMetrics(): SafeAreaMetricsSnapshot | null;
/**
 * Copies plain text / Markdown to the native device clipboard using ExpoClipboard or RN Clipboard.
 */
export declare function copyTextToNativeClipboard(text: string): Promise<boolean>;
/**
 * Opens the native mobile device file picker directly (ExpoDocumentPicker or ExpoFileSystem)
 * and reads the chosen document's bytes without any intermediate paste dialog.
 */
export declare function pickMobileDocument(): Promise<MobilePickFileResult>;
/**
 * Shares an exported document on iOS/Android as a real file (using ExpoFileSystem + ExpoSharing)
 * when available, falling back to React Native Share.share.
 */
export declare function shareExportedDocumentOnMobile(payload: LekhaExportPayload): Promise<void>;
