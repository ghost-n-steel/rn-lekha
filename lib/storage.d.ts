import type { LekhaCollaborator, LekhaStorageAdapter, LekhaStoredDocument, LekhaSyncEvent } from './types';
export interface SaveLekhaDocOptions {
    format?: 'html' | 'json';
    debounceMs?: number;
    adapter?: LekhaStorageAdapter;
    senderId?: string;
    broadcast?: boolean;
}
export interface SubscribeLekhaSyncOptions {
    senderId?: string;
}
export interface BroadcastLekhaPresenceOptions {
    senderId?: string;
}
export declare function createLekhaSenderId(): string;
export declare function isLekhaKeyDirty(key: string): boolean;
/**
 * Debounced document persistence with dirty-key tracking & monotonic revision envelope.
 */
export declare function saveLekhaDoc(key: string, content: string | Record<string, any>, options?: SaveLekhaDocOptions): void;
/**
 * Synchronously loads a persisted document from localStorage or a synchronous LekhaStorageAdapter.
 * Returns null if missing or if the provided adapter is asynchronous.
 */
export declare function loadLekhaDoc(key: string, adapter?: LekhaStorageAdapter): LekhaStoredDocument | null;
/**
 * Asynchronously loads a persisted document (works with AsyncStorage, MMKV, or localStorage).
 */
export declare function loadLekhaDocAsync(key: string, adapter?: LekhaStorageAdapter): Promise<LekhaStoredDocument | null>;
/**
 * Immediately persists pending edits ONLY for keys that are actually dirty.
 * Safe to call on visibilitychange/beforeunload/pagehide without clobbering newer remote edits.
 */
export declare function flushLekhaDoc(key?: string): void;
/**
 * Cancels any pending save and clears stored state for `key`.
 */
export declare function clearLekhaDoc(key: string, adapter?: LekhaStorageAdapter, options?: {
    senderId?: string;
    broadcast?: boolean;
}): Promise<void>;
/**
 * Subscribes to cross-tab (BroadcastChannel + storage) and in-process document/presence updates.
 */
export declare function subscribeLekhaSync(key: string, listener: (event: LekhaSyncEvent) => void, options?: SubscribeLekhaSyncOptions): () => void;
/**
 * Broadcasts ephemeral user cursor/typing presence to other tabs and in-process instances.
 */
export declare function broadcastLekhaPresence(key: string, presence: LekhaCollaborator, options?: BroadcastLekhaPresenceOptions): void;
