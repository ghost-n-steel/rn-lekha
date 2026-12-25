"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LekhaEditor = void 0;
const react_1 = __importStar(require("react"));
const react_native_1 = require("react-native");
const tentap_editor_1 = require("@10play/tentap-editor");
const nativeBridge_1 = require("./nativeBridge");
const editorHtml_1 = require("./editorHtml");
const lekhaTheme_1 = require("./lekhaTheme");
const inlineMenuWebHost_1 = require("./inlineMenuWebHost");
const serializers_1 = require("./serializers");
const storage_1 = require("./storage");
const LekhaToolbar_1 = require("./LekhaToolbar");
const ICON_CODEBLOCK = require('./assets/icons/codeblock.png');
const ICON_CALLOUT = require('./assets/icons/callout.png');
const ICON_TOGGLE = require('./assets/icons/toggle.png');
const ICON_BOOKMARK = require('./assets/icons/bookmark.png');
const ICON_YOUTUBE = require('./assets/icons/youtube.png');
const ICON_MENTION = require('./assets/icons/mention.png');
const ICON_WIKILINK = require('./assets/icons/wikilink.png');
const ALL_EXPORT_FORMATS = ['docx', 'pdf', 'json', 'markdown', 'html', 'text'];
const EMPTY_MENTIONS = [];
const EMPTY_WIKILINKS = [];
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
function extractYoutubeVideoId(rawUrl) {
    try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
            return '';
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        if (host === 'youtu.be') {
            const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
            return YOUTUBE_VIDEO_ID_RE.test(seg) ? seg : '';
        }
        if (host === 'youtube.com' ||
            host === 'm.youtube.com' ||
            host === 'music.youtube.com' ||
            host === 'youtube-nocookie.com') {
            if (parsed.pathname === '/watch') {
                const v = (parsed.searchParams.get('v') || '').trim();
                return YOUTUBE_VIDEO_ID_RE.test(v) ? v : '';
            }
            const parts = parsed.pathname.split('/').filter(Boolean);
            if (parts.length >= 2 &&
                (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')) {
                return YOUTUBE_VIDEO_ID_RE.test(parts[1]) ? parts[1] : '';
            }
        }
        return '';
    }
    catch {
        return '';
    }
}
const RPC_SAFETY_TIMEOUT_MS = 4000;
const PRESENCE_STALE_MS = 35000;
const TENTAP_CONTROLLER_SYMBOL = Symbol.for('@10play/tentap-editor/controller');
function injectLekhaBootIntoHtml(html, themeCss, bootPayload) {
    const safeCss = themeCss.replace(/<\/style/gi, '<\\/style');
    const safeJson = JSON.stringify(bootPayload)
        .replace(/<\//g, '<\\/')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
    const snippet = `<style data-tag="rn-lekha-theme-css">${safeCss}</style><script>window.__LEKHA_BOOT__=${safeJson};</script>`;
    const headCloseIdx = html.toLowerCase().lastIndexOf('</head>');
    if (headCloseIdx !== -1) {
        return `${html.slice(0, headCloseIdx)}${snippet}${html.slice(headCloseIdx)}`;
    }
    return `${snippet}${html}`;
}
const COLLABORATOR_PALETTE = [
    '#6366f1',
    '#ec4899',
    '#10b981',
    '#f59e0b',
    '#06b6d4',
    '#8b5cf6',
    '#ef4444',
];
const EXPORT_OPTION_DESCRIPTIONS = {
    docx: 'Word document (.docx)',
    pdf: 'Multi-page formatted PDF (.pdf)',
    json: 'TipTap JSON package (.json)',
    markdown: 'GFM Markdown file (.md)',
    html: 'Standalone web page (.html)',
    text: 'Clean unformatted text (.txt)',
};
function getCollaboratorColor(id, explicitColor) {
    if (explicitColor)
        return explicitColor;
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
        hash = (hash * 31 + id.charCodeAt(i)) | 0;
    }
    return COLLABORATOR_PALETTE[Math.abs(hash) % COLLABORATOR_PALETTE.length];
}
function getInitials(name) {
    const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0)
        return '?';
    if (parts.length === 1)
        return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
