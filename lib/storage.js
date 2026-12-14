"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLekhaSenderId = createLekhaSenderId;
exports.isLekhaKeyDirty = isLekhaKeyDirty;
exports.saveLekhaDoc = saveLekhaDoc;
exports.loadLekhaDoc = loadLekhaDoc;
exports.loadLekhaDocAsync = loadLekhaDocAsync;
exports.flushLekhaDoc = flushLekhaDoc;
exports.clearLekhaDoc = clearLekhaDoc;
exports.subscribeLekhaSync = subscribeLekhaSync;
exports.broadcastLekhaPresence = broadcastLekhaPresence;
const SYNC_CHANNEL_NAME = 'rn-lekha-sync';
const DEFAULT_DEBOUNCE_MS = 250;
const dirtyKeys = new Set();
const pendingSaves = new Map();
const debounceTimers = new Map();
const knownRevs = new Map();
const keySubscribers = new Map();
let sharedBroadcastChannel = null;
let broadcastChannelFailed = false;
let webStorageListenerAttached = false;
let webLifecycleListenersAttached = false;
function createLekhaSenderId() {
    const rand = Math.random().toString(36).slice(2, 10);
    return `lekha-${Date.now().toString(36)}-${rand}`;
}
function isLekhaKeyDirty(key) {
    return dirtyKeys.has(key);
}
function isPromiseLike(value) {
    return (typeof value === 'object' &&
        value !== null &&
        typeof value.then === 'function');
}
function safeReadLocalStorage(key) {
    if (typeof localStorage === 'undefined')
        return null;
    try {
        return localStorage.getItem(key);
    }
    catch {
        return null;
    }
}
function safeWriteLocalStorage(key, value) {
    if (typeof localStorage === 'undefined')
        return;
    try {
        localStorage.setItem(key, value);
    }
    catch {
        // Ignore quota / private-browsing storage errors
    }
}
function safeRemoveLocalStorage(key) {
    if (typeof localStorage === 'undefined')
        return;
    try {
        localStorage.removeItem(key);
    }
    catch {
        // Ignore storage removal errors
    }
}
function parseStoredDocument(raw) {
    if (typeof raw !== 'string' || raw.length === 0)
        return null;
    try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            if (parsed.content !== undefined &&
                (parsed.format === 'html' || parsed.format === 'json') &&
                typeof parsed.rev === 'number' &&
                Number.isFinite(parsed.rev)) {
                return {
                    content: parsed.content,
                    format: parsed.format,
                    rev: parsed.rev,
                    updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
                        ? parsed.updatedAt
                        : Date.now(),
                    senderId: typeof parsed.senderId === 'string' ? parsed.senderId : '',
                };
            }
            if (parsed.type === 'doc') {
                return {
                    content: parsed,
                    format: 'json',
                    rev: 0,
                    updatedAt: Date.now(),
                    senderId: '',
                };
            }
        }
    }
    catch {
        // Fall back to treating raw string as HTML
    }
    return {
        content: raw,
        format: 'html',
        rev: 0,
        updatedAt: Date.now(),
        senderId: '',
    };
}
function recordKnownRev(key, rev) {
    if (!Number.isFinite(rev))
        return;
    const prev = knownRevs.get(key) ?? 0;
    if (rev > prev) {
        knownRevs.set(key, rev);
    }
}
function getOrCreateBroadcastChannel() {
    if (broadcastChannelFailed || typeof BroadcastChannel === 'undefined') {
        return null;
    }
    if (!sharedBroadcastChannel) {
        try {
            const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
            ch.onmessage = (msgEvent) => {
                const data = msgEvent?.data;
                if (!data || typeof data !== 'object' || typeof data.key !== 'string')
                    return;
                if (data.type !== 'doc' &&
                    data.type !== 'presence' &&
                    data.type !== 'clear') {
                    return;
                }
                if (data.type === 'doc' && typeof data.rev === 'number') {
                    recordKnownRev(data.key, data.rev);
                }
                dispatchToSubscribers(data);
            };
            sharedBroadcastChannel = ch;
        }
        catch {
            broadcastChannelFailed = true;
            return null;
        }
    }
    return sharedBroadcastChannel;
}
function postToBroadcastChannel(event) {
    const ch = getOrCreateBroadcastChannel();
    if (!ch)
        return;
    try {
        ch.postMessage(event);
    }
    catch {
        // Ignore closed or unsupported channel errors
    }
}
function dispatchToSubscribers(event) {
    const subs = keySubscribers.get(event.key);
    if (!subs || subs.size === 0)
        return;
    for (const sub of Array.from(subs)) {
        if (sub.senderId && event.senderId && sub.senderId === event.senderId) {
            continue;
        }
        if (event.type === 'doc') {
            const token = `${event.senderId}:${event.rev}`;
            if (sub.seenDocTokens.has(token)) {
                continue;
            }
            sub.seenDocTokens.add(token);
            if (sub.seenDocTokens.size > 64) {
                const oldest = sub.seenDocTokens.values().next();
                if (!oldest.done)
                    sub.seenDocTokens.delete(oldest.value);
            }
        }
        try {
            sub.listener(event);
        }
        catch {
            // Isolate listener errors
        }
    }
}
function ensureWebStorageListener() {
    if (webStorageListenerAttached ||
        typeof window === 'undefined' ||
        typeof window.addEventListener !== 'function') {
        return;
    }
    webStorageListenerAttached = true;
    window.addEventListener('storage', (e) => {
        if (!e || typeof e.key !== 'string')
            return;
        if (!keySubscribers.has(e.key))
            return;
        if (e.newValue === null) {
            dispatchToSubscribers({
                type: 'clear',
                key: e.key,
                senderId: '',
                updatedAt: Date.now(),
            });
            return;
        }
        const parsed = parseStoredDocument(e.newValue);
        if (!parsed)
            return;
        recordKnownRev(e.key, parsed.rev);
        dispatchToSubscribers({
            type: 'doc',
            key: e.key,
            content: parsed.content,
            format: parsed.format,
            rev: parsed.rev,
            updatedAt: parsed.updatedAt,
            senderId: parsed.senderId,
        });
    });
}
function ensureWebLifecycleListeners() {
    if (webLifecycleListenersAttached)
        return;
    const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    const hasDocument = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
    if (!hasWindow && !hasDocument)
        return;
    webLifecycleListenersAttached = true;
    if (hasDocument) {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                flushLekhaDoc();
            }
        });
    }
    if (hasWindow) {
        window.addEventListener('beforeunload', () => {
            flushLekhaDoc();
        });
        window.addEventListener('pagehide', () => {
            flushLekhaDoc();
        });
    }
}
function commitPendingSave(key) {
    const existingTimer = debounceTimers.get(key);
    if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        debounceTimers.delete(key);
    }
    // Idle tabs that never edited this key MUST NOT overwrite newer edits in storage.
    if (!dirtyKeys.has(key)) {
        return;
    }
    const pending = pendingSaves.get(key);
    dirtyKeys.delete(key);
    pendingSaves.delete(key);
    if (!pending)
        return;
    let currentStoredRev = 0;
    if (!pending.adapter) {
        const existing = parseStoredDocument(safeReadLocalStorage(key));
        if (existing) {
            currentStoredRev = existing.rev;
        }
    }
    const nextRev = Math.max(knownRevs.get(key) ?? 0, currentStoredRev) + 1;
    knownRevs.set(key, nextRev);
    const updatedAt = Date.now();
    const envelope = {
        content: pending.content,
        format: pending.format,
        rev: nextRev,
        updatedAt,
        senderId: pending.senderId,
    };
    let serialized = '';
    try {
        serialized = JSON.stringify(envelope);
    }
    catch {
        return;
    }
    if (pending.adapter) {
        try {
            const res = pending.adapter.setItem(key, serialized);
            if (isPromiseLike(res)) {
                res.catch(() => { });
            }
        }
        catch {
            // Ignore adapter errors
        }
    }
    else {
        safeWriteLocalStorage(key, serialized);
    }
    if (pending.broadcast) {
        const syncEvent = {
            type: 'doc',
            key,
            content: envelope.content,
            format: envelope.format,
            rev: envelope.rev,
            updatedAt: envelope.updatedAt,
            senderId: envelope.senderId,
        };
        postToBroadcastChannel(syncEvent);
        dispatchToSubscribers(syncEvent);
    }
}
/**
 * Debounced document persistence with dirty-key tracking & monotonic revision envelope.
 */
