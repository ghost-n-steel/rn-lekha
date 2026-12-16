"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getInitialSafeAreaMetrics = getInitialSafeAreaMetrics;
exports.copyTextToNativeClipboard = copyTextToNativeClipboard;
exports.pickMobileDocument = pickMobileDocument;
exports.shareExportedDocumentOnMobile = shareExportedDocumentOnMobile;
const react_native_1 = require("react-native");
function getExpoModule(moduleName) {
    try {
        const mod = globalThis?.expo?.modules?.[moduleName];
        return mod ?? null;
    }
    catch {
        return null;
    }
}
function getSafeTurboModule(name) {
    try {
        if (typeof react_native_1.TurboModuleRegistry?.get === 'function') {
            const mod = react_native_1.TurboModuleRegistry.get(name);
            if (mod)
                return mod;
        }
    }
    catch { }
    try {
        const legacy = react_native_1.NativeModules?.[name];
        return legacy ?? null;
    }
    catch {
        return null;
    }
}
function decodeBase64ToUint8(rawBase64) {
    const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') {
        return new Uint8Array(Buffer.from(cleaned, 'base64'));
    }
    if (typeof atob === 'function') {
        const bin = atob(cleaned);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            out[i] = bin.charCodeAt(i);
        }
        return out;
    }
    throw new Error('Base64 decoder unavailable in this runtime.');
}
function encodeUtf8ToUint8(text) {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(text);
    }
    if (typeof Buffer !== 'undefined') {
        return new Uint8Array(Buffer.from(text, 'utf8'));
    }
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
        out[i] = text.charCodeAt(i) & 0xff;
    }
    return out;
}
/**
 * Reads initial safe area metrics from RNCSafeAreaContext when linked (Expo Go & Expo builds).
 */
function getInitialSafeAreaMetrics() {
    if (react_native_1.Platform.OS === 'web')
        return null;
    try {
        const mod = getSafeTurboModule('RNCSafeAreaContext');
        const metrics = mod?.getConstants?.()?.initialWindowMetrics;
        if (metrics &&
            typeof metrics.insets?.top === 'number' &&
            typeof metrics.insets?.bottom === 'number' &&
            typeof metrics.frame?.height === 'number') {
            return metrics;
        }
    }
    catch { }
    return null;
}
/**
 * Copies plain text / Markdown to the native device clipboard using ExpoClipboard or RN Clipboard.
 */
async function copyTextToNativeClipboard(text) {
    if (react_native_1.Platform.OS === 'web')
        return false;
    const expoClipboard = getExpoModule('ExpoClipboard');
    if (expoClipboard?.setStringAsync) {
        try {
            const ok = await expoClipboard.setStringAsync(text, {});
            if (ok !== false)
                return true;
        }
        catch { }
    }
    const rnClipboard = getSafeTurboModule('Clipboard');
    if (rnClipboard?.setString) {
        try {
            rnClipboard.setString(text);
            return true;
        }
        catch { }
    }
    return false;
}
async function readPickedUriBytes(uri, pickedFileInstance) {
    if (pickedFileInstance && typeof pickedFileInstance.bytes === 'function') {
        const res = await pickedFileInstance.bytes();
        return res instanceof Uint8Array ? res : new Uint8Array(res);
    }
    const expoFs = getExpoModule('FileSystem');
    if (expoFs?.FileSystemFile) {
        try {
            const fileObj = new expoFs.FileSystemFile(uri);
            if (typeof fileObj.bytes === 'function') {
                const res = await fileObj.bytes();
                return res instanceof Uint8Array ? res : new Uint8Array(res);
            }
        }
        catch { }
    }
    if (typeof fetch === 'function') {
        try {
            const resp = await fetch(uri);
            if (typeof resp.arrayBuffer === 'function') {
                const buf = await resp.arrayBuffer();
                return new Uint8Array(buf);
            }
        }
        catch { }
    }
    const legacyFs = getExpoModule('ExponentFileSystem') ?? getSafeTurboModule('ExponentFileSystem');
    if (legacyFs?.readAsStringAsync) {
        const b64 = await legacyFs.readAsStringAsync(uri, { encoding: 'base64' });
        return decodeBase64ToUint8(b64);
    }
    throw new Error('Unable to read selected file on this device.');
}
function extractFilenameFromUri(uri) {
    if (!uri)
        return undefined;
    const clean = uri.split('?')[0]?.split('#')[0] || '';
    const seg = clean.split('/').pop();
    if (!seg)
        return undefined;
    try {
        return decodeURIComponent(seg);
    }
    catch {
        return seg;
    }
}
/**
 * Opens the native mobile device file picker directly (ExpoDocumentPicker or ExpoFileSystem)
 * and reads the chosen document's bytes without any intermediate paste dialog.
 */
