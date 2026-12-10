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
const editorHtml_1 = require("./editorHtml");
const lekhaTheme_1 = require("./lekhaTheme");
const serializers_1 = require("./serializers");
const LekhaToolbar_1 = require("./LekhaToolbar");
const ICON_CODEBLOCK = require('./assets/icons/codeblock.png');
const ICON_CALLOUT = require('./assets/icons/callout.png');
const ICON_TOGGLE = require('./assets/icons/toggle.png');
const ICON_BOOKMARK = require('./assets/icons/bookmark.png');
const ICON_YOUTUBE = require('./assets/icons/youtube.png');
const ICON_MENTION = require('./assets/icons/mention.png');
const ICON_WIKILINK = require('./assets/icons/wikilink.png');
const ALL_EXPORT_FORMATS = ['pdf', 'json', 'markdown', 'html', 'text'];
const EXPORT_OPTION_DESCRIPTIONS = {
    pdf: 'Multi-page formatted PDF (.pdf)',
    json: 'TipTap JSON & document package (.json)',
    markdown: 'GFM Markdown with tasks & code (.md)',
    html: 'Standalone styled web page (.html)',
    text: 'Clean unformatted plain text (.txt)',
};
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
    return false;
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
exports.LekhaEditor = (0, react_1.forwardRef)(({ isDark = false, initialContent = '<p></p>', placeholder, mentions = lekhaTheme_1.DEFAULT_MENTIONS, wikiLinks = lekhaTheme_1.DEFAULT_WIKILINKS, showStatsBar = true, showExportImport = true, headerLeft, documentTitle, exportFormats = ALL_EXPORT_FORMATS, autofocus = false, toolbarPosition = 'top', onChange, onHtmlChange, onStatsChange, onExport, onImport, onImportRequest, onMentionPress, onWikiLinkPress, }, ref) => {
    const isMobile = react_native_1.Platform.OS !== 'web';
    const availableExportFormats = (0, react_1.useMemo)(() => (exportFormats.length > 0 ? exportFormats : ALL_EXPORT_FORMATS), [exportFormats]);
    const bgColor = isDark ? '#09090b' : '#ffffff';
    const cardBg = isDark ? '#18181b' : '#ffffff';
    const surfaceBg = isDark ? '#27272a' : '#f8fafc';
    const textColor = isDark ? '#f4f4f5' : '#09090b';
    const subtextColor = isDark ? '#a1a1aa' : '#64748b';
    const borderColor = isDark ? '#27272a' : '#e2e8f0';
    const activeColor = isDark ? '#4338ca' : '#6366f1';
    // Root measurement & directional tooltip state (Web hover)
    const rootViewRef = (0, react_1.useRef)(null);
    const webImportInputRef = (0, react_1.useRef)(null);
    const [activeTooltip, setActiveTooltip] = (0, react_1.useState)(null);
    const [rootRect, setRootRect] = (0, react_1.useState)(null);
    const handleShowTooltip = (0, react_1.useCallback)((payload) => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        (0, LekhaToolbar_1.measureElementRect)(rootViewRef.current).then((measuredRoot) => {
            if (measuredRoot)
                setRootRect(measuredRoot);
            setActiveTooltip(payload);
        });
    }, []);
    const handleHideTooltip = (0, react_1.useCallback)((id) => {
        setActiveTooltip((prev) => {
            if (!prev)
                return null;
            if (!id || prev.id === id)
                return null;
            return prev;
        });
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
                    height: 40,
                    minHeight: 40,
                    backgroundColor: isDark ? '#18181b' : '#ffffff',
                    borderTopWidth: 0,
                    borderBottomWidth: 0,
                    paddingHorizontal: 4,
                },
                toolbarButton: {
                    ...base.toolbar.toolbarButton,
                    paddingHorizontal: 5,
                    height: 40,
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
                    opacity: 0.4,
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
                    tintColor: isDark ? '#52525b' : '#cbd5e1',
                },
            },
        };
    }, [isDark]);
    // Live word & character metrics (shown in bottom-right floating badge)
    const [stats, setStats] = (0, react_1.useState)({ words: 0, chars: 0 });
    const statsRef = (0, react_1.useRef)(stats);
    statsRef.current = stats;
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
    const [videoModalVisible, setVideoModalVisible] = (0, react_1.useState)(false);
    const [videoUrl, setVideoUrl] = (0, react_1.useState)('');
    const [videoTitle, setVideoTitle] = (0, react_1.useState)('');
    const [bookmarkModalVisible, setBookmarkModalVisible] = (0, react_1.useState)(false);
    const [bookmarkUrl, setBookmarkUrl] = (0, react_1.useState)('');
    const [bookmarkTitle, setBookmarkTitle] = (0, react_1.useState)('');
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
    // Refs to prevent stale closures and suppress spurious initial onHtmlChange
    const hasUserEditedRef = (0, react_1.useRef)(false);
    const lastHtmlRef = (0, react_1.useRef)(initialContent);
    const onChangeRef = (0, react_1.useRef)(onChange);
    const onHtmlChangeRef = (0, react_1.useRef)(onHtmlChange);
    const onExportRef = (0, react_1.useRef)(onExport);
    const onImportRef = (0, react_1.useRef)(onImport);
    const onImportRequestRef = (0, react_1.useRef)(onImportRequest);
    const documentTitleRef = (0, react_1.useRef)(documentTitle);
    const isDarkRef = (0, react_1.useRef)(isDark);
    const mentionsRef = (0, react_1.useRef)(mentions);
    const wikiLinksRef = (0, react_1.useRef)(wikiLinks);
    onChangeRef.current = onChange;
    onHtmlChangeRef.current = onHtmlChange;
    onExportRef.current = onExport;
    onImportRef.current = onImport;
    onImportRequestRef.current = onImportRequest;
    documentTitleRef.current = documentTitle;
    isDarkRef.current = isDark;
    mentionsRef.current = mentions;
    wikiLinksRef.current = wikiLinks;
    const handleBridgeChange = (0, react_1.useCallback)(() => {
        hasUserEditedRef.current = true;
        onChangeRef.current?.();
    }, []);
    // Initialize editor bridge with custom bundled TipTap runtime
    const editor = (0, tentap_editor_1.useEditorBridge)({
        customSource: editorHtml_1.editorHtml,
        autofocus,
        avoidIosKeyboard: true,
        scrollBottomOffset: 24,
        theme: theme,
        initialContent,
        onChange: handleBridgeChange,
    });
    const html = (0, tentap_editor_1.useEditorContent)(editor, {
        type: 'html',
        debounceInterval: 150,
    });
    (0, react_1.useEffect)(() => {
        if (hasUserEditedRef.current && html !== undefined && html !== lastHtmlRef.current) {
            lastHtmlRef.current = html;
            onHtmlChangeRef.current?.(html);
        }
    }, [html]);
    // Safe document readers & exporters
    const readCurrentHTML = (0, react_1.useCallback)(async () => {
        try {
            const value = await editor.getHTML();
            return typeof value === 'string' ? value : lastHtmlRef.current || '<p></p>';
        }
        catch (_) {
            return lastHtmlRef.current || '<p></p>';
        }
    }, [editor]);
    const readCurrentJSON = (0, react_1.useCallback)(async () => {
        try {
            const value = await editor.getJSON();
            return (value && typeof value === 'object' ? value : { type: 'doc', content: [] });
        }
        catch (_) {
            return { type: 'doc', content: [] };
        }
    }, [editor]);
    const readCurrentText = (0, react_1.useCallback)(async () => {
        try {
            const value = await editor.getText();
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
            hasUserEditedRef.current = true;
        }
        else if (typeof content === 'string') {
            lastHtmlRef.current = content;
        }
        editor.setContent(content, { emitUpdate: emitChange });
    }, [editor]);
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
    }, [applySetContent, editor]);
    const copyBtnRef = (0, react_1.useRef)(null);
    const importBtnRef = (0, react_1.useRef)(null);
    const exportBtnRef = (0, react_1.useRef)(null);
    const openExportModal = (0, react_1.useCallback)((defaultFormat) => {
        setActiveTooltip(null);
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
    }, [availableExportFormats]);
    const toggleExportDropdown = (0, react_1.useCallback)(() => {
        if (exportDropdownVisible) {
            setExportDropdownVisible(false);
            return;
        }
        openExportModal();
    }, [exportDropdownVisible, openExportModal]);
    // Direct 1-click Import handler (Web native file input / Mobile custom picker or paste sheet)
    const handleDirectImportPress = (0, react_1.useCallback)(async () => {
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
                react_native_1.Alert.alert('Import Failed', err?.message || 'Unable to import selected file.');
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
        // Clean Mobile Paste / Quick Import sheet when no custom picker prop is supplied
        setMobileImportError(null);
        setMobileImportModalVisible(true);
    }, [flashHeaderStatus, performImportDocument]);
    const handleConfirmMobileImport = async () => {
        const raw = mobileImportInput.trim();
        if (!raw) {
            setMobileImportError('Paste Markdown, JSON, HTML, or text content to import.');
            return;
        }
        try {
            const res = await performImportDocument(raw, { format: 'auto', mode: 'replace' });
            setMobileImportInput('');
            setMobileImportError(null);
            setMobileImportModalVisible(false);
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
        importDocument: performImportDocument,
        insertContent: (content) => {
            hasUserEditedRef.current = true;
            editor.insertContent(content);
        },
        clear: (options) => applySetContent('<p></p>', options),
        focus: (pos) => editor.focus(pos ?? null),
        blur: () => editor.blur(),
        openExportModal,
        openImportModal,
    }), [
        applySetContent,
        editor,
        openExportModal,
        openImportModal,
        performExportDocument,
        performImportDocument,
        readCurrentHTML,
        readCurrentJSON,
        readCurrentText,
    ]);
    // Inject dynamic theme styling whenever dark mode, platform, or placeholder changes
    const applyTheme = (0, react_1.useCallback)(() => {
        const css = (0, lekhaTheme_1.getLekhaThemeCss)(isDark, isMobile, placeholder);
        if (editor.injectCSS) {
            editor.injectCSS(css, 'rn-lekha-theme-css');
        }
    }, [isDark, isMobile, placeholder, editor]);
    // Sync custom mentions & wikiLinks suggestions to the inline menu runtime
    const applySuggestions = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapSetSuggestions) {
          window.tiptapSetSuggestions(${JSON.stringify({ mentions, wikiLinks })});
        }
        true;
      `);
    }, [editor, mentions, wikiLinks]);
    (0, react_1.useEffect)(() => {
        const timer = setTimeout(() => {
            applyTheme();
            applySuggestions();
        }, 150);
        return () => clearTimeout(timer);
    }, [applyTheme, applySuggestions]);
    // Central processor for messages from TipTap web runtime
    const processEditorData = (0, react_1.useCallback)((data) => {
        if (!data || !data.type)
            return;
        if (data.type === 'EDITOR_READY') {
            applyTheme();
            applySuggestions();
        }
        else if (data.type === 'EDITOR_STATS') {
            const nextStats = {
                words: data.words || 0,
                chars: data.chars || 0,
            };
            setStats(nextStats);
            onStatsChange?.(nextStats);
        }
        else if (data.type === 'OPEN_BOOKMARK_MODAL') {
            setBookmarkModalVisible(true);
        }
        else if (data.type === 'OPEN_YOUTUBE_MODAL') {
            setVideoModalVisible(true);
        }
        else if (data.type === 'WIKILINK_CLICK') {
            if (onWikiLinkPress) {
                onWikiLinkPress({ title: data.title, pageId: data.pageId });
            }
            else {
                react_native_1.Alert.alert('Internal Note', `Linked page: ${data.title}`);
            }
        }
        else if (data.type === 'MENTION_CLICK') {
            if (onMentionPress) {
                onMentionPress({ id: data.id, label: data.label });
            }
            else {
                react_native_1.Alert.alert('Member Mention', `@${data.label || data.id}`);
            }
        }
        else if (data.type === 'OPEN_URL' && data.url) {
            if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
                window.open(data.url, '_blank', 'noopener,noreferrer');
            }
            else {
                react_native_1.Linking.openURL(data.url).catch(() => { });
            }
        }
    }, [applySuggestions, applyTheme, onMentionPress, onStatsChange, onWikiLinkPress]);
    const handleWebViewMessage = (event) => {
        try {
            const data = typeof event.nativeEvent?.data === 'string'
                ? JSON.parse(event.nativeEvent.data)
                : event.nativeEvent?.data;
            processEditorData(data);
        }
        catch (_) { }
    };
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS === 'web' && typeof window !== 'undefined') {
            const handleWebMsg = (e) => {
                try {
                    const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
                    processEditorData(data);
                }
                catch (_) { }
            };
            window.addEventListener('message', handleWebMsg);
            return () => window.removeEventListener('message', handleWebMsg);
        }
    }, [processEditorData]);
    const handleCloseYoutubeModal = () => {
        setVideoUrl('');
        setVideoTitle('');
        setVideoModalVisible(false);
    };
    const handleInsertYoutube = () => {
        const cleanUrl = videoUrl.trim();
        if (!cleanUrl)
            return;
        const cleanTitle = videoTitle.trim();
        editor.injectJS?.(`
        if (window.tiptapInsertYoutube) {
          window.tiptapInsertYoutube(${JSON.stringify(cleanUrl)}, ${JSON.stringify(cleanTitle)});
        }
        true;
      `);
        handleCloseYoutubeModal();
    };
    const handleInsertCodeBlock = (0, react_1.useCallback)((lang = 'typescript') => {
        editor.injectJS?.(`
          if (window.tiptapInsertCodeBlock) {
            window.tiptapInsertCodeBlock(${JSON.stringify(lang)});
          }
          true;
        `);
    }, [editor]);
    const handleInsertCallout = (0, react_1.useCallback)((type = 'info') => {
        editor.injectJS?.(`
          if (window.tiptapInsertCallout) {
            window.tiptapInsertCallout(${JSON.stringify(type)});
          }
          true;
        `);
    }, [editor]);
    const handleInsertToggle = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapInsertToggle) {
          window.tiptapInsertToggle();
        }
        true;
      `);
    }, [editor]);
    const handleCloseBookmarkModal = () => {
        setBookmarkUrl('');
        setBookmarkTitle('');
        setBookmarkModalVisible(false);
    };
    const handleInsertBookmark = () => {
        const url = bookmarkUrl.trim() || 'https://linear.app';
        const title = bookmarkTitle.trim() || url;
        editor.injectJS?.(`
        if (window.tiptapInsertBookmark) {
          window.tiptapInsertBookmark(${JSON.stringify(url)}, ${JSON.stringify(title)});
        }
        true;
      `);
        handleCloseBookmarkModal();
    };
    const handleOpenMentionMenu = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapOpenMentionMenu) {
          window.tiptapOpenMentionMenu();
        }
        true;
      `);
    }, [editor]);
    const handleOpenWikiLinkMenu = (0, react_1.useCallback)(() => {
        editor.injectJS?.(`
        if (window.tiptapOpenWikiLinkMenu) {
          window.tiptapOpenWikiLinkMenu();
        }
        true;
      `);
    }, [editor]);
    // Header Copy action (copies rich HTML + Markdown to clipboard, or Shares on mobile)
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
                await react_native_1.Share.share({
                    message: markdown,
                    title: documentTitleRef.current || 'Lekha Document',
                });
                setCopySuccess(true);
                flashHeaderStatus('✓ Shared');
                setTimeout(() => setCopySuccess(false), 1800);
            }
        }
        catch (_) { }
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
            react_native_1.Alert.alert('Import Error', err?.message || 'Could not import selected file.');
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
                await react_native_1.Share.share({
                    message: payload.format === 'pdf'
                        ? `${payload.filename} (PDF Base64: ${payload.base64?.slice(0, 64) || ''}...)`
                        : payload.content,
                    title: payload.filename,
                });
                setExportDropdownVisible(false);
                flashHeaderStatus(`✓ Shared ${payload.filename}`);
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
            active: () => false,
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
            active: () => false,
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
            onPress: () => () => setBookmarkModalVisible(true),
            active: () => false,
            disabled: () => false,
            image: () => ICON_BOOKMARK,
        },
        {
            id: 'youtube',
            label: 'YouTube Video',
            description: 'Embed a playable YouTube video card',
            shortcut: '/youtube',
            onPress: () => () => setVideoModalVisible(true),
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
        handleInsertCodeBlock,
        handleInsertCallout,
        handleInsertToggle,
        handleOpenMentionMenu,
        handleOpenWikiLinkMenu,
    ]);
    const toolbarPreferredPlacement = toolbarPosition === 'bottom' ? 'above' : 'below';
    const showHeaderTooltip = (id, refNode, title, description) => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        (0, LekhaToolbar_1.measureElementRect)(refNode).then((rect) => {
            if (!rect)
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
    const renderToolbar = (placement) => (<react_native_1.View testID="lekha-toolbar" style={[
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
                },
        ]}>
        <LekhaToolbar_1.LekhaToolbar editor={editor} items={lekhaToolbarItems} headingItems={lekhaHeadingItems} preferredTooltipPlacement={toolbarPreferredPlacement} onShowTooltip={handleShowTooltip} onHideTooltip={handleHideTooltip} hidden={false}/>
      </react_native_1.View>);
    const showTopHeaderRow = Boolean(headerLeft) || showExportImport || Boolean(headerStatusMsg);
    // Compute anchored dropdown coordinates inside window bounds
    const windowDims = react_native_1.Dimensions.get('window');
    const winW = react_native_1.Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerWidth
        : windowDims.width;
    const winH = react_native_1.Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerHeight
        : windowDims.height;
    const dropdownWidth = Math.min(284, winW - 16);
    const dropdownMaxHeight = Math.min(276, Math.max(160, winH - 96));
    const anchorTop = exportTriggerRect
        ? exportTriggerRect.y + exportTriggerRect.height + 6
        : 48;
    const dropdownTop = anchorTop + dropdownMaxHeight > winH - 12 && exportTriggerRect && exportTriggerRect.y > dropdownMaxHeight + 12
        ? Math.max(8, exportTriggerRect.y - dropdownMaxHeight - 6)
        : Math.max(8, Math.min(anchorTop, winH - dropdownMaxHeight - 12));
    const dropdownRight = exportTriggerRect
        ? Math.max(8, Math.min(winW - (exportTriggerRect.x + exportTriggerRect.width), winW - dropdownWidth - 8))
        : 10;
    return (<react_native_1.View ref={rootViewRef} style={[styles.container, { backgroundColor: bgColor }]}>
        {showTopHeaderRow && (<react_native_1.View testID="lekha-header-bar" style={[styles.headerBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
            <react_native_1.View style={styles.headerLeftSlot}>
              {headerLeft}
              {headerStatusMsg ? (<react_native_1.Text testID="lekha-header-status" style={[styles.headerStatusChip, { color: isDark ? '#34d399' : '#059669' }]} numberOfLines={1}>
                  {headerStatusMsg}
                </react_native_1.Text>) : null}
            </react_native_1.View>

            {showExportImport && (<react_native_1.View style={styles.statsActions}>
                {/* Copy Document Button */}
                <react_native_1.TouchableOpacity ref={copyBtnRef} testID="lekha-copy-btn" style={[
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

                {/* Direct Import Button (Computer file dialog on Web, native/paste sheet on Mobile) */}
                {react_native_1.Platform.OS === 'web' && !onImportRequest ? (<react_native_1.View ref={importBtnRef} testID="lekha-import-btn" style={[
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
                        'data-testid': 'lekha-import-file-input',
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
                  </react_native_1.View>) : (<react_native_1.TouchableOpacity ref={importBtnRef} testID="lekha-import-btn" style={[styles.headerActionBtn, { borderColor, backgroundColor: surfaceBg }]} onPress={handleDirectImportPress} activeOpacity={0.7} accessibilityLabel="Import document">
                    <react_native_1.Text style={[styles.headerActionText, { color: textColor }]}>Import</react_native_1.Text>
                  </react_native_1.TouchableOpacity>)}

                {/* Anchored Keyboard-Navigable Export Dropdown Trigger */}
                <react_native_1.TouchableOpacity ref={exportBtnRef} testID="lekha-export-btn" style={[
                    styles.headerActionBtn,
                    {
                        borderColor: exportDropdownVisible ? activeColor : borderColor,
                        backgroundColor: exportDropdownVisible
                            ? isDark
                                ? 'rgba(99, 102, 241, 0.22)'
                                : 'rgba(99, 102, 241, 0.12)'
                            : surfaceBg,
                    },
                ]} onPress={toggleExportDropdown} activeOpacity={0.7} accessibilityLabel="Export document" accessibilityState={{ expanded: exportDropdownVisible }} {...(react_native_1.Platform.OS === 'web'
                ? {
                    onMouseEnter: () => showHeaderTooltip('hdr-export', exportBtnRef.current, 'Export Document', 'Choose a format to export immediately: PDF (.pdf), TipTap JSON (.json), Markdown (.md), HTML (.html), or Plain Text (.txt).'),
                    onMouseLeave: () => handleHideTooltip('hdr-export'),
                }
                : {})}>
                  <react_native_1.Text style={[
                    styles.headerActionText,
                    {
                        color: exportDropdownVisible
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

        <tentap_editor_1.EditorKeyboardAvoidingView style={styles.keyboardAvoiding}>
          {toolbarPosition === 'top' && renderToolbar('top')}

          <react_native_1.View style={styles.editorContainer}>
            <tentap_editor_1.RichText editor={editor} style={[styles.richText, { backgroundColor: bgColor }]} onMessage={handleWebViewMessage} exclusivelyUseCustomOnMessage={false}/>

            {/* Floating Bottom-Right Word & Character Counter (stays anchored at bottom-right while scrolling) */}
            {showStatsBar && (<react_native_1.View testID="lekha-stats-bar" pointerEvents="none" style={[
                styles.statsFloatingBadge,
                {
                    backgroundColor: isDark
                        ? 'rgba(24, 24, 27, 0.92)'
                        : 'rgba(248, 250, 252, 0.94)',
                    borderColor,
                },
            ]}>
                <react_native_1.Text style={[styles.statsFloatingText, { color: subtextColor }]} numberOfLines={1}>
                  {stats.words} words • {stats.chars} characters
                </react_native_1.Text>
              </react_native_1.View>)}
          </react_native_1.View>

          {toolbarPosition === 'bottom' && renderToolbar('bottom')}
        </tentap_editor_1.EditorKeyboardAvoidingView>

        {/* Directional Web Hover Tooltip Overlay */}
        <LekhaToolbar_1.LekhaTooltipOverlay tooltip={activeTooltip} rootRect={rootRect} isDark={isDark}/>

        {/* Anchored Keyboard-Navigable Export Dropdown (No Auto-detect) */}
        <react_native_1.Modal visible={exportDropdownVisible} transparent animationType="none" onRequestClose={() => setExportDropdownVisible(false)}>
          <react_native_1.View style={styles.dropdownOverlayRoot} pointerEvents="box-none">
            <react_native_1.Pressable testID="lekha-export-backdrop" style={react_native_1.StyleSheet.absoluteFill} onPress={() => setExportDropdownVisible(false)}/>
            <react_native_1.View ref={exportDropdownCardRef} testID="lekha-export-dropdown" style={[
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
                <ModalCloseButton onPress={() => setExportDropdownVisible(false)} isDark={isDark} testID="lekha-export-close-btn"/>
              </react_native_1.View>

              <react_native_1.ScrollView ref={exportScrollRef} testID="lekha-export-scroll" style={styles.exportDropdownList} contentContainerStyle={styles.exportDropdownListContent} onScroll={(e) => {
            exportScrollOffsetRef.current = e.nativeEvent.contentOffset.y;
        }} scrollEventThrottle={16} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
                {availableExportFormats.map((fmt, idx) => {
            const meta = serializers_1.EXPORT_FORMAT_META[fmt];
            const isBusy = exportBusyFormat === fmt;
            const isHighlighted = highlightedExportIdx === idx;
            return (<react_native_1.TouchableOpacity key={fmt} ref={(el) => {
                    exportRowRefs.current[idx] = el;
                }} testID={`lekha-export-option-${fmt}`} onLayout={(e) => {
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
                ]} onPress={() => handleSelectDirectExport(fmt)} disabled={exportBusyFormat !== null} activeOpacity={0.75} accessibilityRole="menuitem" accessibilityState={{ selected: isHighlighted }} {...(react_native_1.Platform.OS === 'web'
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
                        <react_native_1.Text style={[styles.exportOptionDesc, { color: subtextColor }]} numberOfLines={1}>
                          {EXPORT_OPTION_DESCRIPTIONS[fmt]}
                        </react_native_1.Text>
                      </react_native_1.View>
                      {isBusy && <react_native_1.ActivityIndicator size="small" color={activeColor}/>}
                    </react_native_1.TouchableOpacity>);
        })}
              </react_native_1.ScrollView>

              {exportErrorMsg ? (<react_native_1.Text testID="lekha-export-error" style={[styles.dropdownErrorText, { color: '#ef4444' }]}>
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

        {/* Mobile Quick Import Sheet (when custom picker prop is omitted on iOS/Android) */}
        <react_native_1.Modal visible={mobileImportModalVisible} transparent animationType="fade" onRequestClose={() => setMobileImportModalVisible(false)}>
          <react_native_1.View style={styles.modalBackdrop}>
            <react_native_1.View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
              <react_native_1.View style={styles.inputModalHeader}>
                <react_native_1.View style={{ flex: 1 }}>
                  <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
                    Import Document
                  </react_native_1.Text>
                  <react_native_1.Text style={[styles.docModalSubtitle, { color: subtextColor }]}>
                    Paste Markdown, TipTap JSON, HTML, or Plain Text
                  </react_native_1.Text>
                </react_native_1.View>
                <ModalCloseButton onPress={() => setMobileImportModalVisible(false)} isDark={isDark} testID="lekha-mobile-import-close-btn"/>
              </react_native_1.View>
              <react_native_1.TextInput style={[
            styles.modalTextInput,
            styles.mobileImportTextArea,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Paste Markdown, HTML, JSON, or plain text here..." placeholderTextColor={subtextColor} value={mobileImportInput} onChangeText={(txt) => {
            setMobileImportInput(txt);
            if (mobileImportError)
                setMobileImportError(null);
        }} multiline textAlignVertical="top"/>
              {mobileImportError ? (<react_native_1.Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
                  {mobileImportError}
                </react_native_1.Text>) : null}
              <react_native_1.View style={styles.modalButtonRow}>
                <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={() => setMobileImportModalVisible(false)}>
                  <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
                </react_native_1.TouchableOpacity>
                <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]} onPress={handleConfirmMobileImport}>
                  <react_native_1.Text style={styles.modalButtonPrimaryText}>Import</react_native_1.Text>
                </react_native_1.TouchableOpacity>
              </react_native_1.View>
            </react_native_1.View>
          </react_native_1.View>
        </react_native_1.Modal>

        {/* YouTube URL Modal */}
        <react_native_1.Modal visible={videoModalVisible} transparent animationType="fade" onRequestClose={handleCloseYoutubeModal}>
          <react_native_1.View style={styles.modalBackdrop}>
            <react_native_1.View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
              <react_native_1.View style={styles.inputModalHeader}>
                <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
                  Embed YouTube Video
                </react_native_1.Text>
                <ModalCloseButton onPress={handleCloseYoutubeModal} isDark={isDark} testID="lekha-youtube-close-btn"/>
              </react_native_1.View>
              <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="https://www.youtube.com/watch?v=..." placeholderTextColor={subtextColor} value={videoUrl} onChangeText={setVideoUrl} autoCapitalize="none" autoCorrect={false}/>
              <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Video Title (Optional)" placeholderTextColor={subtextColor} value={videoTitle} onChangeText={setVideoTitle}/>
              <react_native_1.View style={styles.modalButtonRow}>
                <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseYoutubeModal}>
                  <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
                </react_native_1.TouchableOpacity>
                <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: '#ef4444' }]} onPress={handleInsertYoutube}>
                  <react_native_1.Text style={styles.modalButtonPrimaryText}>Embed</react_native_1.Text>
                </react_native_1.TouchableOpacity>
              </react_native_1.View>
            </react_native_1.View>
          </react_native_1.View>
        </react_native_1.Modal>

        {/* Bookmark URL Modal */}
        <react_native_1.Modal visible={bookmarkModalVisible} transparent animationType="fade" onRequestClose={handleCloseBookmarkModal}>
          <react_native_1.View style={styles.modalBackdrop}>
            <react_native_1.View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
              <react_native_1.View style={styles.inputModalHeader}>
                <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>
                  Insert Web Bookmark
                </react_native_1.Text>
                <ModalCloseButton onPress={handleCloseBookmarkModal} isDark={isDark} testID="lekha-bookmark-close-btn"/>
              </react_native_1.View>
              <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="https://example.com" placeholderTextColor={subtextColor} value={bookmarkUrl} onChangeText={setBookmarkUrl} autoCapitalize="none" autoCorrect={false}/>
              <react_native_1.TextInput style={[
            styles.modalTextInput,
            { backgroundColor: surfaceBg, color: textColor, borderColor },
        ]} placeholder="Title (Optional)" placeholderTextColor={subtextColor} value={bookmarkTitle} onChangeText={setBookmarkTitle}/>
              <react_native_1.View style={styles.modalButtonRow}>
                <react_native_1.TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseBookmarkModal}>
                  <react_native_1.Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</react_native_1.Text>
                </react_native_1.TouchableOpacity>
                <react_native_1.TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]} onPress={handleInsertBookmark}>
                  <react_native_1.Text style={styles.modalButtonPrimaryText}>Insert</react_native_1.Text>
                </react_native_1.TouchableOpacity>
              </react_native_1.View>
            </react_native_1.View>
          </react_native_1.View>
        </react_native_1.Modal>
      </react_native_1.View>);
});
exports.LekhaEditor.displayName = 'LekhaEditor';
const styles = react_native_1.StyleSheet.create({
    container: {
        flex: 1,
        position: 'relative',
    },
    keyboardAvoiding: {
        flex: 1,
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
    editorContainer: {
        flex: 1,
        minHeight: 0,
        position: 'relative',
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
        maxHeight: 205,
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
        minWidth: 40,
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
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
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