function saveLekhaDoc(key, content, options = {}) {
    if (!key)
        return;
    ensureWebLifecycleListeners();
    const format = options.format ?? (typeof content === 'string' ? 'html' : 'json');
    const senderId = options.senderId || createLekhaSenderId();
    const broadcast = options.broadcast ?? true;
    const debounceMs = typeof options.debounceMs === 'number' && Number.isFinite(options.debounceMs) && options.debounceMs >= 0
        ? options.debounceMs
        : DEFAULT_DEBOUNCE_MS;
    dirtyKeys.add(key);
    pendingSaves.set(key, {
        content,
        format,
        adapter: options.adapter,
        senderId,
        broadcast,
    });
    const prevTimer = debounceTimers.get(key);
    if (prevTimer !== undefined) {
        clearTimeout(prevTimer);
        debounceTimers.delete(key);
    }
    if (debounceMs === 0) {
        commitPendingSave(key);
        return;
    }
    const timer = setTimeout(() => {
        commitPendingSave(key);
    }, debounceMs);
    debounceTimers.set(key, timer);
}
/**
 * Synchronously loads a persisted document from localStorage or a synchronous LekhaStorageAdapter.
 * Returns null if missing or if the provided adapter is asynchronous.
 */
function loadLekhaDoc(key, adapter) {
    if (!key)
        return null;
    try {
        let raw = null;
        if (adapter) {
            const res = adapter.getItem(key);
            if (isPromiseLike(res)) {
                return null;
            }
            raw = res;
        }
        else {
            raw = safeReadLocalStorage(key);
        }
        const parsed = parseStoredDocument(raw);
        if (parsed) {
            recordKnownRev(key, parsed.rev);
        }
        return parsed;
    }
    catch {
        return null;
    }
}
/**
 * Asynchronously loads a persisted document (works with AsyncStorage, MMKV, or localStorage).
 */