function withRpcTimeout(promise, timeoutMs = RPC_SAFETY_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled)
                return;
            settled = true;
            reject(new Error('Editor RPC timed out'));
        }, timeoutMs);
        promise.then((val) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            resolve(val);
        }, (err) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            reject(err);
        });
    });
}
function inferFormatFromFilename(filename) {
    if (!filename)
        return 'auto';
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'docx')
        return 'docx';
    if (ext === 'md' || ext === 'markdown')
        return 'markdown';
    if (ext === 'html' || ext === 'htm')
        return 'html';
    if (ext === 'json' || ext === 'lekha')
        return 'json';
    if (ext === 'txt')
        return 'text';
    return 'auto';
}
async function copyStringToClipboard(text) {
    if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        }
        catch (_) { }
        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', 'true');
            textarea.style.position = 'fixed';
            textarea.style.left = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            const copied = document.execCommand('copy');
            document.body.removeChild(textarea);
            return copied;
        }
        catch (_) {
            return false;
        }
    }
    return (0, nativeBridge_1.copyTextToNativeClipboard)(text);
}
async function copyRichAndMarkdownToClipboard(html, markdown) {
    if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
            if (navigator?.clipboard?.write && typeof ClipboardItem !== 'undefined') {
                await navigator.clipboard.write([
                    new ClipboardItem({
                        'text/html': new Blob([html], { type: 'text/html' }),
                        'text/plain': new Blob([markdown], { type: 'text/plain' }),
                    }),
                ]);
                return true;
            }
        }
        catch (_) { }
        return copyStringToClipboard(markdown);
    }
    return false;
}
// React Native Web's Alert.alert is a no-op, which made import failures
// (and default mention/wikilink presses) completely silent on web. Route
// through window.alert on web so users actually see the message; native
// keeps the platform Alert. Falls back to Alert if window.alert throws.
function showLekhaAlert(title, message) {
    if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
            window.alert(message ? `${title}\n\n${message}` : title);
            return;
        }
        catch (_) { }
    }
    react_native_1.Alert.alert(title, message);
}
function triggerWebDownload(filename, content, mimeType) {
    if (react_native_1.Platform.OS !== 'web' || typeof document === 'undefined')
        return false;
    const blobPart = content instanceof Uint8Array ? new Uint8Array(content) : content;
    const blob = new Blob([blobPart], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}
function readWebFileArrayBuffer(file) {
    if (typeof file?.arrayBuffer === 'function') {
        return file.arrayBuffer();
    }
    return new Promise((resolve, reject) => {
        if (typeof FileReader === 'undefined') {
            reject(new Error('FileReader unavailable'));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsArrayBuffer(file);
    });
}
function readWebFileText(file) {
    if (typeof file?.text === 'function') {
        return file.text();
    }
    return new Promise((resolve, reject) => {
        if (typeof FileReader === 'undefined') {
            reject(new Error('FileReader unavailable'));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsText(file);
    });
}
const ModalCloseButton = ({ onPress, isDark, testID, }) => (<react_native_1.TouchableOpacity testID={testID} onPress={onPress} style={[
        styles.modalCloseBtn,
        {
            borderColor: isDark ? '#3f3f46' : '#e2e8f0',
            backgroundColor: isDark ? '#27272a' : '#f8fafc',
        },
    ]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.7} accessibilityLabel="Close dialog">
    <react_native_1.Text style={[styles.modalCloseBtnText, { color: isDark ? '#e4e4e7' : '#475569' }]}>
      ✕
    </react_native_1.Text>
  </react_native_1.TouchableOpacity>);
/**
 * Renders input modals in-tree on mobile full-height views so switching focus
 * between the editor WebView and modal TextInput stays within the same OS
 * window and keeps the active soft keyboard open without layout jumps.
 */
const LekhaInputDialog = ({ visible, onClose, useInTreeOverlay, modalTopPad, modalBottomPad, inTreeBottomPad, onBackdropLayout, cardBg, borderColor, testID, children, }) => {
    if (!visible)
        return null;
    const dialogBody = (<react_native_1.View testID={useInTreeOverlay ? testID : undefined} onLayout={useInTreeOverlay
            ? undefined
            : (e) => {
                const h = e.nativeEvent.layout.height;
                if (h > 0)
                    onBackdropLayout(h);
            }} pointerEvents="auto" style={[
            useInTreeOverlay && styles.inTreeModalOverlay,
            styles.modalBackdrop,
            useInTreeOverlay
                ? {
                    paddingTop: 14,
                    paddingBottom: inTreeBottomPad,
                    paddingHorizontal: 16,
                }
                : react_native_1.Platform.OS === 'android'
                    ? {
                        paddingTop: modalTopPad,
                        paddingBottom: modalBottomPad,
                        paddingHorizontal: 16,
                    }
                    : null,
        ]}>
      <react_native_1.Pressable style={react_native_1.StyleSheet.absoluteFill} onPress={onClose}/>
      <react_native_1.ScrollView style={styles.modalCardScroll} contentContainerStyle={styles.modalCardScrollContent} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always">
        <react_native_1.View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
          {children}
        </react_native_1.View>
      </react_native_1.ScrollView>
    </react_native_1.View>);
    if (useInTreeOverlay) {
        return dialogBody;
    }
    return (<react_native_1.Modal visible={visible} transparent statusBarTranslucent={react_native_1.Platform.OS === 'android'} animationType="fade" onRequestClose={onClose}>
      <react_native_1.KeyboardAvoidingView enabled={react_native_1.Platform.OS === 'ios'} behavior="padding" style={styles.modalKeyboardAvoid}>
        {dialogBody}
      </react_native_1.KeyboardAvoidingView>
    </react_native_1.Modal>);
};
exports.LekhaEditor = (0, react_1.forwardRef)(({ isDark = false, initialContent = '<p></p>', placeholder, mentions = EMPTY_MENTIONS, wikiLinks = EMPTY_WIKILINKS, showStatsBar, showExportImport = true, headerLeft, documentTitle, exportFormats = ALL_EXPORT_FORMATS, autofocus = false, toolbarPosition, showToolbarToggle = true, initialToolbarHidden = false, onToolbarHiddenChange, editable, readOnly = false, persistKey = null, storageAdapter, enableMultiTabSync, user, collaborators, onPresenceChange, testID = 'lekha', containerStyle, editorStyle, backgroundColor, contentPadding, minHeight, dynamicHeight = false, customCss, onChange, onHtmlChange, onJsonChange, onStatsChange, onExport, onImport, onImportRequest, onMentionPress, onWikiLinkPress, onOpenUrl, }, ref) => {
    const isMobile = react_native_1.Platform.OS !== 'web';
    const effectiveToolbarPosition = toolbarPosition ?? (isMobile ? 'bottom' : 'top');
    const testIDPrefix = testID || 'lekha';
    const effectiveShowStatsBar = !isMobile && (showStatsBar ?? !dynamicHeight);
    const effectiveMultiTabSync = enableMultiTabSync ?? Boolean(persistKey);
    const { isKeyboardUp, keyboardHeight, keyboardTop, keyboardCoverHeight } = (0, tentap_editor_1.useKeyboard)();
    const isKeyboardUpRef = (0, react_1.useRef)(isKeyboardUp);
    isKeyboardUpRef.current = isKeyboardUp;
    const [modalViewportH, setModalViewportH] = (0, react_1.useState)(0);
    const [rootBottomInWindow, setRootBottomInWindow] = (0, react_1.useState)(null);
    const initialSafeMetrics = (0, react_1.useMemo)(() => (0, nativeBridge_1.getInitialSafeAreaMetrics)(), []);
    const [unpaddedBottomInset, setUnpaddedBottomInset] = (0, react_1.useState)(0);
    const [imperativeEditable, setImperativeEditable] = (0, react_1.useState)(undefined);
    (0, react_1.useEffect)(() => {
        setImperativeEditable(undefined);
    }, [editable, readOnly]);
    const isEditable = !readOnly && (imperativeEditable ?? editable ?? true);
    const availableExportFormats = (0, react_1.useMemo)(() => (exportFormats.length > 0 ? exportFormats : ALL_EXPORT_FORMATS), [exportFormats]);
    const windowDims = (0, react_native_1.useWindowDimensions)();
    const measureRootBottomInset = (0, react_1.useCallback)(() => {
        if (!isMobile || dynamicHeight) {
            setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
            setRootBottomInWindow((prev) => (prev === null ? prev : null));
            return;
        }
        const node = rootViewRef.current;
        if (!node || typeof node.measureInWindow !== 'function')
            return;
        try {
            node.measureInWindow((_x, y, _w, h) => {
                if (!Number.isFinite(y) || !Number.isFinite(h) || h <= 0)
                    return;
                const viewBottom = Math.round(y + h);
                setRootBottomInWindow((prev) => prev !== null && Math.abs(prev - viewBottom) <= 1 ? prev : viewBottom);
                if (!initialSafeMetrics || initialSafeMetrics.insets.bottom <= 0) {
                    setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
                    return;
                }
                const sameOrientation = (initialSafeMetrics.frame.height >= initialSafeMetrics.frame.width) ===
                    (windowDims.height >= windowDims.width);
                if (!sameOrientation) {
                    setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
                    return;
                }
                const safeBottomLimit = initialSafeMetrics.frame.y +
                    initialSafeMetrics.frame.height -
                    initialSafeMetrics.insets.bottom;
                const overlap = Math.max(0, Math.round(viewBottom - safeBottomLimit));
                const needed = Math.min(initialSafeMetrics.insets.bottom, overlap);
                setUnpaddedBottomInset((prev) => (Math.abs(prev - needed) <= 1 ? prev : needed));
            });
        }
        catch (_) { }
    }, [dynamicHeight, initialSafeMetrics, isMobile, windowDims.height, windowDims.width]);
    (0, react_1.useEffect)(() => {
        measureRootBottomInset();
    }, [measureRootBottomInset]);
    const flattenedEditorStyle = (0, react_1.useMemo)(() => react_native_1.StyleSheet.flatten(editorStyle) || undefined, [editorStyle]);
    const defaultSurfaceBg = isDark ? '#09090b' : '#ffffff';
    const bgColor = backgroundColor ?? defaultSurfaceBg;
    const editorSurfaceBg = backgroundColor ??
        (typeof flattenedEditorStyle?.backgroundColor === 'string'
            ? flattenedEditorStyle.backgroundColor
            : undefined) ??
        defaultSurfaceBg;
    const cardBg = isDark ? '#18181b' : '#ffffff';
    const surfaceBg = isDark ? '#27272a' : '#f8fafc';
    const textColor = isDark ? '#f4f4f5' : '#09090b';
    const subtextColor = isDark ? '#a1a1aa' : '#64748b';
    const borderColor = isDark ? '#27272a' : '#e2e8f0';
    const activeColor = isDark ? '#4338ca' : '#6366f1';
    // Root measurement & directional tooltip state (Web hover)
    const rootViewRef = (0, react_1.useRef)(null);
    const webImportInputRef = (0, react_1.useRef)(null);
    const hoveredTooltipIdRef = (0, react_1.useRef)(null);
    const [activeTooltip, setActiveTooltip] = (0, react_1.useState)(null);
    const [rootRect, setRootRect] = (0, react_1.useState)(null);
    const handleTooltipHoverStart = (0, react_1.useCallback)((id) => {
        hoveredTooltipIdRef.current = id;
    }, []);
    const handleShowTooltip = (0, react_1.useCallback)((payload) => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        if (hoveredTooltipIdRef.current !== null && hoveredTooltipIdRef.current !== payload.id) {
            return;
        }
        hoveredTooltipIdRef.current = payload.id;
        (0, LekhaToolbar_1.measureElementRect)(rootViewRef.current).then((measuredRoot) => {
            if (hoveredTooltipIdRef.current !== payload.id)
                return;
            if (measuredRoot)
                setRootRect(measuredRoot);
            setActiveTooltip(payload);
        });
    }, []);
    const handleHideTooltip = (0, react_1.useCallback)((id) => {
        if (!id || hoveredTooltipIdRef.current === id) {
            hoveredTooltipIdRef.current = null;
        }
        setActiveTooltip((prev) => {
            if (!prev)
                return null;
            if (!id || prev.id === id)
                return null;
            return prev;
        });
    }, []);
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web' || typeof window === 'undefined')
            return;
        const clearTooltips = () => {
            hoveredTooltipIdRef.current = null;
            setActiveTooltip(null);
        };
        window.addEventListener('blur', clearTooltips);
        return () => {
            window.removeEventListener('blur', clearTooltips);
        };
    }, []);
    // Compact single-row formatting toolbar theme (shared across Web & Mobile)
    const theme = (0, react_1.useMemo)(() => {
        const base = isDark ? tentap_editor_1.darkEditorTheme : tentap_editor_1.defaultEditorTheme;
        return {
            ...base,
            toolbar: {
                ...base.toolbar,
                toolbarBody: {
                    ...base.toolbar.toolbarBody,
                    flex: 1,
                    minWidth: 0,
                    height: isMobile ? 44 : 40,
                    minHeight: isMobile ? 44 : 40,
                    backgroundColor: isDark ? '#18181b' : '#ffffff',
                    borderTopWidth: 0,
                    borderBottomWidth: 0,
                    paddingHorizontal: 4,
                },
                toolbarButton: {
                    ...base.toolbar.toolbarButton,
                    paddingHorizontal: isMobile ? 6 : 5,
                    height: isMobile ? 44 : 40,
                    backgroundColor: isDark ? '#18181b' : '#ffffff',
                    alignItems: 'center',
                    justifyContent: 'center',
                },
                iconWrapper: {
                    ...base.toolbar.iconWrapper,
                    padding: 5,
                    borderRadius: 6,
                    backgroundColor: 'transparent',
                },
                iconWrapperActive: {
                    backgroundColor: isDark ? '#312e81' : '#e0e7ff',
                },
                iconWrapperDisabled: {
                    opacity: 0.58,
                },
                icon: {
                    height: 20,
                    width: 20,
                    tintColor: isDark ? '#e4e4e7' : '#334155',
                },
                iconActive: {
                    tintColor: isDark ? '#818cf8' : '#4f46e5',
                },
                iconDisabled: {
                    tintColor: isDark ? '#71717a' : '#94a3b8',
                },
                linkBarTheme: {
                    ...base.toolbar.linkBarTheme,
                    addLinkContainer: {
                        ...base.toolbar.linkBarTheme.addLinkContainer,
                        flex: 1,
                        flexDirection: 'row',
                        height: isMobile ? 44 : 40,
                        backgroundColor: cardBg,
                        borderTopWidth: 0,
                        borderBottomWidth: 0,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        gap: 6,
                        alignItems: 'center',
                    },
                    linkInput: {
                        ...base.toolbar.linkBarTheme.linkInput,
                        flex: 1,
                        height: 32,
                        backgroundColor: surfaceBg,
                        color: textColor,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        fontSize: 13.5,
                    },
                    placeholderTextColor: subtextColor,
                    doneButton: {
                        ...base.toolbar.linkBarTheme.doneButton,
                        backgroundColor: activeColor,
                        justifyContent: 'center',
                        alignItems: 'center',
                        height: 32,
                        paddingHorizontal: 12,
                        borderRadius: 6,
                    },
                    doneButtonText: {
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: '700',
                    },
                    linkToolbarButton: {
                        paddingHorizontal: 2,
                    },
                },
            },
            webview: {
                ...base.webview,
                backgroundColor: editorSurfaceBg,
            },
            webviewContainer: {
                ...base.webviewContainer,
                backgroundColor: editorSurfaceBg,
            },
        };
    }, [activeColor, borderColor, cardBg, editorSurfaceBg, isDark, isMobile, subtextColor, surfaceBg, textColor]);
    // Live word & character metrics (shown in bottom-right floating badge)
    const [stats, setStats] = (0, react_1.useState)({ words: 0, chars: 0 });
    const statsRef = (0, react_1.useRef)(stats);
    statsRef.current = stats;
    // CodeBlock active state (synced from EDITOR_STATS / bridge state)
    const [isCodeBlockActive, setIsCodeBlockActive] = (0, react_1.useState)(false);
    // Multi-tab collaborator presence state
    const [tabCollaborators, setTabCollaborators] = (0, react_1.useState)({});
    const instanceSenderIdRef = (0, react_1.useRef)((0, storage_1.createLekhaSenderId)());
    // Header action transient feedback states
    const [copySuccess, setCopySuccess] = (0, react_1.useState)(false);
    const [headerStatusMsg, setHeaderStatusMsg] = (0, react_1.useState)(null);
    const headerStatusTimerRef = (0, react_1.useRef)(null);
    const flashHeaderStatus = (0, react_1.useCallback)((msg) => {
        if (headerStatusTimerRef.current)
            clearTimeout(headerStatusTimerRef.current);
        setHeaderStatusMsg(msg);
        headerStatusTimerRef.current = setTimeout(() => {
            setHeaderStatusMsg(null);
        }, 2800);
    }, []);
    (0, react_1.useEffect)(() => {
        return () => {
            if (headerStatusTimerRef.current)
                clearTimeout(headerStatusTimerRef.current);
        };
    }, []);
    // Modals for YouTube Embed, Web Bookmark & Mobile Paste Import Fallback
    const videoUrlInputRef = (0, react_1.useRef)(null);
    const bookmarkUrlInputRef = (0, react_1.useRef)(null);
    const mobileImportInputRef = (0, react_1.useRef)(null);
    const [videoModalVisible, setVideoModalVisible] = (0, react_1.useState)(false);
    const [videoUrl, setVideoUrl] = (0, react_1.useState)('');
    const [videoTitle, setVideoTitle] = (0, react_1.useState)('');
    const [videoError, setVideoError] = (0, react_1.useState)(null);
    const [bookmarkModalVisible, setBookmarkModalVisible] = (0, react_1.useState)(false);
    const [bookmarkUrl, setBookmarkUrl] = (0, react_1.useState)('');
    const [bookmarkTitle, setBookmarkTitle] = (0, react_1.useState)('');
    const [bookmarkError, setBookmarkError] = (0, react_1.useState)(null);
    const [mobileImportModalVisible, setMobileImportModalVisible] = (0, react_1.useState)(false);
    const [mobileImportInput, setMobileImportInput] = (0, react_1.useState)('');
    const [mobileImportError, setMobileImportError] = (0, react_1.useState)(null);
    // Anchored Keyboard-Navigable Export Dropdown (No Auto-detect)
    const [exportDropdownVisible, setExportDropdownVisible] = (0, react_1.useState)(false);
    const [exportTriggerRect, setExportTriggerRect] = (0, react_1.useState)(null);
    const [highlightedExportIdx, setHighlightedExportIdx] = (0, react_1.useState)(0);
    const [exportBusyFormat, setExportBusyFormat] = (0, react_1.useState)(null);
    const [exportErrorMsg, setExportErrorMsg] = (0, react_1.useState)(null);
    const exportDropdownCardRef = (0, react_1.useRef)(null);
    const exportScrollRef = (0, react_1.useRef)(null);
    const exportRowRefs = (0, react_1.useRef)({});
    const exportRowLayoutsRef = (0, react_1.useRef)({});
    const exportScrollOffsetRef = (0, react_1.useRef)(0);
    const exportNavSourceRef = (0, react_1.useRef)('keyboard');
    const exportLastPointerPosRef = (0, react_1.useRef)(null);
    const highlightedExportIdxRef = (0, react_1.useRef)(highlightedExportIdx);
    highlightedExportIdxRef.current = highlightedExportIdx;
    // Refs to prevent stale closures (especially WebView onMessage on Web) & echo loops
    const hasUserEditedRef = (0, react_1.useRef)(false);
    const suppressedChangeCountRef = (0, react_1.useRef)(0);
    const suppressedChangeUntilRef = (0, react_1.useRef)(0);
    const lastHtmlRef = (0, react_1.useRef)(initialContent);
    const lastCanonicalContentRef = (0, react_1.useRef)(typeof initialContent === 'string' ? initialContent : JSON.stringify(initialContent));
    const lastJsonHashRef = (0, react_1.useRef)('');
    const typingIdleTimerRef = (0, react_1.useRef)(null);
    const onChangeRef = (0, react_1.useRef)(onChange);
    const onHtmlChangeRef = (0, react_1.useRef)(onHtmlChange);
    const onJsonChangeRef = (0, react_1.useRef)(onJsonChange);
    const onStatsChangeRef = (0, react_1.useRef)(onStatsChange);
    const onExportRef = (0, react_1.useRef)(onExport);
    const onImportRef = (0, react_1.useRef)(onImport);
    const onImportRequestRef = (0, react_1.useRef)(onImportRequest);
    const documentTitleRef = (0, react_1.useRef)(documentTitle);
    const isDarkRef = (0, react_1.useRef)(isDark);
    const mentionsRef = (0, react_1.useRef)(mentions);
    const wikiLinksRef = (0, react_1.useRef)(wikiLinks);
    const onMentionPressRef = (0, react_1.useRef)(onMentionPress);
    const onWikiLinkPressRef = (0, react_1.useRef)(onWikiLinkPress);
    const onOpenUrlRef = (0, react_1.useRef)(onOpenUrl);
    const onPresenceChangeRef = (0, react_1.useRef)(onPresenceChange);
    const isEditableRef = (0, react_1.useRef)(isEditable);
    const persistKeyRef = (0, react_1.useRef)(persistKey);
    const storageAdapterRef = (0, react_1.useRef)(storageAdapter);
    const effectiveMultiTabSyncRef = (0, react_1.useRef)(effectiveMultiTabSync);
    const userRef = (0, react_1.useRef)(user);
    onChangeRef.current = onChange;
    onHtmlChangeRef.current = onHtmlChange;
    onJsonChangeRef.current = onJsonChange;
    onStatsChangeRef.current = onStatsChange;
    onExportRef.current = onExport;
    onImportRef.current = onImport;
    onImportRequestRef.current = onImportRequest;
    documentTitleRef.current = documentTitle;
    isDarkRef.current = isDark;
    mentionsRef.current = mentions;
    wikiLinksRef.current = wikiLinks;
    onMentionPressRef.current = onMentionPress;
    onWikiLinkPressRef.current = onWikiLinkPress;
    onOpenUrlRef.current = onOpenUrl;
    onPresenceChangeRef.current = onPresenceChange;
    isEditableRef.current = isEditable;
    persistKeyRef.current = persistKey;
    storageAdapterRef.current = storageAdapter;
    effectiveMultiTabSyncRef.current = effectiveMultiTabSync;
    userRef.current = user;
    (0, react_1.useEffect)(() => {
        return () => {
            if (typingIdleTimerRef.current)
                clearTimeout(typingIdleTimerRef.current);
        };
    }, []);
    const emitLocalPresence = (0, react_1.useCallback)((isTyping, cursorOffset) => {
        const key = persistKeyRef.current;
        const activeUser = userRef.current;
        if (!key || !activeUser || !effectiveMultiTabSyncRef.current)
            return;
        (0, storage_1.broadcastLekhaPresence)(key, {
            user: activeUser,
            isTyping,
            cursorOffset,
            updatedAt: Date.now(),
        }, { senderId: instanceSenderIdRef.current });
    }, []);
    const handleBridgeChange = (0, react_1.useCallback)(() => {
        suppressedChangeCountRef.current = 0;
        suppressedChangeUntilRef.current = 0;
        hasUserEditedRef.current = true;
        onChangeRef.current?.();
        if (persistKeyRef.current && userRef.current && effectiveMultiTabSyncRef.current) {
            emitLocalPresence(true);
            if (typingIdleTimerRef.current)
                clearTimeout(typingIdleTimerRef.current);
            typingIdleTimerRef.current = setTimeout(() => {
                emitLocalPresence(false);
            }, 1400);
        }
    }, [emitLocalPresence]);
    // Initialize editor bridge with custom bundled TipTap runtime, frame-0 CSS & boot config (memoized once!)
    const initialCustomSource = (0, react_1.useMemo)(() => {
        const initialThemeCss = (0, lekhaTheme_1.getLekhaThemeCss)(isDark, {
            isMobile,
            placeholder,
            backgroundColor: editorSurfaceBg,
            contentPadding,
            minHeight,
            dynamicHeight,
            customCss,
        });
        return injectLekhaBootIntoHtml(editorHtml_1.editorHtml, initialThemeCss, {
            mentions,
            wikiLinks,
            isMobile,
            useHostInlineMenu: true,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const editor = (0, tentap_editor_1.useEditorBridge)({
        customSource: initialCustomSource,
        autofocus,
        dynamicHeight,
        editable: isEditable,
        rpcTimeoutMs: RPC_SAFETY_TIMEOUT_MS,
        mergeStyles: true,
        avoidIosKeyboard: true,
        scrollBottomOffset: dynamicHeight ? 0 : 24,
        theme: theme,
        initialContent,
        onChange: handleBridgeChange,
    });
    const bridgeController = editor?.[TENTAP_CONTROLLER_SYMBOL];
    const bridgeEditorIdRef = (0, react_1.useRef)(bridgeController?.editorId);
    bridgeEditorIdRef.current = bridgeController?.editorId;
    const refreshStats = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        (function() {
          try {
            if (typeof window.tiptapEmitStats === 'function') {
              window.tiptapEmitStats();
            }
          } catch (_) {}
        })();
        true;
      `);
    }, [editor]);
    const html = (0, tentap_editor_1.useEditorContent)(editor, {
        type: 'html',
        debounceInterval: 150,
    });
    const jsonDoc = (0, tentap_editor_1.useEditorContent)(editor, {
        type: 'json',
        debounceInterval: 150,
    });
    (0, react_1.useEffect)(() => {
        if (html === undefined)
            return;
        const inSuppressionWindow = suppressedChangeCountRef.current > 0 || Date.now() < suppressedChangeUntilRef.current;
        if (inSuppressionWindow) {
            lastHtmlRef.current = html;
            lastCanonicalContentRef.current = html;
            if (suppressedChangeCountRef.current > 0) {
                suppressedChangeCountRef.current -= 1;
            }
            return;
        }
        if (hasUserEditedRef.current && html !== lastHtmlRef.current) {
            lastHtmlRef.current = html;
            lastCanonicalContentRef.current = html;
            onHtmlChangeRef.current?.(html);
            if (persistKeyRef.current) {
                (0, storage_1.saveLekhaDoc)(persistKeyRef.current, html, {
                    format: 'html',
                    adapter: storageAdapterRef.current,
                    senderId: instanceSenderIdRef.current,
                    broadcast: effectiveMultiTabSyncRef.current,
                });
            }
        }
    }, [html]);
    (0, react_1.useEffect)(() => {
        if (!jsonDoc)
            return;
        let serialized = '';
        try {
            serialized = JSON.stringify(jsonDoc);
        }
        catch {
            return;
        }
        const inSuppressionWindow = suppressedChangeCountRef.current > 0 || Date.now() < suppressedChangeUntilRef.current;
        if (inSuppressionWindow) {
            lastJsonHashRef.current = serialized;
            return;
        }
        if (hasUserEditedRef.current && serialized !== lastJsonHashRef.current) {
            lastJsonHashRef.current = serialized;
            onJsonChangeRef.current?.(jsonDoc);
        }
    }, [jsonDoc]);
    // Safe document readers & exporters with RPC timeout guard
    const readCurrentHTML = (0, react_1.useCallback)(async () => {
        try {
            const value = await withRpcTimeout(editor.getHTML(), RPC_SAFETY_TIMEOUT_MS);
            return typeof value === 'string' ? value : lastHtmlRef.current || '<p></p>';
        }
        catch (_) {
            return lastHtmlRef.current || '<p></p>';
        }
    }, [editor]);
    const readCurrentJSON = (0, react_1.useCallback)(async () => {
        try {
            const value = await withRpcTimeout(editor.getJSON(), RPC_SAFETY_TIMEOUT_MS);
            return (value && typeof value === 'object' ? value : { type: 'doc', content: [] });
        }
        catch (_) {
            return { type: 'doc', content: [] };
        }
    }, [editor]);
    const readCurrentText = (0, react_1.useCallback)(async () => {
        try {
            const value = await withRpcTimeout(editor.getText(), RPC_SAFETY_TIMEOUT_MS);
            if (typeof value === 'string')
                return value;
        }
        catch (_) { }
        const currentHtml = await readCurrentHTML();
        return (0, serializers_1.htmlToPlainText)(currentHtml);
    }, [editor, readCurrentHTML]);
    const performExportDocument = (0, react_1.useCallback)(async (format = 'markdown', options) => {
        const [htmlRes, jsonRes, textRes] = await Promise.allSettled([
            readCurrentHTML(),
            readCurrentJSON(),
            readCurrentText(),
        ]);
        const currentHtml = htmlRes.status === 'fulfilled' ? htmlRes.value : lastHtmlRef.current || '<p></p>';
        const tiptapJson = jsonRes.status === 'fulfilled' ? jsonRes.value : undefined;
        const plainText = textRes.status === 'fulfilled' ? textRes.value : undefined;
        return (0, serializers_1.buildExportPayloadAsync)({
            format,
            html: currentHtml,
            tiptapJson,
            text: plainText,
            stats: statsRef.current,
            title: options?.title ?? documentTitleRef.current,
            isDark: isDarkRef.current,
            standaloneHtml: options?.standaloneHtml,
        });
    }, [readCurrentHTML, readCurrentJSON, readCurrentText]);
    const applySetContent = (0, react_1.useCallback)((content, options) => {
        const emitChange = options?.emitChange ?? true;
        if (emitChange) {
            suppressedChangeCountRef.current = 0;
            suppressedChangeUntilRef.current = 0;
            hasUserEditedRef.current = true;
        }
        else {
            suppressedChangeCountRef.current += 2;
            suppressedChangeUntilRef.current = Date.now() + 500;
            if (typeof content === 'string') {
                lastHtmlRef.current = content;
                lastCanonicalContentRef.current = content;
            }
            else if (content && typeof content === 'object') {
                try {
                    const serialized = JSON.stringify(content);
                    lastJsonHashRef.current = serialized;
                    lastCanonicalContentRef.current = serialized;
                }
                catch (_) { }
            }
        }
        editor.setContent(content, { emitUpdate: emitChange });
        refreshStats();
    }, [editor, refreshStats]);
    const applyRemoteContent = (0, react_1.useCallback)((content) => {
        if (typeof content === 'string') {
            if (content === lastHtmlRef.current || content === lastCanonicalContentRef.current) {
                return;
            }
        }
        else if (content && typeof content === 'object') {
            try {
                const serialized = JSON.stringify(content);
                if (serialized === lastJsonHashRef.current || serialized === lastCanonicalContentRef.current) {
                    return;
                }
            }
            catch (_) { }
        }
        suppressedChangeCountRef.current += 2;
        suppressedChangeUntilRef.current = Date.now() + 500;
        if (typeof content === 'string') {
            lastHtmlRef.current = content;
            lastCanonicalContentRef.current = content;
        }
        else if (content && typeof content === 'object') {
            try {
                const serialized = JSON.stringify(content);
                lastJsonHashRef.current = serialized;
                lastCanonicalContentRef.current = serialized;
            }
            catch (_) { }
        }
        if (editor.injectJS) {
            editor.injectJS(`
            (function() {
              try {
                var nextContent = ${JSON.stringify(content)};
                if (typeof window.tiptapApplyRemoteContent === 'function') {
                  window.tiptapApplyRemoteContent(nextContent);
                  return;
                }
                if (window.tiptapEditor && !window.tiptapEditor.isDestroyed) {
                  window.tiptapEditor.commands.setContent(nextContent, { emitUpdate: false });
                  if (typeof window.tiptapEmitStats === 'function') {
                    window.tiptapEmitStats();
                  }
                }
              } catch (_) {}
            })();
            true;
          `);
            return;
        }
        applySetContent(content, { emitChange: false });
    }, [applySetContent, editor]);
    // Persistence hydration + Multi-tab / In-process sync subscription
    (0, react_1.useEffect)(() => {
        if (!persistKey)
            return;
        let cancelled = false;
        const syncLoaded = (0, storage_1.loadLekhaDoc)(persistKey, storageAdapter);
        if (syncLoaded && syncLoaded.content !== undefined && !hasUserEditedRef.current) {
            applyRemoteContent(syncLoaded.content);
        }
        else {
            (0, storage_1.loadLekhaDocAsync)(persistKey, storageAdapter).then((asyncLoaded) => {
                if (cancelled || !asyncLoaded || asyncLoaded.content === undefined)
                    return;
                if (!hasUserEditedRef.current) {
                    applyRemoteContent(asyncLoaded.content);
                }
            });
        }
        let unsubscribe = () => { };
        if (effectiveMultiTabSync) {
            unsubscribe = (0, storage_1.subscribeLekhaSync)(persistKey, (event) => {
                if (event.type === 'doc') {
                    applyRemoteContent(event.content);
                }
                else if (event.type === 'clear') {
                    applyRemoteContent('<p></p>');
                }
                else if (event.type === 'presence') {
                    const p = event.presence;
                    if (!p?.user?.id)
                        return;
                    if (userRef.current && p.user.id === userRef.current.id)
                        return;
                    setTabCollaborators((prev) => ({
                        ...prev,
                        [p.user.id]: p,
                    }));
                    onPresenceChangeRef.current?.(p);
                }
            }, { senderId: instanceSenderIdRef.current });
        }
        return () => {
            cancelled = true;
            unsubscribe();
            (0, storage_1.flushLekhaDoc)(persistKey);
        };
    }, [applyRemoteContent, effectiveMultiTabSync, persistKey, storageAdapter]);
    // Periodically prune stale tab collaborator presence badges
    (0, react_1.useEffect)(() => {
        if (Object.keys(tabCollaborators).length === 0)
            return;
        const interval = setInterval(() => {
            const now = Date.now();
            setTabCollaborators((prev) => {
                let changed = false;
                const next = {};
                for (const [uid, col] of Object.entries(prev)) {
                    if (!col.updatedAt || now - col.updatedAt < PRESENCE_STALE_MS) {
                        next[uid] = col;
                    }
                    else {
                        changed = true;
                    }
                }
                return changed ? next : prev;
            });
        }, 10000);
        return () => clearInterval(interval);
    }, [tabCollaborators]);
    const performImportDocument = (0, react_1.useCallback)(async (input, options) => {
        const format = options?.format ?? 'auto';
        const mode = options?.mode ?? 'replace';
        const emitChange = options?.emitChange ?? true;
        const parsed = await (0, serializers_1.parseImportedDocumentAsync)(input, format, {
            mentions: mentionsRef.current,
            wikiLinks: wikiLinksRef.current,
        });
        const payloadForEditor = parsed.tiptapJson ?? parsed.html;
        if (mode === 'insert') {
            if (emitChange) {
                hasUserEditedRef.current = true;
            }
            editor.insertContent(payloadForEditor);
            refreshStats();
        }
        else {
            applySetContent(payloadForEditor, { emitChange });
        }
        const result = {
            format: parsed.format,
            mode,
            html: parsed.html,
            tiptapJson: parsed.tiptapJson,
            title: parsed.title,
        };
        onImportRef.current?.(result);
        return result;
    }, [applySetContent, editor, refreshStats]);
    const copyBtnRef = (0, react_1.useRef)(null);
    const importBtnRef = (0, react_1.useRef)(null);
    const exportBtnRef = (0, react_1.useRef)(null);
    const showToolbarBtnRef = (0, react_1.useRef)(null);
    const editorSurfaceRef = (0, react_1.useRef)(null);
    const [toolbarHidden, setToolbarHidden] = (0, react_1.useState)(Boolean(initialToolbarHidden));
    const toolbarHiddenRef = (0, react_1.useRef)(toolbarHidden);
    toolbarHiddenRef.current = toolbarHidden;
    const onToolbarHiddenChangeRef = (0, react_1.useRef)(onToolbarHiddenChange);
    onToolbarHiddenChangeRef.current = onToolbarHiddenChange;
    const canShowToolbarToggle = showToolbarToggle && isEditable && effectiveToolbarPosition !== 'hidden';
    const isToolbarActuallyHidden = canShowToolbarToggle && toolbarHidden;
    const canShowToolbarToggleRef = (0, react_1.useRef)(canShowToolbarToggle);
    canShowToolbarToggleRef.current = canShowToolbarToggle;
    const [inlineMenuState, setInlineMenuState] = (0, react_1.useState)(null);
    const [editorSurfaceRect, setEditorSurfaceRect] = (0, react_1.useState)(null);
    const [inlineRootRect, setInlineRootRect] = (0, react_1.useState)(null);
    const webInlineMenuHostRef = (0, react_1.useRef)(null);
    const editorBridgeRef = (0, react_1.useRef)(editor);
    editorBridgeRef.current = editor;
    const closeInlineMenuInWebView = (0, react_1.useCallback)(() => {
        setInlineMenuState(null);
        editor.injectJS?.('if (window.tiptapCloseInlineMenu) { window.tiptapCloseInlineMenu(); } true;');
    }, [editor]);
    const closeInlineMenuInWebViewRef = (0, react_1.useRef)(closeInlineMenuInWebView);
    closeInlineMenuInWebViewRef.current = closeInlineMenuInWebView;
    const setToolbarHiddenState = (0, react_1.useCallback)((next) => {
        if (next) {
            handleHideTooltip();
            closeInlineMenuInWebViewRef.current();
        }
        else {
            handleHideTooltip('tb-show-toolbar');
        }
        toolbarHiddenRef.current = next;
        setToolbarHidden(next);
        onToolbarHiddenChangeRef.current?.(next);
    }, [handleHideTooltip]);
    const handleToggleToolbarHidden = (0, react_1.useCallback)(() => {
        setToolbarHiddenState(!toolbarHiddenRef.current);
    }, [setToolbarHiddenState]);
    const handleToggleToolbarHiddenRef = (0, react_1.useRef)(handleToggleToolbarHidden);
    handleToggleToolbarHiddenRef.current = handleToggleToolbarHidden;
    const restoreEditorFocusAfterDialog = (0, react_1.useCallback)(() => {
        if (!isMobile || !isKeyboardUpRef.current)
            return;
        editor.webviewRef?.current?.requestFocus?.();
        editor.focus?.(null);
    }, [editor, isMobile]);
    const openExportModal = (0, react_1.useCallback)((defaultFormat) => {
        closeInlineMenuInWebView();
        setActiveTooltip(null);
        if (isMobile) {
            react_native_1.Keyboard.dismiss();
        }
        setExportErrorMsg(null);
        setExportBusyFormat(null);
        const initialIdx = defaultFormat
            ? Math.max(0, availableExportFormats.indexOf(defaultFormat))
            : 0;
        exportNavSourceRef.current = 'keyboard';
        exportLastPointerPosRef.current = null;
        exportScrollOffsetRef.current = 0;
        setHighlightedExportIdx(initialIdx);
        (0, LekhaToolbar_1.measureElementRect)(exportBtnRef.current).then((rect) => {
            setExportTriggerRect(rect);
            setExportDropdownVisible(true);
        });
    }, [availableExportFormats, closeInlineMenuInWebView, isMobile]);
    const toggleExportDropdown = (0, react_1.useCallback)(() => {
        if (exportDropdownVisible) {
            setExportDropdownVisible(false);
            return;
        }
        openExportModal();
    }, [exportDropdownVisible, openExportModal]);
    // Direct 1-click Import handler (Web native file input / Mobile custom picker or paste sheet)
    const handleDirectImportPress = (0, react_1.useCallback)(async () => {
        if (!isEditableRef.current)
            return;
        closeInlineMenuInWebView();
        setActiveTooltip(null);
        if (onImportRequestRef.current) {
            try {
                const picked = await onImportRequestRef.current();
                if (!picked)
                    return;
                if (typeof picked === 'string' ||
                    picked instanceof ArrayBuffer ||
                    picked instanceof Uint8Array) {
                    const res = await performImportDocument(picked, { format: 'auto', mode: 'replace' });
                    flashHeaderStatus(`✓ Imported ${res.format.toUpperCase()}`);
                }
                else {
                    const pickedFormat = picked.format ?? inferFormatFromFilename(picked.filename) ?? 'auto';
                    const res = await performImportDocument(picked.content, {
                        format: pickedFormat,
                        mode: picked.mode ?? 'replace',
                    });
                    flashHeaderStatus(`✓ Imported ${picked.filename || res.format.toUpperCase()}`);
                }
            }
            catch (err) {
                showLekhaAlert('Import Failed', err?.message || 'Unable to import selected file.');
            }
            return;
        }
        if (react_native_1.Platform.OS === 'web' && webImportInputRef.current) {
            try {
                webImportInputRef.current.click();
                return;
            }
            catch (_) { }
        }
        if (react_native_1.Platform.OS !== 'web') {
            react_native_1.Keyboard.dismiss();
            try {
                const picked = await (0, nativeBridge_1.pickMobileDocument)();
                if (picked.status === 'canceled')
                    return;
                if (picked.status === 'picked') {
                    const inferred = inferFormatFromFilename(picked.file.name);
                    const resolvedFormat = (0, serializers_1.detectDocxBinary)(picked.file.bytes) ? 'docx' : inferred;
                    const res = await performImportDocument(picked.file.bytes, {
                        format: resolvedFormat,
                        mode: 'replace',
                        emitChange: true,
                    });
                    flashHeaderStatus(`✓ Imported ${picked.file.name || res.format.toUpperCase()}`);
                    return;
                }
            }
            catch (err) {
                showLekhaAlert('Import Failed', err?.message || 'Unable to import selected file.');
                return;
            }
        }
        // Fallback Quick Import sheet when no native file picker is available (e.g. bare RN without Expo)
        setMobileImportError(null);
        setMobileImportModalVisible(true);
    }, [closeInlineMenuInWebView, flashHeaderStatus, performImportDocument]);
    const handleCloseMobileImportModal = (0, react_1.useCallback)(() => {
        setMobileImportInput('');
        setMobileImportError(null);
        setMobileImportModalVisible(false);
        restoreEditorFocusAfterDialog();
    }, [restoreEditorFocusAfterDialog]);
    const handleConfirmMobileImport = async () => {
        const raw = mobileImportInput.trim();
        if (!raw) {
            setMobileImportError('Paste Markdown, JSON, HTML, or text content to import.');
            return;
        }
        try {
            const res = await performImportDocument(raw, { format: 'auto', mode: 'replace' });
            handleCloseMobileImportModal();
            flashHeaderStatus(`✓ Imported ${res.format.toUpperCase()}`);
        }
        catch (err) {
            setMobileImportError(err?.message || 'Unable to parse pasted document.');
        }
    };
    const openImportModal = (0, react_1.useCallback)(() => {
        handleDirectImportPress();
    }, [handleDirectImportPress]);
    (0, react_1.useImperativeHandle)(ref, () => ({
        getHTML: readCurrentHTML,
        getJSON: readCurrentJSON,
        getText: readCurrentText,
        getMarkdown: async () => (0, serializers_1.htmlToMarkdown)(await readCurrentHTML()),
        exportDocument: performExportDocument,
        setContent: applySetContent,
        applyRemoteContent,
        setEditable: (nextEditable) => {
            setImperativeEditable(nextEditable);
            editor.setEditable?.(nextEditable);
        },
        setToolbarHidden: (nextHidden) => {
            setToolbarHiddenState(Boolean(nextHidden));
        },
        importDocument: performImportDocument,
        insertContent: (content) => {
            hasUserEditedRef.current = true;
            editor.insertContent(content);
            refreshStats();
        },
        clear: (options) => applySetContent('<p></p>', options),
        focus: (pos) => editor.focus(pos ?? null),
        blur: () => editor.blur(),
        openExportModal,
        openImportModal,
    }), [
        applyRemoteContent,
        applySetContent,
        editor,
        openExportModal,
        openImportModal,
        performExportDocument,
        performImportDocument,
        readCurrentHTML,
        readCurrentJSON,
        readCurrentText,
        refreshStats,
        setToolbarHiddenState,
    ]);
    // Inject dynamic theme styling immediately whenever dark mode, surface styling, padding, or placeholder changes
    const applyTheme = (0, react_1.useCallback)(() => {
        const css = (0, lekhaTheme_1.getLekhaThemeCss)(isDark, {
            isMobile,
            placeholder,
            backgroundColor: editorSurfaceBg,
            contentPadding,
            minHeight,
            dynamicHeight,
            customCss,
        });
        if (editor.injectCSS) {
            editor.injectCSS(css, 'rn-lekha-theme-css');
        }
    }, [
        isDark,
        isMobile,
        placeholder,
        editorSurfaceBg,
        contentPadding,
        minHeight,
        dynamicHeight,
        customCss,
        editor,
    ]);
    // Sync custom mentions, wikiLinks, host overlay mode & mobile mode to the inline menu runtime
    const applySuggestions = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapSetSuggestions) {
          window.tiptapSetSuggestions(${JSON.stringify({
            mentions,
            wikiLinks,
            isMobile,
            useHostInlineMenu: true,
        })});
        }
        true;
      `);
    }, [editor, isMobile, mentions, wikiLinks]);
    const applyThemeRef = (0, react_1.useRef)(applyTheme);
    const applySuggestionsRef = (0, react_1.useRef)(applySuggestions);
    applyThemeRef.current = applyTheme;
    applySuggestionsRef.current = applySuggestions;
    // Apply theme & suggestions immediately (no 150ms flash)
    (0, react_1.useEffect)(() => {
        applyTheme();
        applySuggestions();
    }, [applyTheme, applySuggestions]);
    // Central processor for messages from TipTap web runtime (always reads fresh refs)
    const processEditorData = (0, react_1.useCallback)((data) => {
        if (!data || !data.type)
            return;
        const payload = data.payload && typeof data.payload === 'object' && !Array.isArray(data.payload)
            ? data.payload
            : data;
        if (data.type === 'EDITOR_READY') {
            applyThemeRef.current();
            applySuggestionsRef.current();
        }
        else if (data.type === 'EDITOR_STATS') {
            const nextStats = {
                words: payload.words || 0,
                chars: payload.chars || 0,
            };
            setStats(nextStats);
            if (typeof payload.isCodeBlockActive === 'boolean') {
                setIsCodeBlockActive(payload.isCodeBlockActive);
            }
            onStatsChangeRef.current?.(nextStats);
        }
        else if (data.type === 'OPEN_BOOKMARK_MODAL') {
            if (!isEditableRef.current)
                return;
            closeInlineMenuInWebViewRef.current();
            setBookmarkError(null);
            setBookmarkModalVisible(true);
        }
        else if (data.type === 'OPEN_YOUTUBE_MODAL') {
            if (!isEditableRef.current)
                return;
            closeInlineMenuInWebViewRef.current();
            setVideoError(null);
            setVideoModalVisible(true);
        }
        else if (data.type === 'WIKILINK_CLICK') {
            const title = payload.title ?? data.title;
            const pageId = payload.pageId ?? data.pageId;
            if (onWikiLinkPressRef.current) {
                onWikiLinkPressRef.current({ title, pageId });
            }
            else {
                showLekhaAlert('Internal Note', `Linked page: ${title}`);
            }
        }
        else if (data.type === 'MENTION_CLICK') {
            const id = payload.id ?? data.id;
            const label = payload.label ?? data.label;
            if (onMentionPressRef.current) {
                onMentionPressRef.current({ id, label });
            }
            else {
                showLekhaAlert('Member Mention', `@${label || id}`);
            }
        }
        else if (data.type === 'OPEN_URL') {
            const rawUrl = payload.url ?? data.url;
            if (!rawUrl)
                return;
            const safeUrl = (0, LekhaToolbar_1.sanitizeExternalUrl)(rawUrl, { allowMailtoTel: true });
            if (!safeUrl)
                return;
            if (onOpenUrlRef.current) {
                onOpenUrlRef.current(safeUrl);
            }
            else if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
                window.open(safeUrl, '_blank', 'noopener,noreferrer');
            }
            else {
                react_native_1.Linking.openURL(safeUrl).catch(() => { });
            }
        }
        else if (data.type === 'TOGGLE_TOOLBAR') {
            if (canShowToolbarToggleRef.current) {
                handleToggleToolbarHiddenRef.current();
            }
        }
        else if (data.type === 'COPY_TEXT') {
            const textToCopy = typeof payload.text === 'string' ? payload.text : '';
            if (textToCopy) {
                void copyStringToClipboard(textToCopy);
            }
        }
        else if (data.type === 'INLINE_MENU_STATE') {
            if (!payload.open) {
                setInlineMenuState(null);
                return;
            }
            const rawRect = payload.caretRect || {};
            const nextState = {
                open: true,
                mode: payload.mode === 'mention' || payload.mode === 'wikilink'
                    ? payload.mode
                    : 'slash',
                triggerChar: payload.triggerChar === '/' ||
                    payload.triggerChar === '@' ||
                    payload.triggerChar === '[[' ||
                    payload.triggerChar === '#'
                    ? payload.triggerChar
                    : null,
                query: typeof payload.query === 'string' ? payload.query : '',
                selectedIndex: typeof payload.selectedIndex === 'number' ? payload.selectedIndex : 0,
                caretRect: {
                    left: typeof rawRect.left === 'number' ? rawRect.left : 24,
                    caretLeft: typeof rawRect.caretLeft === 'number'
                        ? rawRect.caretLeft
                        : typeof rawRect.left === 'number'
                            ? rawRect.left
                            : 24,
                    top: typeof rawRect.top === 'number' ? rawRect.top : 24,
                    bottom: typeof rawRect.bottom === 'number' ? rawRect.bottom : 48,
                    right: typeof rawRect.right === 'number' ? rawRect.right : 24,
                    lineHeight: typeof rawRect.lineHeight === 'number' ? rawRect.lineHeight : 24,
                },
                items: Array.isArray(payload.items) ? payload.items : [],
            };
            setInlineMenuState(nextState);
            (0, LekhaToolbar_1.measureElementRect)(editorSurfaceRef.current).then((rect) => {
                if (rect)
                    setEditorSurfaceRect(rect);
            });
            if (react_native_1.Platform.OS !== 'web') {
                (0, LekhaToolbar_1.measureElementRect)(rootViewRef.current).then((rect) => {
                    if (rect)
                        setInlineRootRect(rect);
                });
            }
        }
    }, []);
    const processEditorDataRef = (0, react_1.useRef)(processEditorData);
    processEditorDataRef.current = processEditorData;
    // Stable callback so @10play/react-native-web-webview's [] useEffect never holds a stale closure,
    // plus strict JSON envelope & editorId isolation for multi-instance safety.
    const handleWebViewMessage = (0, react_1.useCallback)((event) => {
        try {
            const raw = event?.nativeEvent?.data;
            if (typeof raw !== 'string')
                return;
            const data = JSON.parse(raw);
            if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.type !== 'string') {
                return;
            }
            const expectedEditorId = bridgeEditorIdRef.current;
            if (expectedEditorId) {
                const matchesEditorId = data.editorId === expectedEditorId;
                const matchesBridgeId = data.editorId === undefined && data.bridgeId === expectedEditorId;
                if (!matchesEditorId && !matchesBridgeId)
                    return;
            }
            processEditorDataRef.current(data);
        }
        catch (_) { }
    }, []);
    const handleCloseYoutubeModal = (0, react_1.useCallback)(() => {
        setVideoUrl('');
        setVideoTitle('');
        setVideoError(null);
        setVideoModalVisible(false);
        restoreEditorFocusAfterDialog();
    }, [restoreEditorFocusAfterDialog]);
    const handleInsertYoutube = (0, react_1.useCallback)(() => {
        const cleanUrl = (0, LekhaToolbar_1.sanitizeExternalUrl)(videoUrl.trim(), { allowMailtoTel: false });
        if (!cleanUrl || !extractYoutubeVideoId(cleanUrl)) {
            setVideoError('Enter a valid YouTube video URL (e.g. youtube.com/watch?v=... or youtu.be/...).');
            return;
        }
        const cleanTitle = videoTitle.trim();
        editor.injectJS?.(`
        if (window.tiptapInsertYoutube) {
          window.tiptapInsertYoutube(${JSON.stringify(cleanUrl)}, ${JSON.stringify(cleanTitle)});
        }
        true;
      `);
        handleCloseYoutubeModal();
    }, [editor, handleCloseYoutubeModal, videoTitle, videoUrl]);
    const handleInsertCodeBlock = (0, react_1.useCallback)((lang = 'typescript') => {
        editor.injectJS?.(`
          if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
          if (window.tiptapInsertCodeBlock) {
            window.tiptapInsertCodeBlock(${JSON.stringify(lang)});
          }
          true;
        `);
    }, [editor]);
    const handleInsertCallout = (0, react_1.useCallback)((type = 'info') => {
        editor.injectJS?.(`
          if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
          if (window.tiptapInsertCallout) {
            window.tiptapInsertCallout(${JSON.stringify(type)});
          }
          true;
        `);
    }, [editor]);
    const handleInsertToggle = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
        if (window.tiptapInsertToggle) {
          window.tiptapInsertToggle();
        }
        true;
      `);
    }, [editor]);
    const handleCloseBookmarkModal = (0, react_1.useCallback)(() => {
        setBookmarkUrl('');
        setBookmarkTitle('');
        setBookmarkError(null);
        setBookmarkModalVisible(false);
        restoreEditorFocusAfterDialog();
    }, [restoreEditorFocusAfterDialog]);
    const handleInsertBookmark = (0, react_1.useCallback)(() => {
        const raw = bookmarkUrl.trim();
        const safeUrl = raw
            ? (0, LekhaToolbar_1.sanitizeExternalUrl)(raw, { allowMailtoTel: false })
            : 'https://linear.app';
        if (!safeUrl) {
            setBookmarkError('Enter a valid http:// or https:// URL.');
            return;
        }
        const title = bookmarkTitle.trim() || safeUrl;
        editor.injectJS?.(`
        if (window.tiptapInsertBookmark) {
          window.tiptapInsertBookmark(${JSON.stringify(safeUrl)}, ${JSON.stringify(title)});
        }
        true;
      `);
        handleCloseBookmarkModal();
    }, [bookmarkTitle, bookmarkUrl, editor, handleCloseBookmarkModal]);
    const handleOpenMentionMenu = (0, react_1.useCallback)(() => {
        editor.focus?.(null);
        editor.injectJS?.(`
        if (window.tiptapOpenMentionMenu) {
          window.tiptapOpenMentionMenu();
        }
        true;
      `);
    }, [editor]);
    const handleOpenWikiLinkMenu = (0, react_1.useCallback)(() => {
        editor.focus?.(null);
        editor.injectJS?.(`
        if (window.tiptapOpenWikiLinkMenu) {
          window.tiptapOpenWikiLinkMenu();
        }
        true;
      `);
    }, [editor]);
    // Ensure modal URL/import TextInput immediately holds native focus without dropping the active keyboard
    (0, react_1.useEffect)(() => {
        const targetRef = videoModalVisible
            ? videoUrlInputRef
            : bookmarkModalVisible
                ? bookmarkUrlInputRef
                : mobileImportModalVisible
                    ? mobileImportInputRef
                    : null;
        if (!targetRef)
            return;
        let cancelled = false;
        const ensureFocus = () => {
            if (cancelled)
                return;
            const input = targetRef.current;
            if (input && typeof input.focus === 'function' && !input.isFocused?.()) {
                input.focus();
            }
        };
        const rafId = typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame(ensureFocus)
            : setTimeout(ensureFocus, 0);
        const fallbackTimer = setTimeout(ensureFocus, 60);
        return () => {
            cancelled = true;
            if (typeof cancelAnimationFrame === 'function' && typeof rafId === 'number') {
                cancelAnimationFrame(rafId);
            }
            else {
                clearTimeout(rafId);
            }
            clearTimeout(fallbackTimer);
        };
    }, [bookmarkModalVisible, mobileImportModalVisible, videoModalVisible]);
    // Hardware Back dismissal for in-tree mobile overlays on Android
    const useInTreeInputOverlay = isMobile && !dynamicHeight;
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'android' || !useInTreeInputOverlay)
            return;
        if (!videoModalVisible && !bookmarkModalVisible && !mobileImportModalVisible)
            return;
        const sub = react_native_1.BackHandler.addEventListener('hardwareBackPress', () => {
            if (videoModalVisible)
                handleCloseYoutubeModal();
            else if (bookmarkModalVisible)
                handleCloseBookmarkModal();
            else if (mobileImportModalVisible)
                handleCloseMobileImportModal();
            return true;
        });
        return () => sub.remove();
    }, [
        bookmarkModalVisible,
        handleCloseBookmarkModal,
        handleCloseMobileImportModal,
        handleCloseYoutubeModal,
        mobileImportModalVisible,
        useInTreeInputOverlay,
        videoModalVisible,
    ]);
    // Keep Web host inline menu portal synced with document.body (escapes compact/overflow-hidden containers)
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        if (!webInlineMenuHostRef.current) {
            webInlineMenuHostRef.current = (0, inlineMenuWebHost_1.createWebInlineMenuHost)({
                onSelect: (itemId) => {
                    editorBridgeRef.current.injectJS?.(`if (window.tiptapSelectInlineMenuItem) { window.tiptapSelectInlineMenuItem(${JSON.stringify(itemId)}); } true;`);
                },
                onHover: (idx) => {
                    editorBridgeRef.current.injectJS?.(`if (window.tiptapHoverInlineMenuItem) { window.tiptapHoverInlineMenuItem(${Number(idx)}); } true;`);
                },
                onClose: () => {
                    closeInlineMenuInWebViewRef.current();
                },
            });
        }
        return () => {
            webInlineMenuHostRef.current?.destroy();
            webInlineMenuHostRef.current = null;
        };
    }, []);
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web' || !webInlineMenuHostRef.current)
            return;
        webInlineMenuHostRef.current.update({
            state: inlineMenuState,
            anchorEl: editorSurfaceRef.current,
            isDark,
        });
    }, [inlineMenuState, isDark, editorSurfaceRect]);
    // Host Web keyboard shortcut (Ctrl+Shift+H / Cmd+Shift+H) to hide/show the formatting toolbar
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web' || typeof window === 'undefined')
            return;
        const onKeyDown = (e) => {
            if (!canShowToolbarToggleRef.current ||
                videoModalVisible ||
                bookmarkModalVisible ||
                mobileImportModalVisible ||
                exportDropdownVisible) {
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
                e.preventDefault();
                handleToggleToolbarHiddenRef.current();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [
        bookmarkModalVisible,
        exportDropdownVisible,
        mobileImportModalVisible,
        videoModalVisible,
    ]);
    // Escape key dismissal for open input modals on Web
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web' || typeof window === 'undefined')
            return;
        if (!videoModalVisible && !bookmarkModalVisible && !mobileImportModalVisible)
            return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                if (videoModalVisible)
                    handleCloseYoutubeModal();
                else if (bookmarkModalVisible)
                    handleCloseBookmarkModal();
                else if (mobileImportModalVisible)
                    handleCloseMobileImportModal();
            }
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [
        bookmarkModalVisible,
        handleCloseBookmarkModal,
        handleCloseMobileImportModal,
        handleCloseYoutubeModal,
        mobileImportModalVisible,
        videoModalVisible,
    ]);
    // Header Copy action (copies rich HTML + Markdown on Web, Markdown to native clipboard on Mobile)
    const handleHeaderCopy = (0, react_1.useCallback)(async () => {
        setActiveTooltip(null);
        try {
            const currentHtml = await readCurrentHTML();
            const markdown = (0, serializers_1.htmlToMarkdown)(currentHtml);
            if (react_native_1.Platform.OS === 'web') {
                const ok = await copyRichAndMarkdownToClipboard(currentHtml, markdown);
                if (ok) {
                    setCopySuccess(true);
                    flashHeaderStatus('✓ Copied');
                    setTimeout(() => setCopySuccess(false), 1800);
                }
                else {
                    flashHeaderStatus('Copy unavailable');
                }
            }
            else {
                const ok = await (0, nativeBridge_1.copyTextToNativeClipboard)(markdown);
                if (ok) {
                    setCopySuccess(true);
                    setTimeout(() => setCopySuccess(false), 1800);
                }
                else {
                    flashHeaderStatus('Copy unavailable');
                }
            }
        }
        catch (_) {
            flashHeaderStatus('Copy unavailable');
        }
    }, [flashHeaderStatus, readCurrentHTML]);
    // Direct Web file input handler (runs immediately on choosing file from computer)
    const handleWebFileInputChange = async (event) => {
        const target = event?.target;
        const file = target?.files?.[0];
        if (!file)
            return;
        try {
            const inferred = inferFormatFromFilename(file.name);
            if (inferred === 'docx') {
                const buf = await readWebFileArrayBuffer(file);
                await performImportDocument(buf, { format: 'docx', mode: 'replace', emitChange: true });
            }
            else {
                const buf = await readWebFileArrayBuffer(file);
                if ((0, serializers_1.detectDocxBinary)(buf)) {
                    await performImportDocument(buf, { format: 'docx', mode: 'replace', emitChange: true });
                }
                else {
                    const text = await readWebFileText(file);
                    await performImportDocument(text, {
                        format: inferred,
                        mode: 'replace',
                        emitChange: true,
                    });
                }
            }
            flashHeaderStatus(`✓ Imported ${file.name}`);
        }
        catch (err) {
            showLekhaAlert('Import Error', err?.message || 'Could not import selected file.');
        }
        finally {
            try {
                if (target)
                    target.value = '';
            }
            catch (_) { }
        }
    };
    // Direct Export handler when any dropdown option is clicked or activated via Enter
    const handleSelectDirectExport = (0, react_1.useCallback)(async (targetFormat) => {
        setExportBusyFormat(targetFormat);
        setExportErrorMsg(null);
        try {
            const payload = await performExportDocument(targetFormat);
            if (onExportRef.current) {
                await onExportRef.current(payload);
                setExportDropdownVisible(false);
                flashHeaderStatus(`✓ Exported ${payload.filename}`);
                return;
            }
            if (react_native_1.Platform.OS === 'web') {
                triggerWebDownload(payload.filename, payload.binaryContent ?? payload.content, payload.mimeType);
                setExportDropdownVisible(false);
                flashHeaderStatus(`✓ Downloaded ${payload.filename}`);
            }
            else {
                await (0, nativeBridge_1.shareExportedDocumentOnMobile)(payload);
                setExportDropdownVisible(false);
                flashHeaderStatus(`✓ Exported ${payload.filename}`);
            }
        }
        catch (err) {
            setExportErrorMsg(err?.message || 'Failed to export document.');
        }
        finally {
            setExportBusyFormat(null);
        }
    }, [flashHeaderStatus, performExportDocument]);
    // Move focus to the dropdown card on Web open so editor iframe/trigger button never hijacks keys
    (0, react_1.useEffect)(() => {
        if (!exportDropdownVisible || react_native_1.Platform.OS !== 'web')
            return;
        const raf = requestAnimationFrame(() => {
            const cardNode = exportDropdownCardRef.current;
            if (cardNode && typeof cardNode.focus === 'function') {
                try {
                    cardNode.focus({ preventScroll: true });
                }
                catch (_) {
                    try {
                        cardNode.focus();
                    }
                    catch (_) { }
                }
            }
        });
        return () => cancelAnimationFrame(raf);
    }, [exportDropdownVisible]);
    // Close Export dropdown on window blur, resize, or outside scroll on Web
    (0, react_1.useEffect)(() => {
        if (!exportDropdownVisible || react_native_1.Platform.OS !== 'web' || typeof window === 'undefined') {
            return;
        }
        const closeDropdown = () => setExportDropdownVisible(false);
        const handleScroll = (e) => {
            const cardNode = exportDropdownCardRef.current;
            const target = e?.target;
            if (cardNode &&
                typeof cardNode.contains === 'function' &&
                target &&
                typeof Node !== 'undefined' &&
                target instanceof Node &&
                cardNode.contains(target)) {
                return;
            }
            setExportDropdownVisible(false);
        };
        window.addEventListener('blur', closeDropdown);
        window.addEventListener('resize', closeDropdown);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            window.removeEventListener('blur', closeDropdown);
            window.removeEventListener('resize', closeDropdown);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [exportDropdownVisible]);
    // Scroll highlighted dropdown option cleanly into view ONLY on keyboard navigation
    (0, react_1.useEffect)(() => {
        if (!exportDropdownVisible || exportNavSourceRef.current !== 'keyboard')
            return;
        if (react_native_1.Platform.OS === 'web') {
            const scrollNode = exportScrollRef.current?.getScrollableNode?.() ?? exportScrollRef.current;
            const rowNode = exportRowRefs.current[highlightedExportIdx];
            if (scrollNode &&
                rowNode &&
                typeof scrollNode.getBoundingClientRect === 'function' &&
                typeof rowNode.getBoundingClientRect === 'function') {
                const containerRect = scrollNode.getBoundingClientRect();
                const rowRect = rowNode.getBoundingClientRect();
                const pad = 6;
                if (rowRect.top < containerRect.top + pad) {
                    scrollNode.scrollTop = Math.max(0, scrollNode.scrollTop - (containerRect.top + pad - rowRect.top));
                }
                else if (rowRect.bottom > containerRect.bottom - pad) {
                    scrollNode.scrollTop =
                        scrollNode.scrollTop + (rowRect.bottom - (containerRect.bottom - pad));
                }
            }
            return;
        }
        const layout = exportRowLayoutsRef.current[highlightedExportIdx];
        if (layout && exportScrollRef.current) {
            const listVisibleH = 205;
            const pad = 6;
            const curY = exportScrollOffsetRef.current;
            if (layout.y < curY + pad) {
                const nextY = Math.max(0, layout.y - pad);
                exportScrollOffsetRef.current = nextY;
                exportScrollRef.current.scrollTo({ y: nextY, animated: false });
            }
            else if (layout.y + layout.height > curY + listVisibleH - pad) {
                const nextY = Math.max(0, layout.y + layout.height - listVisibleH + pad);
                exportScrollOffsetRef.current = nextY;
                exportScrollRef.current.scrollTo({ y: nextY, animated: false });
            }
        }
    }, [exportDropdownVisible, highlightedExportIdx]);
    // Full keyboard navigation (ArrowUp / ArrowDown / Home / End / PageUp / PageDown / Enter / Escape)
    (0, react_1.useEffect)(() => {
        if (!exportDropdownVisible || react_native_1.Platform.OS !== 'web' || typeof window === 'undefined') {
            return;
        }
        const handleKeyDown = (e) => {
            const count = availableExportFormats.length;
            if (count === 0)
                return;
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx((prev) => Math.min(count - 1, prev + 1));
            }
            else if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx((prev) => Math.max(0, prev - 1));
            }
            else if (e.key === 'Home') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx(0);
            }
            else if (e.key === 'End') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx(count - 1);
            }
            else if (e.key === 'PageDown') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx((prev) => Math.min(count - 1, prev + 3));
            }
            else if (e.key === 'PageUp') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                exportNavSourceRef.current = 'keyboard';
                setHighlightedExportIdx((prev) => Math.max(0, prev - 3));
            }
            else if (e.key === 'Enter' || e.key === ' ') {
                if (exportBusyFormat !== null)
                    return;
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                const selectedFormat = availableExportFormats[highlightedExportIdxRef.current];
                if (selectedFormat) {
                    handleSelectDirectExport(selectedFormat);
                }
            }
            else if (e.key === 'Escape' || e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                setExportDropdownVisible(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [
        availableExportFormats,
        exportBusyFormat,
        exportDropdownVisible,
        handleSelectDirectExport,
    ]);
    // Heading sub-toolbar items (Aa): H1, H2, H3
    const lekhaHeadingItems = (0, react_1.useMemo)(() => [
        {
            id: 'close-headings',
            label: 'Back to Toolbar',
            description: 'Return to the main formatting toolbar',
            onPress: ({ setToolbarContext }) => () => setToolbarContext(tentap_editor_1.ToolbarContext.Main),
            active: () => false,
            disabled: () => false,
            image: () => tentap_editor_1.Images.close,
        },
        ...[1, 2, 3].map((level) => ({
            id: `h${level}`,
            label: `Heading ${level}`,
            description: level === 1
                ? 'Large section title'
                : level === 2
                    ? 'Medium section heading'
                    : 'Small subsection heading',
            shortcut: '#'.repeat(level),
            onPress: ({ editor: ed }) => () => ed.toggleHeading(level),
            active: ({ editorState }) => editorState.headingLevel === level,
            disabled: ({ editorState }) => !editorState.canToggleHeading,
            image: () => tentap_editor_1.Images[`h${level}`],
        })),
    ], []);
    // Unified Single-Row Toolbar Items with Web hover tooltips
    const lekhaToolbarItems = (0, react_1.useMemo)(() => [
        {
            id: 'undo',
            label: 'Undo',
            description: 'Revert the last edit',
            shortcut: 'Ctrl+Z',
            onPress: ({ editor: ed }) => () => ed.undo(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canUndo,
            image: () => tentap_editor_1.Images.undo,
        },
        {
            id: 'redo',
            label: 'Redo',
            description: 'Re-apply undone change',
            shortcut: 'Ctrl+Y',
            onPress: ({ editor: ed }) => () => ed.redo(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canRedo,
            image: () => tentap_editor_1.Images.redo,
        },
        {
            id: 'bold',
            label: 'Bold',
            description: 'Make selected text bold',
            shortcut: 'Ctrl+B',
            onPress: ({ editor: ed }) => () => ed.toggleBold(),
            active: ({ editorState }) => editorState.isBoldActive,
            disabled: ({ editorState }) => !editorState.canToggleBold,
            image: () => tentap_editor_1.Images.bold,
        },
        {
            id: 'italic',
            label: 'Italic',
            description: 'Italicize selected text',
            shortcut: 'Ctrl+I',
            onPress: ({ editor: ed }) => () => ed.toggleItalic(),
            active: ({ editorState }) => editorState.isItalicActive,
            disabled: ({ editorState }) => !editorState.canToggleItalic,
            image: () => tentap_editor_1.Images.italic,
        },
        {
            id: 'underline',
            label: 'Underline',
            description: 'Underline selected text',
            shortcut: 'Ctrl+U',
            onPress: ({ editor: ed }) => () => ed.toggleUnderline(),
            active: ({ editorState }) => editorState.isUnderlineActive,
            disabled: ({ editorState }) => !editorState.canToggleUnderline,
            image: () => tentap_editor_1.Images.underline,
        },
        {
            id: 'code',
            label: 'Inline Code',
            description: 'Format selection as inline code',
            shortcut: '`code`',
            onPress: ({ editor: ed }) => () => ed.toggleCode(),
            active: ({ editorState }) => editorState.isCodeActive,
            disabled: ({ editorState }) => !editorState.canToggleCode,
            image: () => tentap_editor_1.Images.code,
        },
        {
            id: 'checklist',
            label: 'Checklist',
            description: 'Insert interactive to-do checkboxes',
            shortcut: '[]',
            onPress: ({ editor: ed }) => () => ed.toggleTaskList(),
            active: ({ editorState }) => editorState.isTaskListActive,
            disabled: ({ editorState }) => !editorState.canToggleTaskList,
            image: () => tentap_editor_1.Images.checkList,
        },
        {
            id: 'link',
            label: 'Insert Link',
            description: 'Add or edit a hyperlink URL',
            shortcut: 'Ctrl+K',
            onPress: ({ setToolbarContext, editorState, editor: ed }) => () => {
                if (react_native_1.Platform.OS === 'android') {
                    setTimeout(() => {
                        ed.setSelection(editorState.selection.from, editorState.selection.to);
                    });
                }
                setToolbarContext(tentap_editor_1.ToolbarContext.Link);
            },
            active: ({ editorState }) => editorState.isLinkActive,
            disabled: ({ editorState }) => !editorState.isLinkActive && !editorState.canSetLink,
            image: () => tentap_editor_1.Images.link,
        },
        {
            id: 'heading',
            label: 'Headings',
            description: 'Switch between H1, H2, and H3 headings',
            shortcut: 'Aa',
            onPress: ({ setToolbarContext }) => () => setToolbarContext(tentap_editor_1.ToolbarContext.Heading),
            active: ({ editorState }) => Boolean(editorState.headingLevel),
            disabled: ({ editorState }) => !editorState.canToggleHeading,
            image: () => tentap_editor_1.Images.Aa,
        },
        {
            id: 'strike',
            label: 'Strikethrough',
            description: 'Cross out selected text',
            shortcut: '~~text~~',
            onPress: ({ editor: ed }) => () => ed.toggleStrike(),
            active: ({ editorState }) => editorState.isStrikeActive,
            disabled: ({ editorState }) => !editorState.canToggleStrike,
            image: () => tentap_editor_1.Images.strikethrough,
        },
        {
            id: 'bullet-list',
            label: 'Bullet List',
            description: 'Create an unordered bulleted list',
            shortcut: '-',
            onPress: ({ editor: ed }) => () => ed.toggleBulletList(),
            active: ({ editorState }) => editorState.isBulletListActive,
            disabled: ({ editorState }) => !editorState.canToggleBulletList,
            image: () => tentap_editor_1.Images.bulletList,
        },
        {
            id: 'ordered-list',
            label: 'Numbered List',
            description: 'Create a numbered list',
            shortcut: '1.',
            onPress: ({ editor: ed }) => () => ed.toggleOrderedList(),
            active: ({ editorState }) => editorState.isOrderedListActive,
            disabled: ({ editorState }) => !editorState.canToggleOrderedList,
            image: () => tentap_editor_1.Images.orderedList,
        },
        {
            id: 'quote',
            label: 'Quote',
            description: 'Capture a styled blockquote',
            shortcut: '>',
            onPress: ({ editor: ed }) => () => ed.toggleBlockquote(),
            active: ({ editorState }) => editorState.isBlockquoteActive,
            disabled: ({ editorState }) => !editorState.canToggleBlockquote,
            image: () => tentap_editor_1.Images.quote,
        },
        {
            id: 'indent',
            label: 'Indent',
            description: 'Nest list item deeper',
            shortcut: 'Tab',
            onPress: ({ editor: ed, editorState }) => () => editorState.canSink ? ed.sink() : ed.sinkTaskListItem(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canSink && !editorState.canSinkTaskListItem,
            image: () => tentap_editor_1.Images.indent,
        },
        {
            id: 'outdent',
            label: 'Outdent',
            description: 'Move nested list item back',
            shortcut: 'Shift+Tab',
            onPress: ({ editor: ed, editorState }) => () => editorState.canLift ? ed.lift() : ed.liftTaskListItem(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canLift && !editorState.canLiftTaskListItem,
            image: () => tentap_editor_1.Images.outdent,
        },
        {
            id: 'code-block',
            label: 'Code Block',
            description: 'Insert syntax-highlighted code snippet',
            shortcut: '```',
            onPress: () => () => handleInsertCodeBlock('typescript'),
            active: ({ editorState }) => Boolean(editorState.isCodeBlockActive) || isCodeBlockActive,
            disabled: () => false,
            image: () => ICON_CODEBLOCK,
        },
        {
            id: 'callout',
            label: 'Callout',
            description: 'Insert a highlighted info callout box',
            shortcut: '/callout',
            onPress: () => () => handleInsertCallout('info'),
            active: () => false,
            disabled: () => false,
            image: () => ICON_CALLOUT,
        },
        {
            id: 'toggle',
            label: 'Toggle List',
            description: 'Insert collapsible toggle accordion',
            shortcut: '/toggle',
            onPress: () => () => handleInsertToggle(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_TOGGLE,
        },
        {
            id: 'bookmark',
            label: 'Web Bookmark',
            description: 'Embed a visual link preview card',
            shortcut: '/bookmark',
            onPress: () => () => {
                closeInlineMenuInWebView();
                setBookmarkError(null);
                setBookmarkModalVisible(true);
            },
            active: () => false,
            disabled: () => false,
            image: () => ICON_BOOKMARK,
        },
        {
            id: 'youtube',
            label: 'YouTube Video',
            description: 'Embed a playable YouTube video card',
            shortcut: '/youtube',
            onPress: () => () => {
                closeInlineMenuInWebView();
                setVideoError(null);
                setVideoModalVisible(true);
            },
            active: () => false,
            disabled: () => false,
            image: () => ICON_YOUTUBE,
        },
        {
            id: 'mention',
            label: 'Mention Member',
            description: 'Tag a teammate or date inline',
            shortcut: '@',
            onPress: () => () => handleOpenMentionMenu(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_MENTION,
        },
        {
            id: 'wikilink',
            label: 'Link Note / Page',
            description: 'Link an internal workspace note or page',
            shortcut: '# or [[',
            onPress: () => () => handleOpenWikiLinkMenu(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_WIKILINK,
        },
    ], [
        closeInlineMenuInWebView,
        handleInsertCallout,
        handleInsertCodeBlock,
        handleInsertToggle,
        handleOpenMentionMenu,
        handleOpenWikiLinkMenu,
        isCodeBlockActive,
    ]);
    const toolbarPreferredPlacement = effectiveToolbarPosition === 'bottom' ? 'above' : 'below';
    const showHeaderTooltip = (id, refNode, title, description) => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        hoveredTooltipIdRef.current = id;
        (0, LekhaToolbar_1.measureElementRect)(refNode).then((rect) => {
            if (!rect || hoveredTooltipIdRef.current !== id)
                return;
            handleShowTooltip({
                id,
                title,
                description,
                preferredPlacement: 'below',
                rect,
            });
        });
    };
    const activeBottomSafeInset = isMobile && !isKeyboardUp && !dynamicHeight ? unpaddedBottomInset : 0;
    const renderToolbar = (placement) => {
        if (!isEditable)
            return null;
        return (<react_native_1.View testID={`${testIDPrefix}-toolbar`} style={[
                styles.toolbarRow,
                placement === 'top'
                    ? {
                        backgroundColor: cardBg,
                        borderTopWidth: 0,
                        borderBottomWidth: 1,
                        borderBottomColor: borderColor,
                    }
                    : {
                        backgroundColor: cardBg,
                        borderTopWidth: 1,
                        borderTopColor: borderColor,
                        paddingBottom: activeBottomSafeInset,
                    },
            ]}>
          <LekhaToolbar_1.LekhaToolbar editor={editor} items={lekhaToolbarItems} headingItems={lekhaHeadingItems} preferredTooltipPlacement={toolbarPreferredPlacement} onShowTooltip={handleShowTooltip} onHideTooltip={handleHideTooltip} onTooltipHoverStart={handleTooltipHoverStart} toolbarPosition={placement} isDark={isDark} testIDPrefix={testIDPrefix} hidden={false} showToolbarToggle={canShowToolbarToggle} onHideToolbar={handleToggleToolbarHidden}/>
        </react_native_1.View>);
    };
    // Merge external collaborators prop with multi-tab presence peers
    const mergedCollaborators = (0, react_1.useMemo)(() => {
        const byId = new Map();
        for (const peer of Object.values(tabCollaborators)) {
            if (peer?.user?.id)
                byId.set(peer.user.id, peer);
        }
        if (Array.isArray(collaborators)) {
            for (const col of collaborators) {
                if (col?.user?.id)
                    byId.set(col.user.id, col);
            }
        }
        return Array.from(byId.values());
    }, [collaborators, tabCollaborators]);
    const showTopHeaderRow = Boolean(headerLeft) || showExportImport || Boolean(headerStatusMsg);
    const showPresenceBar = mergedCollaborators.length > 0;
    // Compute anchored dropdown coordinates inside window bounds
    const winW = react_native_1.Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerWidth
        : windowDims.width;
    const winH = react_native_1.Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerHeight
        : windowDims.height;
    const usableWinH = Math.max(240, winH - activeBottomSafeInset);
    const screenH = react_native_1.Platform.OS === 'web' ? winH : Math.max(winH, react_native_1.Dimensions.get('screen').height);
    const sameOrientationAsInitial = !initialSafeMetrics ||
        (initialSafeMetrics.frame.height >= initialSafeMetrics.frame.width) ===
            (winH >= winW);
    const navBarBottomInset = react_native_1.Platform.OS === 'android' && sameOrientationAsInitial
        ? initialSafeMetrics?.insets.bottom ?? 0
        : 0;
    const modalTopPad = react_native_1.Platform.OS === 'android'
        ? Math.max(20, (sameOrientationAsInitial ? initialSafeMetrics?.insets.top ?? 24 : 16) + 12)
        : 20;
    const modalKeyboardHeightFromBottom = isKeyboardUp
        ? react_native_1.Platform.OS === 'android'
            ? Math.max(keyboardHeight + navBarBottomInset, keyboardTop !== null && keyboardTop > 0 && screenH > keyboardTop
                ? screenH - keyboardTop
                : 0)
            : keyboardHeight
        : 0;
    const modalEffectiveViewportH = modalViewportH > 0 ? modalViewportH : screenH;
    const modalUncoveredByOS = Math.max(0, screenH - modalEffectiveViewportH);
    const modalBottomPad = react_native_1.Platform.OS === 'android'
        ? isKeyboardUp
            ? Math.max(16, modalKeyboardHeightFromBottom - modalUncoveredByOS + 16)
            : Math.max(20, activeBottomSafeInset + 16)
        : 20;
    const inTreeCoveredBottom = isKeyboardUp
        ? keyboardTop !== null
            ? Math.max(0, Math.round(Math.min(rootBottomInWindow ?? winH, screenH) - keyboardTop))
            : keyboardCoverHeight > 0
                ? keyboardCoverHeight
                : keyboardHeight + navBarBottomInset
        : 0;
    const inTreeModalBottomPad = isKeyboardUp
        ? inTreeCoveredBottom + 16
        : Math.max(20, activeBottomSafeInset + 16);
    const dropdownWidth = Math.min(isMobile ? 312 : 300, winW - 16);
    const dropdownMaxHeight = Math.min(430, Math.max(200, usableWinH - 72));
    const exportListMaxHeight = Math.max(150, dropdownMaxHeight - (react_native_1.Platform.OS === 'web' ? 68 : 44));
    const anchorTop = exportTriggerRect
        ? exportTriggerRect.y + exportTriggerRect.height + 6
        : 48;
    const dropdownTop = anchorTop + dropdownMaxHeight > usableWinH - 12 &&
        exportTriggerRect &&
        exportTriggerRect.y > dropdownMaxHeight + 12
        ? Math.max(8, exportTriggerRect.y - dropdownMaxHeight - 6)
        : Math.max(8, Math.min(anchorTop, usableWinH - dropdownMaxHeight - 12));
    const dropdownRight = exportTriggerRect
        ? Math.max(8, Math.min(winW - (exportTriggerRect.x + exportTriggerRect.width), winW - dropdownWidth - 8))
        : 10;
    const visibleCollaborators = mergedCollaborators.slice(0, 5);
    const overflowCollaborators = Math.max(0, mergedCollaborators.length - visibleCollaborators.length);
    return (<react_native_1.View ref={rootViewRef} testID={testIDPrefix} onLayout={measureRootBottomInset} style={[
            dynamicHeight ? styles.containerDynamic : styles.container,
            { backgroundColor: bgColor },
            containerStyle,
        ]}>
        {showTopHeaderRow && (<react_native_1.View testID={`${testIDPrefix}-header-bar`} style={[styles.headerBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
            <react_native_1.View style={styles.headerLeftSlot}>
              {headerLeft}
              {!isEditable ? (<react_native_1.View testID={`${testIDPrefix}-readonly-badge`} style={[
                    styles.readOnlyBadge,
                    {
                        borderColor,
                        backgroundColor: surfaceBg,
                    },
                ]}>
                  <react_native_1.Text style={[styles.readOnlyBadgeText, { color: subtextColor }]}>Read only</react_native_1.Text>
                </react_native_1.View>) : null}
              {headerStatusMsg ? (<react_native_1.Text testID={`${testIDPrefix}-header-status`} style={[styles.headerStatusChip, { color: isDark ? '#34d399' : '#059669' }]} numberOfLines={1}>
                  {headerStatusMsg}
                </react_native_1.Text>) : null}
            </react_native_1.View>

            {showExportImport && (<react_native_1.View style={styles.statsActions}>
                {/* Copy Document Button */}
                <react_native_1.TouchableOpacity ref={copyBtnRef} testID={`${testIDPrefix}-copy-btn`} style={[
                    styles.headerActionBtn,
                    {
                        borderColor: copySuccess ? '#10b981' : borderColor,
                        backgroundColor: copySuccess
                            ? isDark
                                ? 'rgba(16, 185, 129, 0.2)'
                                : 'rgba(16, 185, 129, 0.12)'
                            : surfaceBg,
                    },
                ]} onPress={handleHeaderCopy} activeOpacity={0.7} accessibilityLabel="Copy document" {...(react_native_1.Platform.OS === 'web'
                ? {
                    onMouseEnter: () => showHeaderTooltip('hdr-copy', copyBtnRef.current, 'Copy Document', 'Copies the full formatted document & Markdown to your clipboard.'),
                    onMouseLeave: () => handleHideTooltip('hdr-copy'),
                }
                : {})}>
                  <react_native_1.Text style={[
                    styles.headerActionText,
                    {
                        color: copySuccess
                            ? isDark
                                ? '#6ee7b7'
                                : '#047857'
                            : textColor,
                    },
                ]}>
                    {copySuccess ? '✓ Copied' : 'Copy'}
                  </react_native_1.Text>
                </react_native_1.TouchableOpacity>

                {/* Direct Import Button (hidden in read-only mode) */}
                {isEditable &&
                    (react_native_1.Platform.OS === 'web' && !onImportRequest ? (<react_native_1.View ref={importBtnRef} testID={`${testIDPrefix}-import-btn`} style={[
                            styles.headerActionBtn,
                            styles.chooseFileWebBtn,
                            { borderColor, backgroundColor: surfaceBg },
                        ]} accessibilityLabel="Import document" {...{
                        onMouseEnter: () => showHeaderTooltip('hdr-import', importBtnRef.current, 'Import Document', 'Open a file from your computer — supports DOCX (.docx), Markdown (.md), TipTap JSON, HTML & Plain Text with auto-detection.'),
                        onMouseLeave: () => handleHideTooltip('hdr-import'),
                    }}>
                      <react_native_1.Text style={[styles.headerActionText, { color: textColor }]}>Import</react_native_1.Text>
                      {react_1.default.createElement('input', {
                            ref: webImportInputRef,
                            'data-testid': `${testIDPrefix}-import-file-input`,
                            type: 'file',
                            accept: '.docx,.md,.markdown,.html,.htm,.json,.lekha,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
                            onChange: (e) => {
                                handleHideTooltip('hdr-import');
                                handleWebFileInputChange(e);
                            },
                            onMouseEnter: () => showHeaderTooltip('hdr-import', importBtnRef.current, 'Import Document', 'Open a file from your computer — supports DOCX (.docx), Markdown (.md), TipTap JSON, HTML & Plain Text with auto-detection.'),
                            onMouseLeave: () => handleHideTooltip('hdr-import'),
                            'aria-label': 'Import file from device',
                            style: {
                                position: 'absolute',
                                top: 0,
                                right: 0,
                                bottom: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                opacity: 0,
                                cursor: 'pointer',
                                zIndex: 2,
                            },
                        })}
                    </react_native_1.View>) : (<react_native_1.TouchableOpacity ref={importBtnRef} testID={`${testIDPrefix}-import-btn`} style={[styles.headerActionBtn, { borderColor, backgroundColor: surfaceBg }]} onPress={handleDirectImportPress} activeOpacity={0.7} accessibilityLabel="Import document">
                      <react_native_1.Text style={[styles.headerActionText, { color: textColor }]}>Import</react_native_1.Text>
                    </react_native_1.TouchableOpacity>))}

                {/* Anchored Keyboard-Navigable Export Dropdown Trigger */}
                <react_native_1.TouchableOpacity ref={exportBtnRef} testID={`${testIDPrefix}-export-btn`} style={[
                    styles.headerActionBtn,
                    {
                        borderColor: exportDropdownVisible
                            ? isMobile
                                ? isDark
                                    ? '#52525b'
                                    : '#cbd5e1'
                                : activeColor
                            : borderColor,
                        backgroundColor: exportDropdownVisible
                            ? isMobile
                                ? isDark
                                    ? '#27272a'
                                    : '#f1f5f9'
                                : isDark
                                    ? 'rgba(99, 102, 241, 0.22)'
                                    : 'rgba(99, 102, 241, 0.12)'
                            : surfaceBg,
                    },
                ]} onPress={toggleExportDropdown} activeOpacity={0.7} accessibilityLabel="Export document" accessibilityState={{ expanded: exportDropdownVisible }} {...(react_native_1.Platform.OS === 'web'
                ? {
                    onMouseEnter: () => showHeaderTooltip('hdr-export', exportBtnRef.current, 'Export Document', 'Choose a format to export immediately: Word (.docx), PDF (.pdf), TipTap JSON (.json), Markdown (.md), HTML (.html), or Plain Text (.txt).'),
                    onMouseLeave: () => handleHideTooltip('hdr-export'),
                }
                : {})}>
                  <react_native_1.Text style={[
                    styles.headerActionText,
                    {
                        color: exportDropdownVisible && !isMobile
                            ? isDark
                                ? '#c7d2fe'
                                : '#4338ca'
                            : textColor,
                    },
                ]}>
                    Export ▾
                  </react_native_1.Text>
                </react_native_1.TouchableOpacity>
              </react_native_1.View>)}
          </react_native_1.View>)}

        {/* Compact Collaborator Presence Bar (Web & Mobile) */}
        {showPresenceBar && (<react_native_1.View testID={`${testIDPrefix}-presence-bar`} style={[
                styles.presenceBar,
                {
                    backgroundColor: isDark ? '#121215' : '#f8fafc',
                    borderBottomColor: borderColor,
                },
            ]}>
            <react_native_1.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presenceList}>
              {visibleCollaborators.map((col) => {
                const badgeColor = getCollaboratorColor(col.user.id, col.user.color);
                const safeAvatarUrl = col.user.avatarUrl
                    ? (0, LekhaToolbar_1.sanitizeExternalUrl)(col.user.avatarUrl, { allowMailtoTel: false })
                    : null;
                return (<react_native_1.View key={col.user.id} testID={`${testIDPrefix}-presence-pill-${col.user.id}`} style={[
                        styles.presencePill,
                        {
                            backgroundColor: cardBg,
                            borderColor: col.isTyping ? badgeColor : borderColor,
                        },
                    ]}>
                    {safeAvatarUrl ? (<react_native_1.Image source={{ uri: safeAvatarUrl }} style={styles.presenceAvatarImg}/>) : (<react_native_1.View style={[styles.presenceAvatar, { backgroundColor: badgeColor }]}>
                        <react_native_1.Text style={styles.presenceAvatarText}>{getInitials(col.user.name)}</react_native_1.Text>
                      </react_native_1.View>)}
                    <react_native_1.View style={[styles.presenceDot, { backgroundColor: badgeColor }]}/>
                    <react_native_1.Text style={[styles.presenceName, { color: textColor }]} numberOfLines={1}>
                      {col.user.name}
                    </react_native_1.Text>
                    {col.isTyping ? (<react_native_1.Text style={[styles.presenceTyping, { color: badgeColor }]}>typing…</react_native_1.Text>) : null}
                  </react_native_1.View>);
            })}
              {overflowCollaborators > 0 && (<react_native_1.View style={[styles.presencePill, { backgroundColor: cardBg, borderColor }]}>
                  <react_native_1.Text style={[styles.presenceName, { color: subtextColor }]}>
                    +{overflowCollaborators}
                  </react_native_1.Text>
                </react_native_1.View>)}
            </react_native_1.ScrollView>
          </react_native_1.View>)}

        <tentap_editor_1.EditorKeyboardAvoidingView style={dynamicHeight ? styles.keyboardAvoidingDynamic : styles.keyboardAvoiding}>
          {effectiveToolbarPosition === 'top' &&
            isEditable &&
            !isToolbarActuallyHidden &&
            renderToolbar('top')}

          <react_native_1.View ref={editorSurfaceRef} onLayout={() => {
            if (inlineMenuState?.open) {
                (0, LekhaToolbar_1.measureElementRect)(editorSurfaceRef.current).then((rect) => {
                    if (rect)
                        setEditorSurfaceRect(rect);
                });
            }
        }} style={[
            dynamicHeight ? styles.editorContainerDynamic : styles.editorContainer,
            {
                backgroundColor: editorSurfaceBg,
                paddingBottom: effectiveToolbarPosition !== 'bottom' || !isEditable || isToolbarActuallyHidden
                    ? activeBottomSafeInset
                    : 0,
            },
            editorStyle,
        ]}>
            <tentap_editor_1.RichText editor={editor} style={[!dynamicHeight && styles.richText, { backgroundColor: editorSurfaceBg }]} containerStyle={{ backgroundColor: editorSurfaceBg }} onMessage={handleWebViewMessage} exclusivelyUseCustomOnMessage={false} {...(react_native_1.Platform.OS === 'web' && editorSurfaceBg === 'transparent'
        ? { allowTransparency: 'true' }
        : {})}/>

            {/* Single icon-only Show Toolbar restore button when collapsed */}
            {isToolbarActuallyHidden && (<react_native_1.TouchableOpacity ref={showToolbarBtnRef} testID={`${testIDPrefix}-toolbar-show-btn`} onPress={handleToggleToolbarHidden} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Show toolbar" style={[
                styles.toolbarRestoreIconBtn,
                effectiveToolbarPosition === 'bottom'
                    ? {
                        bottom: effectiveShowStatsBar ? 44 : activeBottomSafeInset + 10,
                        right: 10,
                    }
                    : {
                        top: 6,
                        right: 8,
                    },
                {
                    backgroundColor: isDark
                        ? 'rgba(24, 24, 27, 0.92)'
                        : 'rgba(255, 255, 255, 0.94)',
                    borderColor,
                },
            ]} {...(react_native_1.Platform.OS === 'web'
            ? {
                onMouseDown: (e) => e.preventDefault(),
                onMouseEnter: () => {
                    hoveredTooltipIdRef.current = 'tb-show-toolbar';
                    (0, LekhaToolbar_1.measureElementRect)(showToolbarBtnRef.current).then((rect) => {
                        if (!rect || hoveredTooltipIdRef.current !== 'tb-show-toolbar')
                            return;
                        handleShowTooltip({
                            id: 'tb-show-toolbar',
                            title: 'Show toolbar',
                            description: 'Restore the formatting toolbar',
                            shortcut: 'Ctrl+Shift+H',
                            preferredPlacement: effectiveToolbarPosition === 'bottom' ? 'above' : 'below',
                            rect,
                        });
                    });
                },
                onMouseLeave: () => handleHideTooltip('tb-show-toolbar'),
            }
            : {})}>
                <LekhaToolbar_1.ShowToolbarIcon color={isDark ? '#e4e4e7' : '#334155'} size={17} placement={effectiveToolbarPosition === 'bottom' ? 'bottom' : 'top'}/>
              </react_native_1.TouchableOpacity>)}

            {/* Floating Bottom-Right Word & Character Counter (Web only) */}
            {effectiveShowStatsBar && (<react_native_1.View testID={`${testIDPrefix}-stats-bar`} pointerEvents="none" style={[
                styles.statsFloatingBadge,
                {
                    backgroundColor: isDark
                        ? 'rgba(24, 24, 27, 0.92)'
                        : 'rgba(248, 250, 252, 0.94)',
                    borderColor,
                },
            ]}>
                <react_native_1.Text style={[styles.statsFloatingText, { color: subtextColor }]} numberOfLines={1}>
                  {stats.words} {stats.words === 1 ? 'word' : 'words'} • {stats.chars}{' '}
                  {stats.chars === 1 ? 'character' : 'characters'}
                </react_native_1.Text>
              </react_native_1.View>)}
          </react_native_1.View>

          {effectiveToolbarPosition === 'bottom' &&
            isEditable &&
            !isToolbarActuallyHidden &&
            renderToolbar('bottom')}
        </tentap_editor_1.EditorKeyboardAvoidingView>

        {/* Directional Web Hover Tooltip Overlay */}
        <LekhaToolbar_1.LekhaTooltipOverlay tooltip={activeTooltip} rootRect={rootRect} isDark={isDark} testIDPrefix={testIDPrefix}/>

        {/* Anchored Keyboard-Navigable Export Dropdown */}
        <react_native_1.Modal visible={exportDropdownVisible} transparent animationType="none" onRequestClose={() => setExportDropdownVisible(false)}>
          <react_native_1.View style={styles.dropdownOverlayRoot} pointerEvents="box-none">
            <react_native_1.Pressable testID={`${testIDPrefix}-export-backdrop`} style={react_native_1.StyleSheet.absoluteFill} onPress={() => setExportDropdownVisible(false)}/>
            <react_native_1.View ref={exportDropdownCardRef} testID={`${testIDPrefix}-export-dropdown`} style={[
            styles.exportDropdownCard,
            {
                top: dropdownTop,
                right: dropdownRight,
                width: dropdownWidth,
                backgroundColor: cardBg,
                borderColor,
            },
            react_native_1.Platform.OS === 'web' ? { outlineStyle: 'none' } : null,
        ]} {...(react_native_1.Platform.OS === 'web' ? { tabIndex: -1 } : {})}>
              <react_native_1.View style={[styles.exportDropdownHeader, { borderBottomColor: borderColor }]}>
                <react_native_1.Text style={[styles.exportDropdownTitle, { color: textColor }]}>
                  Export Format
                </react_native_1.Text>
                <ModalCloseButton onPress={() => setExportDropdownVisible(false)} isDark={isDark} testID={`${testIDPrefix}-export-close-btn`}/>
              </react_native_1.View>

              <react_native_1.ScrollView ref={exportScrollRef} testID={`${testIDPrefix}-export-scroll`} style={[styles.exportDropdownList, { maxHeight: exportListMaxHeight }]} contentContainerStyle={styles.exportDropdownListContent} onScroll={(e) => {
            exportScrollOffsetRef.current = e.nativeEvent.contentOffset.y;
        }} scrollEventThrottle={16} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
                {availableExportFormats.map((fmt, idx) => {
            const meta = serializers_1.EXPORT_FORMAT_META[fmt];
            const isBusy = exportBusyFormat === fmt;
            const isHighlighted = !isMobile && highlightedExportIdx === idx;
            return (<react_native_1.TouchableOpacity key={fmt} ref={(el) => {
                    exportRowRefs.current[idx] = el;
                }} testID={`${testIDPrefix}-export-option-${fmt}`} onLayout={(e) => {
                    exportRowLayoutsRef.current[idx] = {
                        y: e.nativeEvent.layout.y,
                        height: e.nativeEvent.layout.height,
                    };
                }} style={[
                    styles.exportDropdownRow,
                    {
                        borderColor: isHighlighted ? activeColor : 'transparent',
                        backgroundColor: isHighlighted
                            ? isDark
                                ? 'rgba(99, 102, 241, 0.22)'
                                : 'rgba(99, 102, 241, 0.1)'
                            : 'transparent',
                    },
                ]} onPress={() => handleSelectDirectExport(fmt)} disabled={exportBusyFormat !== null} activeOpacity={isMobile ? 0.65 : 0.75} accessibilityRole="menuitem" accessibilityState={{ selected: isHighlighted }} {...(react_native_1.Platform.OS === 'web'
                ? {
                    onMouseMove: (e) => {
                        const x = e?.clientX ?? e?.nativeEvent?.clientX;
                        const y = e?.clientY ?? e?.nativeEvent?.clientY;
                        const prev = exportLastPointerPosRef.current;
                        if (typeof x === 'number' &&
                            typeof y === 'number' &&
                            prev &&
                            prev.x === x &&
                            prev.y === y) {
                            return;
                        }
                        if (typeof x === 'number' && typeof y === 'number') {
                            exportLastPointerPosRef.current = { x, y };
                        }
                        exportNavSourceRef.current = 'pointer';
                        setHighlightedExportIdx((cur) => (cur === idx ? cur : idx));
                    },
                    'data-highlighted': isHighlighted ? 'true' : 'false',
                }
                : {})}>
                      <react_native_1.View style={[
                    styles.exportOptionBadge,
                    {
                        backgroundColor: isHighlighted
                            ? activeColor
                            : isDark
                                ? '#27272a'
                                : '#e2e8f0',
                    },
                ]}>
                        <react_native_1.Text style={[
                    styles.exportOptionBadgeText,
                    {
                        color: isHighlighted
                            ? '#ffffff'
                            : isDark
                                ? '#e4e4e7'
                                : '#334155',
                    },
                ]}>
                          {meta.extension.toUpperCase()}
                        </react_native_1.Text>
                      </react_native_1.View>
                      <react_native_1.View style={styles.exportOptionInfo}>
                        <react_native_1.Text style={[styles.exportOptionTitle, { color: textColor }]}>
                          {meta.shortLabel}
                        </react_native_1.Text>
                        <react_native_1.Text style={[styles.exportOptionDesc, { color: subtextColor }]} numberOfLines={2}>
                          {EXPORT_OPTION_DESCRIPTIONS[fmt]}
                        </react_native_1.Text>
                      </react_native_1.View>
                      {isBusy && <react_native_1.ActivityIndicator size="small" color={activeColor}/>}
                    </react_native_1.TouchableOpacity>);
        })}
              </react_native_1.ScrollView>

              {exportErrorMsg ? (<react_native_1.Text testID={`${testIDPrefix}-export-error`} style={[styles.dropdownErrorText, { color: '#ef4444' }]}>
                  {exportErrorMsg}
                </react_native_1.Text>) : null}

              {react_native_1.Platform.OS === 'web' && (<react_native_1.View style={[styles.exportDropdownFooter, { borderTopColor: borderColor }]}>
                  <react_native_1.Text style={[styles.exportDropdownHint, { color: subtextColor }]}>
                    ↑↓ Navigate · Enter Export · Esc Close
                  </react_native_1.Text>
                </react_native_1.View>)}
            </react_native_1.View>
          </react_native_1.View>
        </react_native_1.Modal>

        {/* Mobile Host-Rendered Inline Menu Overlay (escapes WebView bounds without closing keyboard) */}
        {isMobile &&
            inlineMenuState?.open &&
            (() => {
                const menuWidth = Math.min(296, Math.max(220, winW - 16));
                const rootOffsetX = inlineRootRect?.x ?? 0;
                const rootOffsetY = inlineRootRect?.y ?? 0;
                const rootH = inlineRootRect?.height ?? winH;
                const relEditorLeft = (editorSurfaceRect?.x ?? rootOffsetX) - rootOffsetX;
                const relEditorTop = (editorSurfaceRect?.y ?? rootOffsetY) - rootOffsetY;
                const caretX = relEditorLeft +
                    (inlineMenuState.caretRect.caretLeft ?? inlineMenuState.caretRect.left);
                const caretTop = relEditorTop + inlineMenuState.caretRect.top;
                const caretBottom = relEditorTop + inlineMenuState.caretRect.bottom;
                const visibleBottom = isKeyboardUp && keyboardTop !== null
                    ? Math.min(rootH, keyboardTop - rootOffsetY) - 8
                    : Math.max(120, rootH - activeBottomSafeInset - 8);
                const spaceBelow = Math.max(0, visibleBottom - caretBottom - 6);
                const spaceAbove = Math.max(0, caretTop - 12);
                const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
                const availableHeight = openAbove ? spaceAbove : spaceBelow;
                const maxListHeight = Math.min(280, Math.max(110, availableHeight - 16));
                const left = Math.max(8, Math.min(caretX, winW - menuWidth - 8));
                const menuBg = isDark ? '#1f1f22' : '#ffffff';
                const menuBorder = isDark ? '#323236' : '#e2e8f0';
                const menuMuted = isDark ? '#8e8e93' : '#64748b';
                const sectionOrder = inlineMenuState.mode === 'mention'
                    ? ['Mention member']
                    : inlineMenuState.mode === 'wikilink'
                        ? ['Link note / page']
                        : ['Basic blocks', 'Blocks', 'Media'];
                const emptyLabel = inlineMenuState.mode === 'mention'
                    ? 'No matching members'
                    : inlineMenuState.mode === 'wikilink'
                        ? 'No matching pages'
                        : 'No matching blocks';
                const grouped = sectionOrder
                    .map((title) => ({
                    title,
                    items: inlineMenuState.items.filter((it) => it.category === title),
                }))
                    .filter((g) => g.items.length > 0);
                return (<react_native_1.View testID={`${testIDPrefix}-inline-menu`} pointerEvents="box-none" style={styles.mobileInlineMenuShell}>
                <react_native_1.View style={[
                        styles.mobileInlineMenuCard,
                        {
                            width: menuWidth,
                            left,
                            backgroundColor: menuBg,
                            borderColor: menuBorder,
                        },
                        openAbove
                            ? { bottom: Math.max(8, rootH - caretTop + 6) }
                            : { top: Math.max(8, caretBottom + 6) },
                    ]}>
                  <react_native_1.ScrollView style={{ maxHeight: maxListHeight }} contentContainerStyle={styles.mobileInlineMenuScrollContent} keyboardShouldPersistTaps="always" nestedScrollEnabled showsVerticalScrollIndicator>
                    {grouped.length === 0 ? (<react_native_1.Text style={[styles.mobileInlineMenuEmpty, { color: menuMuted }]}>
                        {emptyLabel}
                      </react_native_1.Text>) : (grouped.map((section, sIdx) => (<react_native_1.View key={section.title} style={sIdx > 0
                            ? [styles.mobileInlineMenuSectionSep, { borderTopColor: menuBorder }]
                            : undefined}>
                          <react_native_1.Text style={[styles.mobileInlineMenuSectionTitle, { color: menuMuted }]}>
                            {section.title}
                          </react_native_1.Text>
                          {section.items.map((item) => (<react_native_1.TouchableOpacity key={item.id} testID={`${testIDPrefix}-inline-menu-item-${item.id}`} activeOpacity={0.65} style={styles.mobileInlineMenuItem} onPress={() => {
                                editor.injectJS?.(`if (window.tiptapSelectInlineMenuItem) { window.tiptapSelectInlineMenuItem(${JSON.stringify(item.id)}); } true;`);
                            }}>
                              <react_native_1.View style={styles.mobileInlineMenuLeft}>
                                <react_native_1.View style={[
                                styles.mobileInlineMenuIcon,
                                inlineMenuState.mode === 'mention'
                                    ? styles.mobileInlineMenuMentionAvatar
                                    : inlineMenuState.mode === 'wikilink'
                                        ? {
                                            backgroundColor: isDark ? '#1e1b4b' : '#e0e7ff',
                                        }
                                        : {
                                            backgroundColor: isDark ? '#27272a' : '#f1f5f9',
                                        },
                            ]}>
                                  <react_native_1.Text style={[
                                styles.mobileInlineMenuIconText,
                                inlineMenuState.mode === 'mention'
                                    ? { color: '#ffffff', fontSize: 10 }
                                    : inlineMenuState.mode === 'wikilink'
                                        ? {
                                            color: isDark ? '#c7d2fe' : '#4f46e5',
                                            fontWeight: '800',
                                        }
                                        : { color: isDark ? '#d4d4d8' : '#334155' },
                            ]}>
                                    {item.iconText}
                                  </react_native_1.Text>
                                </react_native_1.View>
                                <react_native_1.Text style={[styles.mobileInlineMenuLabel, { color: textColor }]} numberOfLines={1}>
                                  {item.label}
                                </react_native_1.Text>
                              </react_native_1.View>
                              {item.shortcut ? (<react_native_1.Text style={[styles.mobileInlineMenuShortcut, { color: menuMuted }]}>
                                  {item.shortcut}
                                </react_native_1.Text>) : item.meta ? (<react_native_1.Text style={[styles.mobileInlineMenuMeta, { color: menuMuted }]} numberOfLines={1}>
                                  {item.meta}
                                </react_native_1.Text>) : null}
                            </react_native_1.TouchableOpacity>))}
                        </react_native_1.View>)))}
                  </react_native_1.ScrollView>
                </react_native_1.View>
              </react_native_1.View>);
            })()}

        {/* Mobile Quick Import Sheet (only when no native picker is available) */}
        <LekhaInputDialog visible={mobileImportModalVisible} onClose={handleCloseMobileImportModal} useInTreeOverlay={useInTreeInputOverlay} modalTopPad={modalTopPad} modalBottomPad={modalBottomPad} inTreeBottomPad={inTreeModalBottomPad} onBackdropLayout={(h) => setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))} cardBg={cardBg} borderColor={borderColor} testID={`${testIDPrefix}-mobile-import-overlay`}>
          <react_native_1.View style={styles.inputModalHeader}>
            <react_native_1.View style={{ flex: 1 }}>
              <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
                Import Document
              </react_native_1.Text>
              <react_native_1.Text style={[styles.docModalSubtitle, { color: subtextColor }]}>
                Paste Markdown, TipTap JSON, HTML, or Plain Text
              </react_native_1.Text>
            </react_native_1.View>
            <ModalCloseButton onPress={handleCloseMobileImportModal} isDark={isDark} testID={`${testIDPrefix}-mobile-import-close-btn`}/>
          </react_native_1.View>
          <react_native_1.TextInput ref={mobileImportInputRef} style={[
            styles.modalTextInput,
            styles.mobileImportTextArea,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Paste Markdown, HTML, JSON, or plain text here..." placeholderTextColor={subtextColor} value={mobileImportInput} onChangeText={(txt) => {
            setMobileImportInput(txt);
            if (mobileImportError)
                setMobileImportError(null);
        }} autoFocus showSoftInputOnFocus multiline textAlignVertical="top"/>
          {mobileImportError ? (<react_native_1.Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {mobileImportError}
            </react_native_1.Text>) : null}
          <react_native_1.View style={styles.modalButtonRow}>
            <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseMobileImportModal}>
              <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
            </react_native_1.TouchableOpacity>
            <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]} onPress={handleConfirmMobileImport}>
              <react_native_1.Text style={styles.modalButtonPrimaryText}>Import</react_native_1.Text>
            </react_native_1.TouchableOpacity>
          </react_native_1.View>
        </LekhaInputDialog>

        {/* YouTube URL Dialog */}
        <LekhaInputDialog visible={videoModalVisible} onClose={handleCloseYoutubeModal} useInTreeOverlay={useInTreeInputOverlay} modalTopPad={modalTopPad} modalBottomPad={modalBottomPad} inTreeBottomPad={inTreeModalBottomPad} onBackdropLayout={(h) => setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))} cardBg={cardBg} borderColor={borderColor} testID={`${testIDPrefix}-youtube-overlay`}>
          <react_native_1.View style={styles.inputModalHeader}>
            <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
              Embed YouTube Video
            </react_native_1.Text>
            <ModalCloseButton onPress={handleCloseYoutubeModal} isDark={isDark} testID={`${testIDPrefix}-youtube-close-btn`}/>
          </react_native_1.View>
          <react_native_1.TextInput ref={videoUrlInputRef} style={[
            styles.modalTextInput,
            {
                backgroundColor: surfaceBg,
                color: textColor,
                borderColor: videoError ? '#ef4444' : borderColor,
            },
        ]} placeholder="https://www.youtube.com/watch?v=..." placeholderTextColor={subtextColor} value={videoUrl} onChangeText={(txt) => {
            setVideoUrl(txt);
            if (videoError)
                setVideoError(null);
        }} onSubmitEditing={handleInsertYoutube} returnKeyType="done" autoFocus showSoftInputOnFocus autoCapitalize="none" autoCorrect={false}/>
          <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Video Title (Optional)" placeholderTextColor={subtextColor} value={videoTitle} onChangeText={setVideoTitle} onSubmitEditing={handleInsertYoutube} returnKeyType="done"/>
          {videoError ? (<react_native_1.Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {videoError}
            </react_native_1.Text>) : null}
          <react_native_1.View style={styles.modalButtonRow}>
            <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseYoutubeModal}>
              <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
            </react_native_1.TouchableOpacity>
            <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: '#ef4444' }]} onPress={handleInsertYoutube}>
              <react_native_1.Text style={styles.modalButtonPrimaryText}>Embed</react_native_1.Text>
            </react_native_1.TouchableOpacity>
          </react_native_1.View>
        </LekhaInputDialog>

        {/* Bookmark URL Dialog */}
        <LekhaInputDialog visible={bookmarkModalVisible} onClose={handleCloseBookmarkModal} useInTreeOverlay={useInTreeInputOverlay} modalTopPad={modalTopPad} modalBottomPad={modalBottomPad} inTreeBottomPad={inTreeModalBottomPad} onBackdropLayout={(h) => setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))} cardBg={cardBg} borderColor={borderColor} testID={`${testIDPrefix}-bookmark-overlay`}>
          <react_native_1.View style={styles.inputModalHeader}>
            <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
              Insert Web Bookmark
            </react_native_1.Text>
            <ModalCloseButton onPress={handleCloseBookmarkModal} isDark={isDark} testID={`${testIDPrefix}-bookmark-close-btn`}/>
          </react_native_1.View>
          <react_native_1.TextInput ref={bookmarkUrlInputRef} style={[
            styles.modalTextInput,
            {
                backgroundColor: surfaceBg,
                color: textColor,
                borderColor: bookmarkError ? '#ef4444' : borderColor,
            },
        ]} placeholder="https://example.com" placeholderTextColor={subtextColor} value={bookmarkUrl} onChangeText={(txt) => {
            setBookmarkUrl(txt);
            if (bookmarkError)
                setBookmarkError(null);
        }} onSubmitEditing={handleInsertBookmark} returnKeyType="done" autoFocus showSoftInputOnFocus autoCapitalize="none" autoCorrect={false}/>
          <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Title (Optional)" placeholderTextColor={subtextColor} value={bookmarkTitle} onChangeText={setBookmarkTitle} onSubmitEditing={handleInsertBookmark} returnKeyType="done"/>
          {bookmarkError ? (<react_native_1.Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {bookmarkError}
            </react_native_1.Text>) : null}
          <react_native_1.View style={styles.modalButtonRow}>
            <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseBookmarkModal}>
              <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
            </react_native_1.TouchableOpacity>
            <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]} onPress={handleInsertBookmark}>
              <react_native_1.Text style={styles.modalButtonPrimaryText}>Insert</react_native_1.Text>
            </react_native_1.TouchableOpacity>
          </react_native_1.View>
        </LekhaInputDialog>
      </react_native_1.View>);
});
exports.LekhaEditor.displayName = 'LekhaEditor';
const styles = react_native_1.StyleSheet.create({
    container: {
        flex: 1,
        position: 'relative',
        overflow: 'visible',
    },
    containerDynamic: {
        flexGrow: 0,
        flexShrink: 1,
        position: 'relative',
        overflow: 'visible',
    },
    keyboardAvoiding: {
        flex: 1,
    },
    keyboardAvoidingDynamic: {
        flexGrow: 0,
        flexShrink: 1,
    },
    headerBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        minHeight: 38,
        borderBottomWidth: 1,
        gap: 8,
    },
    headerLeftSlot: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
    },
    readOnlyBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1,
    },
    readOnlyBadgeText: {
        fontSize: 10.5,
        fontWeight: '600',
    },
    headerStatusChip: {
        fontSize: 11,
        fontWeight: '600',
        flexShrink: 1,
    },
    statsActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        flexShrink: 0,
    },
    headerActionBtn: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
    },
    chooseFileWebBtn: {
        position: 'relative',
        overflow: 'hidden',
    },
    headerActionText: {
        fontSize: 11.5,
        fontWeight: '600',
    },
    presenceBar: {
        borderBottomWidth: 1,
        paddingVertical: 4,
        paddingHorizontal: 10,
    },
    presenceList: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    presencePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
    },
    presenceAvatar: {
        width: 16,
        height: 16,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    presenceAvatarImg: {
        width: 16,
        height: 16,
        borderRadius: 8,
    },
    presenceAvatarText: {
        color: '#ffffff',
        fontSize: 8.5,
        fontWeight: '800',
    },
    presenceDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    presenceName: {
        fontSize: 11,
        fontWeight: '600',
        maxWidth: 96,
    },
    presenceTyping: {
        fontSize: 10,
        fontWeight: '700',
    },
    editorContainer: {
        flex: 1,
        minHeight: 0,
        position: 'relative',
        overflow: 'visible',
    },
    editorContainerDynamic: {
        flexGrow: 0,
        flexShrink: 1,
        minHeight: 0,
        position: 'relative',
        overflow: 'visible',
    },
    richText: {
        flex: 1,
    },
    statsFloatingBadge: {
        position: 'absolute',
        right: 12,
        bottom: 10,
        zIndex: 20,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
        elevation: 4,
    },
    statsFloatingText: {
        fontSize: 11.5,
        fontWeight: '600',
    },
    toolbarRow: {
        flexDirection: 'row',
        width: '100%',
        minHeight: 40,
        borderTopWidth: 1,
    },
    toolbarRestoreIconBtn: {
        position: 'absolute',
        zIndex: 30,
        width: 30,
        height: 30,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
    },
    dropdownOverlayRoot: {
        flex: 1,
    },
    exportDropdownCard: {
        position: 'absolute',
        borderRadius: 12,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 18,
        elevation: 14,
    },
    exportDropdownHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderBottomWidth: 1,
    },
    exportDropdownTitle: {
        fontSize: 12,
        fontWeight: '700',
    },
    exportDropdownList: {
        flexShrink: 1,
    },
    exportDropdownListContent: {
        padding: 6,
        gap: 3,
    },
    exportDropdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        paddingHorizontal: 8,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
    },
    exportOptionBadge: {
        minWidth: 44,
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderRadius: 5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    exportOptionBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
    exportOptionInfo: {
        flex: 1,
        minWidth: 0,
    },
    exportOptionTitle: {
        fontSize: 12.5,
        fontWeight: '700',
    },
    exportOptionDesc: {
        fontSize: 10.5,
        lineHeight: 14,
        marginTop: 1,
    },
    dropdownErrorText: {
        fontSize: 11.5,
        fontWeight: '600',
        paddingHorizontal: 10,
        paddingBottom: 6,
    },
    exportDropdownFooter: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderTopWidth: 1,
        alignItems: 'center',
    },
    exportDropdownHint: {
        fontSize: 10,
        fontWeight: '500',
    },
    mobileInlineMenuShell: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 900,
        elevation: 20,
    },
    mobileInlineMenuCard: {
        position: 'absolute',
        borderRadius: 10,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 18,
        elevation: 22,
    },
    mobileInlineMenuScrollContent: {
        padding: 6,
    },
    mobileInlineMenuSectionSep: {
        marginTop: 6,
        paddingTop: 6,
        borderTopWidth: 1,
    },
    mobileInlineMenuSectionTitle: {
        fontSize: 11,
        fontWeight: '600',
        paddingHorizontal: 8,
        paddingTop: 4,
        paddingBottom: 6,
    },
    mobileInlineMenuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 7,
    },
    mobileInlineMenuLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        flex: 1,
        minWidth: 0,
    },
    mobileInlineMenuIcon: {
        width: 24,
        height: 24,
        borderRadius: 5,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    mobileInlineMenuMentionAvatar: {
        borderRadius: 12,
        backgroundColor: '#f43f5e',
    },
    mobileInlineMenuIconText: {
        fontSize: 12,
        fontWeight: '700',
    },
    mobileInlineMenuLabel: {
        fontSize: 13.5,
        fontWeight: '500',
        flexShrink: 1,
    },
    mobileInlineMenuShortcut: {
        fontSize: 11,
        flexShrink: 0,
    },
    mobileInlineMenuMeta: {
        fontSize: 11,
        maxWidth: 96,
        flexShrink: 0,
    },
    mobileInlineMenuEmpty: {
        paddingVertical: 16,
        paddingHorizontal: 10,
        textAlign: 'center',
        fontSize: 12.5,
    },
    inTreeModalOverlay: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 1000,
        elevation: 24,
    },
    modalKeyboardAvoid: {
        flex: 1,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCardScroll: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '100%',
        flexGrow: 0,
        flexShrink: 1,
    },
    modalCardScrollContent: {
        flexGrow: 1,
    },
    modalCloseBtn: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCloseBtnText: {
        fontSize: 12,
        fontWeight: '700',
        lineHeight: 14,
    },
    inputModalCard: {
        width: '100%',
        maxWidth: 420,
        borderRadius: 12,
        borderWidth: 1,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 8,
    },
    inputModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 14,
        gap: 12,
    },
    inputModalTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    docModalSubtitle: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 2,
    },
    statusBanner: {
        fontSize: 12.5,
        fontWeight: '600',
        marginTop: 4,
    },
    modalTextInput: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        marginBottom: 12,
    },
    mobileImportTextArea: {
        minHeight: 130,
        maxHeight: 220,
    },
    modalButtonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 4,
    },
    modalButton: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 6,
        borderWidth: 1,
    },
    modalButtonText: {
        fontSize: 13,
        fontWeight: '600',
    },
    modalButtonPrimary: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 6,
    },
    modalButtonPrimaryText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
});