async function pickMobileDocument() {
    if (react_native_1.Platform.OS === 'web')
        return { status: 'unavailable' };
    const docPicker = getExpoModule('ExpoDocumentPicker');
    if (docPicker?.getDocumentAsync) {
        const result = await docPicker.getDocumentAsync({
            type: ['*/*'],
            copyToCacheDirectory: true,
            multiple: false,
            base64: false,
        });
        if (!result || result.canceled === true || result.type === 'cancel') {
            return { status: 'canceled' };
        }
        const asset = Array.isArray(result.assets) && result.assets.length > 0
            ? result.assets[0]
            : result;
        if (!asset?.uri) {
            return { status: 'canceled' };
        }
        const bytes = await readPickedUriBytes(asset.uri);
        return {
            status: 'picked',
            file: {
                name: asset.name || extractFilenameFromUri(asset.uri),
                mimeType: asset.mimeType,
                bytes,
            },
        };
    }
    const expoFs = getExpoModule('FileSystem');
    if (expoFs?.pickFileAsync) {
        try {
            const picked = await expoFs.pickFileAsync({
                mimeTypes: '*/*',
                multipleFiles: false,
            });
            const fileObj = Array.isArray(picked) ? picked[0] : picked;
            if (!fileObj?.uri) {
                return { status: 'canceled' };
            }
            const bytes = await readPickedUriBytes(fileObj.uri, fileObj);
            return {
                status: 'picked',
                file: {
                    name: extractFilenameFromUri(fileObj.uri),
                    mimeType: fileObj.type,
                    bytes,
                },
            };
        }
        catch (err) {
            const msg = String(err?.message || '').toLowerCase();
            if (msg.includes('cancel')) {
                return { status: 'canceled' };
            }
            throw err;
        }
    }
    return { status: 'unavailable' };
}
/**
 * Shares an exported document on iOS/Android as a real file (using ExpoFileSystem + ExpoSharing)
 * when available, falling back to React Native Share.share.
 */
async function shareExportedDocumentOnMobile(payload) {
    const expoFs = getExpoModule('FileSystem');
    const expoSharing = getExpoModule('ExpoSharing');
    if (expoFs?.cacheDirectory && expoFs?.FileSystemFile && expoSharing?.shareAsync) {
        let sharingAvailable = true;
        if (expoSharing.isAvailableAsync) {
            try {
                sharingAvailable = await expoSharing.isAvailableAsync();
            }
            catch {
                sharingAvailable = false;
            }
        }
        if (sharingAvailable) {
            const baseDir = String(expoFs.cacheDirectory).replace(/\/+$/, '');
            const fileUri = `${baseDir}/${payload.filename}`;
            const targetFile = new expoFs.FileSystemFile(fileUri);
            if (typeof targetFile.create === 'function') {
                targetFile.create({ overwrite: true });
            }
            const bytes = payload.binaryContent ?? encodeUtf8ToUint8(payload.content ?? '');
            if (typeof targetFile.write === 'function') {
                await targetFile.write(bytes, {});
            }
            else if (typeof targetFile.writeSync === 'function') {
                targetFile.writeSync(bytes, {});
            }
            const baseMime = payload.mimeType.split(';')[0]?.trim();
            const shareOptions = {
                dialogTitle: payload.filename,
            };
            if (react_native_1.Platform.OS === 'android' && baseMime) {
                shareOptions.mimeType = baseMime;
            }
            await expoSharing.shareAsync(targetFile.uri || fileUri, shareOptions);
            return;
        }
    }
    await react_native_1.Share.share({
        message: payload.format === 'pdf' || payload.format === 'docx'
            ? `${payload.filename} (${payload.binaryContent?.byteLength ?? 0} bytes ${payload.format.toUpperCase()})`
            : payload.content,
        title: payload.filename,
    });
}