async function loadLekhaDocAsync(key, adapter) {
    if (!key)
        return null;
    try {
        const raw = adapter ? await adapter.getItem(key) : safeReadLocalStorage(key);
        const parsed = parseStoredDocument(raw);
        if (parsed) {
            recordKnownRev(key, parsed.rev);
        }
        return parsed;
    }
    catch {
        return null;
    }
}
/**
 * Immediately persists pending edits ONLY for keys that are actually dirty.
 * Safe to call on visibilitychange/beforeunload/pagehide without clobbering newer remote edits.
 */
function flushLekhaDoc(key) {
    if (key !== undefined) {
        if (dirtyKeys.has(key)) {
            commitPendingSave(key);
        }
        return;
    }
    for (const dirtyKey of Array.from(dirtyKeys)) {
        commitPendingSave(dirtyKey);
    }
}
/**
 * Cancels any pending save and clears stored state for `key`.
 */
async function clearLekhaDoc(key, adapter, options) {
    if (!key)
        return;
    const timer = debounceTimers.get(key);
    if (timer !== undefined) {
        clearTimeout(timer);
        debounceTimers.delete(key);
    }
    dirtyKeys.delete(key);
    pendingSaves.delete(key);
    knownRevs.delete(key);
    if (adapter) {
        try {
            if (adapter.removeItem) {
                await adapter.removeItem(key);
            }
            else {
                await adapter.setItem(key, '');
            }
        }
        catch {
            // Ignore adapter errors
        }
    }
    else {
        safeRemoveLocalStorage(key);
    }
    if (options?.broadcast ?? true) {
        const clearEvent = {
            type: 'clear',
            key,
            senderId: options?.senderId || createLekhaSenderId(),
            updatedAt: Date.now(),
        };
        postToBroadcastChannel(clearEvent);
        dispatchToSubscribers(clearEvent);
    }
}
/**
 * Subscribes to cross-tab (BroadcastChannel + storage) and in-process document/presence updates.
 */
function subscribeLekhaSync(key, listener, options = {}) {
    if (!key)
        return () => { };
    ensureWebStorageListener();
    getOrCreateBroadcastChannel();
    const entry = {
        listener,
        senderId: options.senderId,
        seenDocTokens: new Set(),
    };
    let subs = keySubscribers.get(key);
    if (!subs) {
        subs = new Set();
        keySubscribers.set(key, subs);
    }
    subs.add(entry);
    return () => {
        const current = keySubscribers.get(key);
        if (!current)
            return;
        current.delete(entry);
        if (current.size === 0) {
            keySubscribers.delete(key);
        }
    };
}
/**
 * Broadcasts ephemeral user cursor/typing presence to other tabs and in-process instances.
 */
function broadcastLekhaPresence(key, presence, options = {}) {
    if (!key || !presence?.user)
        return;
    const senderId = options.senderId || presence.user.id || createLekhaSenderId();
    const updatedAt = presence.updatedAt ?? Date.now();
    const event = {
        type: 'presence',
        key,
        presence: {
            ...presence,
            updatedAt,
        },
        senderId,
        updatedAt,
    };
    postToBroadcastChannel(event);
    dispatchToSubscribers(event);
}
