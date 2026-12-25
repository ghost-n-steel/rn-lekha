import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Dimensions,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import {
  EditorKeyboardAvoidingView,
  Images,
  RichText,
  ToolbarContext,
  useEditorBridge,
  useEditorContent,
  useKeyboard,
  darkEditorTheme,
  defaultEditorTheme,
  type EditorBridge,
} from '@10play/tentap-editor';
import {
  copyTextToNativeClipboard,
  getInitialSafeAreaMetrics,
  pickMobileDocument,
  shareExportedDocumentOnMobile,
} from './nativeBridge';
import { editorHtml } from './editorHtml';
import { getLekhaThemeCss } from './lekhaTheme';
import {
  createWebInlineMenuHost,
  type InlineMenuHostState,
  type WebInlineMenuHostHandle,
} from './inlineMenuWebHost';
import {
  EXPORT_FORMAT_META,
  buildExportPayloadAsync,
  detectDocxBinary,
  htmlToMarkdown,
  htmlToPlainText,
  parseImportedDocumentAsync,
} from './serializers';
import {
  broadcastLekhaPresence,
  createLekhaSenderId,
  flushLekhaDoc,
  loadLekhaDoc,
  loadLekhaDocAsync,
  saveLekhaDoc,
  subscribeLekhaSync,
} from './storage';
import {
  LekhaToolbar,
  LekhaTooltipOverlay,
  ShowToolbarIcon,
  measureElementRect,
  sanitizeExternalUrl,
  type LekhaToolbarItem,
  type LekhaTooltipPayload,
  type TooltipRect,
} from './LekhaToolbar';
import type {
  EditorStats,
  LekhaCollaborator,
  LekhaDocumentFormat,
  LekhaEditorProps,
  LekhaEditorRef,
  LekhaExportPayload,
  LekhaImportFormat,
  LekhaImportOptions,
  LekhaImportedResult,
  MentionItem,
  ToolbarPosition,
  WikiLinkItem,
} from './types';

const ICON_CODEBLOCK = require('./assets/icons/codeblock.png');
const ICON_CALLOUT = require('./assets/icons/callout.png');
const ICON_TOGGLE = require('./assets/icons/toggle.png');
const ICON_BOOKMARK = require('./assets/icons/bookmark.png');
const ICON_YOUTUBE = require('./assets/icons/youtube.png');
const ICON_MENTION = require('./assets/icons/mention.png');
const ICON_WIKILINK = require('./assets/icons/wikilink.png');

const ALL_EXPORT_FORMATS: LekhaDocumentFormat[] = ['docx', 'pdf', 'json', 'markdown', 'html', 'text'];
const EMPTY_MENTIONS: MentionItem[] = [];
const EMPTY_WIKILINKS: WikiLinkItem[] = [];
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function extractYoutubeVideoId(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_VIDEO_ID_RE.test(seg) ? seg : '';
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        const v = (parsed.searchParams.get('v') || '').trim();
        return YOUTUBE_VIDEO_ID_RE.test(v) ? v : '';
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        return YOUTUBE_VIDEO_ID_RE.test(parts[1]) ? parts[1] : '';
      }
    }
    return '';
  } catch {
    return '';
  }
}
const RPC_SAFETY_TIMEOUT_MS = 4000;
const PRESENCE_STALE_MS = 35000;
const TENTAP_CONTROLLER_SYMBOL = Symbol.for('@10play/tentap-editor/controller');

function injectLekhaBootIntoHtml(
  html: string,
  themeCss: string,
  bootPayload: Record<string, unknown>
): string {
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

const EXPORT_OPTION_DESCRIPTIONS: Record<LekhaDocumentFormat, string> = {
  docx: 'Word document (.docx)',
  pdf: 'Multi-page formatted PDF (.pdf)',
  json: 'TipTap JSON package (.json)',
  markdown: 'GFM Markdown file (.md)',
  html: 'Standalone web page (.html)',
  text: 'Clean unformatted text (.txt)',
};

function getCollaboratorColor(id: string, explicitColor?: string): string {
  if (explicitColor) return explicitColor;
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return COLLABORATOR_PALETTE[Math.abs(hash) % COLLABORATOR_PALETTE.length];
}

function getInitials(name: string): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function withRpcTimeout<T>(promise: Promise<T>, timeoutMs: number = RPC_SAFETY_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Editor RPC timed out'));
    }, timeoutMs);
    promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function inferFormatFromFilename(filename?: string): LekhaImportFormat | 'auto' {
  if (!filename) return 'auto';
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'docx') return 'docx';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'json' || ext === 'lekha') return 'json';
  if (ext === 'txt') return 'text';
  return 'auto';
}

async function copyStringToClipboard(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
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
    } catch (_) {
      return false;
    }
  }
  return copyTextToNativeClipboard(text);
}

async function copyRichAndMarkdownToClipboard(html: string, markdown: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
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
    } catch (_) {}
    return copyStringToClipboard(markdown);
  }
  return false;
}

// React Native Web's Alert.alert is a no-op, which made import failures
// (and default mention/wikilink presses) completely silent on web. Route
// through window.alert on web so users actually see the message; native
// keeps the platform Alert. Falls back to Alert if window.alert throws.
function showLekhaAlert(title: string, message?: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.alert(message ? `${title}\n\n${message}` : title);
      return;
    } catch (_) {}
  }
  Alert.alert(title, message);
}

function triggerWebDownload(
  filename: string,
  content: string | Uint8Array,
  mimeType: string
): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const blobPart: BlobPart =
    content instanceof Uint8Array ? new Uint8Array(content) : content;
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

function readWebFileArrayBuffer(file: any): Promise<ArrayBuffer> {
  if (typeof file?.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader unavailable'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

function readWebFileText(file: any): Promise<string> {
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

const ModalCloseButton: React.FC<{ onPress: () => void; isDark: boolean; testID?: string }> = ({
  onPress,
  isDark,
  testID,
}) => (
  <TouchableOpacity
    testID={testID}
    onPress={onPress}
    style={[
      styles.modalCloseBtn,
      {
        borderColor: isDark ? '#3f3f46' : '#e2e8f0',
        backgroundColor: isDark ? '#27272a' : '#f8fafc',
      },
    ]}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    activeOpacity={0.7}
    accessibilityLabel="Close dialog"
  >
    <Text style={[styles.modalCloseBtnText, { color: isDark ? '#e4e4e7' : '#475569' }]}>
      ✕
    </Text>
  </TouchableOpacity>
);

interface LekhaInputDialogProps {
  visible: boolean;
  onClose: () => void;
  useInTreeOverlay: boolean;
  modalTopPad: number;
  modalBottomPad: number;
  inTreeBottomPad: number;
  onBackdropLayout: (height: number) => void;
  cardBg: string;
  borderColor: string;
  testID?: string;
  children: React.ReactNode;
}

/**
 * Renders input modals in-tree on mobile full-height views so switching focus
 * between the editor WebView and modal TextInput stays within the same OS
 * window and keeps the active soft keyboard open without layout jumps.
 */
const LekhaInputDialog: React.FC<LekhaInputDialogProps> = ({
  visible,
  onClose,
  useInTreeOverlay,
  modalTopPad,
  modalBottomPad,
  inTreeBottomPad,
  onBackdropLayout,
  cardBg,
  borderColor,
  testID,
  children,
}) => {
  if (!visible) return null;

  const dialogBody = (
    <View
      testID={useInTreeOverlay ? testID : undefined}
      onLayout={
        useInTreeOverlay
          ? undefined
          : (e) => {
              const h = e.nativeEvent.layout.height;
              if (h > 0) onBackdropLayout(h);
            }
      }
      pointerEvents="auto"
      style={[
        useInTreeOverlay && styles.inTreeModalOverlay,
        styles.modalBackdrop,
        useInTreeOverlay
          ? {
              paddingTop: 14,
              paddingBottom: inTreeBottomPad,
              paddingHorizontal: 16,
            }
          : Platform.OS === 'android'
          ? {
              paddingTop: modalTopPad,
              paddingBottom: modalBottomPad,
              paddingHorizontal: 16,
            }
          : null,
      ]}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <ScrollView
        style={styles.modalCardScroll}
        contentContainerStyle={styles.modalCardScrollContent}
        bounces={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        <View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
          {children}
        </View>
      </ScrollView>
    </View>
  );

  if (useInTreeOverlay) {
    return dialogBody;
  }

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent={Platform.OS === 'android'}
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        enabled={Platform.OS === 'ios'}
        behavior="padding"
        style={styles.modalKeyboardAvoid}
      >
        {dialogBody}
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const LekhaEditor = forwardRef<LekhaEditorRef, LekhaEditorProps>(
  (
    {
      isDark = false,
      initialContent = '<p></p>',
      placeholder,
      mentions = EMPTY_MENTIONS,
      wikiLinks = EMPTY_WIKILINKS,
      showStatsBar,
      showExportImport = true,
      headerLeft,
      documentTitle,
      exportFormats = ALL_EXPORT_FORMATS,
      autofocus = false,
      toolbarPosition,
      showToolbarToggle = true,
      initialToolbarHidden = false,
      onToolbarHiddenChange,
      editable,
      readOnly = false,
      persistKey = null,
      storageAdapter,
      enableMultiTabSync,
      user,
      collaborators,
      onPresenceChange,
      testID = 'lekha',
      containerStyle,
      editorStyle,
      backgroundColor,
      contentPadding,
      minHeight,
      dynamicHeight = false,
      customCss,
      onChange,
      onHtmlChange,
      onJsonChange,
      onStatsChange,
      onExport,
      onImport,
      onImportRequest,
      onMentionPress,
      onWikiLinkPress,
      onOpenUrl,
    },
    ref
  ) => {
    const isMobile = Platform.OS !== 'web';
    const effectiveToolbarPosition: ToolbarPosition =
      toolbarPosition ?? (isMobile ? 'bottom' : 'top');
    const testIDPrefix = testID || 'lekha';
    const effectiveShowStatsBar = !isMobile && (showStatsBar ?? !dynamicHeight);
    const effectiveMultiTabSync = enableMultiTabSync ?? Boolean(persistKey);
    const { isKeyboardUp, keyboardHeight, keyboardTop, keyboardCoverHeight } = useKeyboard();
    const isKeyboardUpRef = useRef(isKeyboardUp);
    isKeyboardUpRef.current = isKeyboardUp;
    const [modalViewportH, setModalViewportH] = useState<number>(0);
    const [rootBottomInWindow, setRootBottomInWindow] = useState<number | null>(null);
    const initialSafeMetrics = useMemo(() => getInitialSafeAreaMetrics(), []);
    const [unpaddedBottomInset, setUnpaddedBottomInset] = useState<number>(0);

    const [imperativeEditable, setImperativeEditable] = useState<boolean | undefined>(undefined);
    useEffect(() => {
      setImperativeEditable(undefined);
    }, [editable, readOnly]);
    const isEditable = !readOnly && (imperativeEditable ?? editable ?? true);

    const availableExportFormats = useMemo(
      () => (exportFormats.length > 0 ? exportFormats : ALL_EXPORT_FORMATS),
      [exportFormats]
    );

    const windowDims = useWindowDimensions();

    const measureRootBottomInset = useCallback(() => {
      if (!isMobile || dynamicHeight) {
        setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
        setRootBottomInWindow((prev) => (prev === null ? prev : null));
        return;
      }
      const node = rootViewRef.current;
      if (!node || typeof node.measureInWindow !== 'function') return;
      try {
        node.measureInWindow((_x: number, y: number, _w: number, h: number) => {
          if (!Number.isFinite(y) || !Number.isFinite(h) || h <= 0) return;
          const viewBottom = Math.round(y + h);
          setRootBottomInWindow((prev) =>
            prev !== null && Math.abs(prev - viewBottom) <= 1 ? prev : viewBottom
          );
          if (!initialSafeMetrics || initialSafeMetrics.insets.bottom <= 0) {
            setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
            return;
          }
          const sameOrientation =
            (initialSafeMetrics.frame.height >= initialSafeMetrics.frame.width) ===
            (windowDims.height >= windowDims.width);
          if (!sameOrientation) {
            setUnpaddedBottomInset((prev) => (prev === 0 ? prev : 0));
            return;
          }
          const safeBottomLimit =
            initialSafeMetrics.frame.y +
            initialSafeMetrics.frame.height -
            initialSafeMetrics.insets.bottom;
          const overlap = Math.max(0, Math.round(viewBottom - safeBottomLimit));
          const needed = Math.min(initialSafeMetrics.insets.bottom, overlap);
          setUnpaddedBottomInset((prev) => (Math.abs(prev - needed) <= 1 ? prev : needed));
        });
      } catch (_) {}
    }, [dynamicHeight, initialSafeMetrics, isMobile, windowDims.height, windowDims.width]);

    useEffect(() => {
      measureRootBottomInset();
    }, [measureRootBottomInset]);
    const flattenedEditorStyle = useMemo(
      () => (StyleSheet.flatten(editorStyle) as ViewStyle | undefined) || undefined,
      [editorStyle]
    );
    const defaultSurfaceBg = isDark ? '#09090b' : '#ffffff';
    const bgColor = backgroundColor ?? defaultSurfaceBg;
    const editorSurfaceBg =
      backgroundColor ??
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
    const rootViewRef = useRef<any>(null);
    const webImportInputRef = useRef<any>(null);
    const hoveredTooltipIdRef = useRef<string | null>(null);
    const [activeTooltip, setActiveTooltip] = useState<LekhaTooltipPayload | null>(null);
    const [rootRect, setRootRect] = useState<TooltipRect | null>(null);

    const handleTooltipHoverStart = useCallback((id: string) => {
      hoveredTooltipIdRef.current = id;
    }, []);

    const handleShowTooltip = useCallback((payload: LekhaTooltipPayload) => {
      if (Platform.OS !== 'web') return;
      if (hoveredTooltipIdRef.current !== null && hoveredTooltipIdRef.current !== payload.id) {
        return;
      }
      hoveredTooltipIdRef.current = payload.id;
      measureElementRect(rootViewRef.current).then((measuredRoot) => {
        if (hoveredTooltipIdRef.current !== payload.id) return;
        if (measuredRoot) setRootRect(measuredRoot);
        setActiveTooltip(payload);
      });
    }, []);

    const handleHideTooltip = useCallback((id?: string) => {
      if (!id || hoveredTooltipIdRef.current === id) {
        hoveredTooltipIdRef.current = null;
      }
      setActiveTooltip((prev) => {
        if (!prev) return null;
        if (!id || prev.id === id) return null;
        return prev;
      });
    }, []);

    useEffect(() => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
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
    const theme = useMemo(() => {
      const base = isDark ? darkEditorTheme : defaultEditorTheme;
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
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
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
              flexDirection: 'row' as const,
              height: isMobile ? 44 : 40,
              backgroundColor: cardBg,
              borderTopWidth: 0,
              borderBottomWidth: 0,
              paddingHorizontal: 8,
              paddingVertical: 4,
              gap: 6,
              alignItems: 'center' as const,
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
              justifyContent: 'center' as const,
              alignItems: 'center' as const,
              height: 32,
              paddingHorizontal: 12,
              borderRadius: 6,
            },
            doneButtonText: {
              color: '#ffffff',
              fontSize: 12.5,
              fontWeight: '700' as const,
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
    const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });
    const statsRef = useRef<EditorStats>(stats);
    statsRef.current = stats;

    // CodeBlock active state (synced from EDITOR_STATS / bridge state)
    const [isCodeBlockActive, setIsCodeBlockActive] = useState(false);

    // Multi-tab collaborator presence state
    const [tabCollaborators, setTabCollaborators] = useState<Record<string, LekhaCollaborator>>({});
    const instanceSenderIdRef = useRef<string>(createLekhaSenderId());

    // Header action transient feedback states
    const [copySuccess, setCopySuccess] = useState(false);
    const [headerStatusMsg, setHeaderStatusMsg] = useState<string | null>(null);
    const headerStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const flashHeaderStatus = useCallback((msg: string) => {
      if (headerStatusTimerRef.current) clearTimeout(headerStatusTimerRef.current);
      setHeaderStatusMsg(msg);
      headerStatusTimerRef.current = setTimeout(() => {
        setHeaderStatusMsg(null);
      }, 2800);
    }, []);

    useEffect(() => {
      return () => {
        if (headerStatusTimerRef.current) clearTimeout(headerStatusTimerRef.current);
      };
    }, []);

    // Modals for YouTube Embed, Web Bookmark & Mobile Paste Import Fallback
    const videoUrlInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
    const bookmarkUrlInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
    const mobileImportInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

    const [videoModalVisible, setVideoModalVisible] = useState(false);
    const [videoUrl, setVideoUrl] = useState('');
    const [videoTitle, setVideoTitle] = useState('');
    const [videoError, setVideoError] = useState<string | null>(null);

    const [bookmarkModalVisible, setBookmarkModalVisible] = useState(false);
    const [bookmarkUrl, setBookmarkUrl] = useState('');
    const [bookmarkTitle, setBookmarkTitle] = useState('');
    const [bookmarkError, setBookmarkError] = useState<string | null>(null);

    const [mobileImportModalVisible, setMobileImportModalVisible] = useState(false);
    const [mobileImportInput, setMobileImportInput] = useState('');
    const [mobileImportError, setMobileImportError] = useState<string | null>(null);

    // Anchored Keyboard-Navigable Export Dropdown (No Auto-detect)
    const [exportDropdownVisible, setExportDropdownVisible] = useState(false);
    const [exportTriggerRect, setExportTriggerRect] = useState<TooltipRect | null>(null);
    const [highlightedExportIdx, setHighlightedExportIdx] = useState(0);
    const [exportBusyFormat, setExportBusyFormat] = useState<LekhaDocumentFormat | null>(null);
    const [exportErrorMsg, setExportErrorMsg] = useState<string | null>(null);

    const exportDropdownCardRef = useRef<any>(null);
    const exportScrollRef = useRef<any>(null);
    const exportRowRefs = useRef<Record<number, any>>({});
    const exportRowLayoutsRef = useRef<Record<number, { y: number; height: number }>>({});
    const exportScrollOffsetRef = useRef(0);
    const exportNavSourceRef = useRef<'keyboard' | 'pointer'>('keyboard');
    const exportLastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
    const highlightedExportIdxRef = useRef(highlightedExportIdx);
    highlightedExportIdxRef.current = highlightedExportIdx;

    // Refs to prevent stale closures (especially WebView onMessage on Web) & echo loops
    const hasUserEditedRef = useRef(false);
    const suppressedChangeCountRef = useRef(0);
    const suppressedChangeUntilRef = useRef(0);
    const lastHtmlRef = useRef(initialContent);
    const lastCanonicalContentRef = useRef<string>(
      typeof initialContent === 'string' ? initialContent : JSON.stringify(initialContent)
    );
    const lastJsonHashRef = useRef<string>('');
    const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const onChangeRef = useRef(onChange);
    const onHtmlChangeRef = useRef(onHtmlChange);
    const onJsonChangeRef = useRef(onJsonChange);
    const onStatsChangeRef = useRef(onStatsChange);
    const onExportRef = useRef(onExport);
    const onImportRef = useRef(onImport);
    const onImportRequestRef = useRef(onImportRequest);
    const documentTitleRef = useRef(documentTitle);
    const isDarkRef = useRef(isDark);
    const mentionsRef = useRef(mentions);
    const wikiLinksRef = useRef(wikiLinks);
    const onMentionPressRef = useRef(onMentionPress);
    const onWikiLinkPressRef = useRef(onWikiLinkPress);
    const onOpenUrlRef = useRef(onOpenUrl);
    const onPresenceChangeRef = useRef(onPresenceChange);
    const isEditableRef = useRef(isEditable);
    const persistKeyRef = useRef(persistKey);
    const storageAdapterRef = useRef(storageAdapter);
    const effectiveMultiTabSyncRef = useRef(effectiveMultiTabSync);
    const userRef = useRef(user);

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

    useEffect(() => {
      return () => {
        if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      };
    }, []);

    const emitLocalPresence = useCallback((isTyping: boolean, cursorOffset?: number) => {
      const key = persistKeyRef.current;
      const activeUser = userRef.current;
      if (!key || !activeUser || !effectiveMultiTabSyncRef.current) return;
      broadcastLekhaPresence(
        key,
        {
          user: activeUser,
          isTyping,
          cursorOffset,
          updatedAt: Date.now(),
        },
        { senderId: instanceSenderIdRef.current }
      );
    }, []);

    const handleBridgeChange = useCallback(() => {
      suppressedChangeCountRef.current = 0;
      suppressedChangeUntilRef.current = 0;
      hasUserEditedRef.current = true;
      onChangeRef.current?.();
      if (persistKeyRef.current && userRef.current && effectiveMultiTabSyncRef.current) {
        emitLocalPresence(true);
        if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = setTimeout(() => {
          emitLocalPresence(false);
        }, 1400);
      }
    }, [emitLocalPresence]);

    // Initialize editor bridge with custom bundled TipTap runtime, frame-0 CSS & boot config (memoized once!)
    const initialCustomSource = useMemo(() => {
      const initialThemeCss = getLekhaThemeCss(isDark, {
        isMobile,
        placeholder,
        backgroundColor: editorSurfaceBg,
        contentPadding,
        minHeight,
        dynamicHeight,
        customCss,
      });
      return injectLekhaBootIntoHtml(editorHtml, initialThemeCss, {
        mentions,
        wikiLinks,
        isMobile,
        useHostInlineMenu: true,
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const editor: EditorBridge = useEditorBridge({
      customSource: initialCustomSource,
      autofocus,
      dynamicHeight,
      editable: isEditable,
      rpcTimeoutMs: RPC_SAFETY_TIMEOUT_MS,
      mergeStyles: true,
      avoidIosKeyboard: true,
      scrollBottomOffset: dynamicHeight ? 0 : 24,
      theme: theme as any,
      initialContent,
      onChange: handleBridgeChange,
    } as any);

    const bridgeController = (editor as any)?.[TENTAP_CONTROLLER_SYMBOL] as
      | { editorId?: string }
      | undefined;
    const bridgeEditorIdRef = useRef<string | undefined>(bridgeController?.editorId);
    bridgeEditorIdRef.current = bridgeController?.editorId;

    const refreshStats = useCallback(() => {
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

    const html = useEditorContent(editor, {
      type: 'html',
      debounceInterval: 150,
    });

    const jsonDoc = useEditorContent(editor, {
      type: 'json',
      debounceInterval: 150,
    });

    useEffect(() => {
      if (html === undefined) return;
      const inSuppressionWindow =
        suppressedChangeCountRef.current > 0 || Date.now() < suppressedChangeUntilRef.current;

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
          saveLekhaDoc(persistKeyRef.current, html, {
            format: 'html',
            adapter: storageAdapterRef.current,
            senderId: instanceSenderIdRef.current,
            broadcast: effectiveMultiTabSyncRef.current,
          });
        }
      }
    }, [html]);

    useEffect(() => {
      if (!jsonDoc) return;
      let serialized = '';
      try {
        serialized = JSON.stringify(jsonDoc);
      } catch {
        return;
      }
      const inSuppressionWindow =
        suppressedChangeCountRef.current > 0 || Date.now() < suppressedChangeUntilRef.current;

      if (inSuppressionWindow) {
        lastJsonHashRef.current = serialized;
        return;
      }

      if (hasUserEditedRef.current && serialized !== lastJsonHashRef.current) {
        lastJsonHashRef.current = serialized;
        onJsonChangeRef.current?.(jsonDoc as Record<string, any>);
      }
    }, [jsonDoc]);

    // Safe document readers & exporters with RPC timeout guard
    const readCurrentHTML = useCallback(async (): Promise<string> => {
      try {
        const value = await withRpcTimeout(editor.getHTML(), RPC_SAFETY_TIMEOUT_MS);
        return typeof value === 'string' ? value : lastHtmlRef.current || '<p></p>';
      } catch (_) {
        return lastHtmlRef.current || '<p></p>';
      }
    }, [editor]);

    const readCurrentJSON = useCallback(async (): Promise<Record<string, any>> => {
      try {
        const value = await withRpcTimeout(editor.getJSON(), RPC_SAFETY_TIMEOUT_MS);
        return (value && typeof value === 'object' ? value : { type: 'doc', content: [] }) as Record<
          string,
          any
        >;
      } catch (_) {
        return { type: 'doc', content: [] };
      }
    }, [editor]);

    const readCurrentText = useCallback(async (): Promise<string> => {
      try {
        const value = await withRpcTimeout(editor.getText(), RPC_SAFETY_TIMEOUT_MS);
        if (typeof value === 'string') return value;
      } catch (_) {}
      const currentHtml = await readCurrentHTML();
      return htmlToPlainText(currentHtml);
    }, [editor, readCurrentHTML]);

    const performExportDocument = useCallback(
      async (
        format: LekhaDocumentFormat = 'markdown',
        options?: { title?: string; standaloneHtml?: boolean }
      ): Promise<LekhaExportPayload> => {
        const [htmlRes, jsonRes, textRes] = await Promise.allSettled([
          readCurrentHTML(),
          readCurrentJSON(),
          readCurrentText(),
        ]);
        const currentHtml =
          htmlRes.status === 'fulfilled' ? htmlRes.value : lastHtmlRef.current || '<p></p>';
        const tiptapJson = jsonRes.status === 'fulfilled' ? jsonRes.value : undefined;
        const plainText = textRes.status === 'fulfilled' ? textRes.value : undefined;

        return buildExportPayloadAsync({
          format,
          html: currentHtml,
          tiptapJson,
          text: plainText,
          stats: statsRef.current,
          title: options?.title ?? documentTitleRef.current,
          isDark: isDarkRef.current,
          standaloneHtml: options?.standaloneHtml,
        });
      },
      [readCurrentHTML, readCurrentJSON, readCurrentText]
    );

    const applySetContent = useCallback(
      (content: string | Record<string, any>, options?: { emitChange?: boolean }) => {
        const emitChange = options?.emitChange ?? true;
        if (emitChange) {
          suppressedChangeCountRef.current = 0;
          suppressedChangeUntilRef.current = 0;
          hasUserEditedRef.current = true;
        } else {
          suppressedChangeCountRef.current += 2;
          suppressedChangeUntilRef.current = Date.now() + 500;
          if (typeof content === 'string') {
            lastHtmlRef.current = content;
            lastCanonicalContentRef.current = content;
          } else if (content && typeof content === 'object') {
            try {
              const serialized = JSON.stringify(content);
              lastJsonHashRef.current = serialized;
              lastCanonicalContentRef.current = serialized;
            } catch (_) {}
          }
        }
        editor.setContent(content as any, { emitUpdate: emitChange });
        refreshStats();
      },
      [editor, refreshStats]
    );

    const applyRemoteContent = useCallback(
      (content: string | Record<string, any>) => {
        if (typeof content === 'string') {
          if (content === lastHtmlRef.current || content === lastCanonicalContentRef.current) {
            return;
          }
        } else if (content && typeof content === 'object') {
          try {
            const serialized = JSON.stringify(content);
            if (serialized === lastJsonHashRef.current || serialized === lastCanonicalContentRef.current) {
              return;
            }
          } catch (_) {}
        }

        suppressedChangeCountRef.current += 2;
        suppressedChangeUntilRef.current = Date.now() + 500;
        if (typeof content === 'string') {
          lastHtmlRef.current = content;
          lastCanonicalContentRef.current = content;
        } else if (content && typeof content === 'object') {
          try {
            const serialized = JSON.stringify(content);
            lastJsonHashRef.current = serialized;
            lastCanonicalContentRef.current = serialized;
          } catch (_) {}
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
      },
      [applySetContent, editor]
    );

    // Persistence hydration + Multi-tab / In-process sync subscription
    useEffect(() => {
      if (!persistKey) return;
      let cancelled = false;

      const syncLoaded = loadLekhaDoc(persistKey, storageAdapter);
      if (syncLoaded && syncLoaded.content !== undefined && !hasUserEditedRef.current) {
        applyRemoteContent(syncLoaded.content);
      } else {
        loadLekhaDocAsync(persistKey, storageAdapter).then((asyncLoaded) => {
          if (cancelled || !asyncLoaded || asyncLoaded.content === undefined) return;
          if (!hasUserEditedRef.current) {
            applyRemoteContent(asyncLoaded.content);
          }
        });
      }

      let unsubscribe = () => {};
      if (effectiveMultiTabSync) {
        unsubscribe = subscribeLekhaSync(
          persistKey,
          (event) => {
            if (event.type === 'doc') {
              applyRemoteContent(event.content);
            } else if (event.type === 'clear') {
              applyRemoteContent('<p></p>');
            } else if (event.type === 'presence') {
              const p = event.presence;
              if (!p?.user?.id) return;
              if (userRef.current && p.user.id === userRef.current.id) return;
              setTabCollaborators((prev) => ({
                ...prev,
                [p.user.id]: p,
              }));
              onPresenceChangeRef.current?.(p);
            }
          },
          { senderId: instanceSenderIdRef.current }
        );
      }

      return () => {
        cancelled = true;
        unsubscribe();
        flushLekhaDoc(persistKey);
      };
    }, [applyRemoteContent, effectiveMultiTabSync, persistKey, storageAdapter]);

    // Periodically prune stale tab collaborator presence badges
    useEffect(() => {
      if (Object.keys(tabCollaborators).length === 0) return;
      const interval = setInterval(() => {
        const now = Date.now();
        setTabCollaborators((prev) => {
          let changed = false;
          const next: Record<string, LekhaCollaborator> = {};
          for (const [uid, col] of Object.entries(prev)) {
            if (!col.updatedAt || now - col.updatedAt < PRESENCE_STALE_MS) {
              next[uid] = col;
            } else {
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }, 10000);
      return () => clearInterval(interval);
    }, [tabCollaborators]);

    const performImportDocument = useCallback(
      async (
        input: string | ArrayBuffer | Uint8Array | Record<string, any>,
        options?: LekhaImportOptions
      ): Promise<LekhaImportedResult> => {
        const format = options?.format ?? 'auto';
        const mode = options?.mode ?? 'replace';
        const emitChange = options?.emitChange ?? true;

        const parsed = await parseImportedDocumentAsync(input, format, {
          mentions: mentionsRef.current,
          wikiLinks: wikiLinksRef.current,
        });

        const payloadForEditor = parsed.tiptapJson ?? parsed.html;

        if (mode === 'insert') {
          if (emitChange) {
            hasUserEditedRef.current = true;
          }
          editor.insertContent(payloadForEditor as any);
          refreshStats();
        } else {
          applySetContent(payloadForEditor, { emitChange });
        }

        const result: LekhaImportedResult = {
          format: parsed.format,
          mode,
          html: parsed.html,
          tiptapJson: parsed.tiptapJson,
          title: parsed.title,
        };
        onImportRef.current?.(result);
        return result;
      },
      [applySetContent, editor, refreshStats]
    );

    const copyBtnRef = useRef<any>(null);
    const importBtnRef = useRef<any>(null);
    const exportBtnRef = useRef<any>(null);
    const showToolbarBtnRef = useRef<any>(null);
    const editorSurfaceRef = useRef<any>(null);
    const [toolbarHidden, setToolbarHidden] = useState<boolean>(Boolean(initialToolbarHidden));
    const toolbarHiddenRef = useRef<boolean>(toolbarHidden);
    toolbarHiddenRef.current = toolbarHidden;
    const onToolbarHiddenChangeRef = useRef(onToolbarHiddenChange);
    onToolbarHiddenChangeRef.current = onToolbarHiddenChange;
    const canShowToolbarToggle =
      showToolbarToggle && isEditable && effectiveToolbarPosition !== 'hidden';
    const isToolbarActuallyHidden = canShowToolbarToggle && toolbarHidden;
    const canShowToolbarToggleRef = useRef<boolean>(canShowToolbarToggle);
    canShowToolbarToggleRef.current = canShowToolbarToggle;
    const [inlineMenuState, setInlineMenuState] = useState<InlineMenuHostState | null>(null);
    const [editorSurfaceRect, setEditorSurfaceRect] = useState<TooltipRect | null>(null);
    const [inlineRootRect, setInlineRootRect] = useState<TooltipRect | null>(null);
    const webInlineMenuHostRef = useRef<WebInlineMenuHostHandle | null>(null);
    const editorBridgeRef = useRef<EditorBridge>(editor);
    editorBridgeRef.current = editor;
    const closeInlineMenuInWebView = useCallback(() => {
      setInlineMenuState(null);
      editor.injectJS?.(
        'if (window.tiptapCloseInlineMenu) { window.tiptapCloseInlineMenu(); } true;'
      );
    }, [editor]);
    const closeInlineMenuInWebViewRef = useRef(closeInlineMenuInWebView);
    closeInlineMenuInWebViewRef.current = closeInlineMenuInWebView;
    const setToolbarHiddenState = useCallback(
      (next: boolean) => {
        if (next) {
          handleHideTooltip();
          closeInlineMenuInWebViewRef.current();
        } else {
          handleHideTooltip('tb-show-toolbar');
        }
        toolbarHiddenRef.current = next;
        setToolbarHidden(next);
        onToolbarHiddenChangeRef.current?.(next);
      },
      [handleHideTooltip]
    );
    const handleToggleToolbarHidden = useCallback(() => {
      setToolbarHiddenState(!toolbarHiddenRef.current);
    }, [setToolbarHiddenState]);
    const handleToggleToolbarHiddenRef = useRef(handleToggleToolbarHidden);
    handleToggleToolbarHiddenRef.current = handleToggleToolbarHidden;
    const restoreEditorFocusAfterDialog = useCallback(() => {
      if (!isMobile || !isKeyboardUpRef.current) return;
      (editor as any).webviewRef?.current?.requestFocus?.();
      editor.focus?.(null);
    }, [editor, isMobile]);

    const openExportModal = useCallback(
      (defaultFormat?: LekhaDocumentFormat) => {
        closeInlineMenuInWebView();
        setActiveTooltip(null);
        if (isMobile) {
          Keyboard.dismiss();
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
        measureElementRect(exportBtnRef.current).then((rect) => {
          setExportTriggerRect(rect);
          setExportDropdownVisible(true);
        });
      },
      [availableExportFormats, closeInlineMenuInWebView, isMobile]
    );

    const toggleExportDropdown = useCallback(() => {
      if (exportDropdownVisible) {
        setExportDropdownVisible(false);
        return;
      }
      openExportModal();
    }, [exportDropdownVisible, openExportModal]);

    // Direct 1-click Import handler (Web native file input / Mobile custom picker or paste sheet)
    const handleDirectImportPress = useCallback(async () => {
      if (!isEditableRef.current) return;
      closeInlineMenuInWebView();
      setActiveTooltip(null);
      if (onImportRequestRef.current) {
        try {
          const picked = await onImportRequestRef.current();
          if (!picked) return;
          if (
            typeof picked === 'string' ||
            picked instanceof ArrayBuffer ||
            picked instanceof Uint8Array
          ) {
            const res = await performImportDocument(picked, { format: 'auto', mode: 'replace' });
            flashHeaderStatus(`✓ Imported ${res.format.toUpperCase()}`);
          } else {
            const pickedFormat =
              picked.format ?? inferFormatFromFilename(picked.filename) ?? 'auto';
            const res = await performImportDocument(picked.content, {
              format: pickedFormat,
              mode: picked.mode ?? 'replace',
            });
            flashHeaderStatus(
              `✓ Imported ${picked.filename || res.format.toUpperCase()}`
            );
          }
        } catch (err: any) {
          showLekhaAlert('Import Failed', err?.message || 'Unable to import selected file.');
        }
        return;
      }

      if (Platform.OS === 'web' && webImportInputRef.current) {
        try {
          webImportInputRef.current.click();
          return;
        } catch (_) {}
      }

      if (Platform.OS !== 'web') {
        Keyboard.dismiss();
        try {
          const picked = await pickMobileDocument();
          if (picked.status === 'canceled') return;
          if (picked.status === 'picked') {
            const inferred = inferFormatFromFilename(picked.file.name);
            const resolvedFormat = detectDocxBinary(picked.file.bytes) ? 'docx' : inferred;
            const res = await performImportDocument(picked.file.bytes, {
              format: resolvedFormat,
              mode: 'replace',
              emitChange: true,
            });
            flashHeaderStatus(`✓ Imported ${picked.file.name || res.format.toUpperCase()}`);
            return;
          }
        } catch (err: any) {
          showLekhaAlert('Import Failed', err?.message || 'Unable to import selected file.');
          return;
        }
      }

      // Fallback Quick Import sheet when no native file picker is available (e.g. bare RN without Expo)
      setMobileImportError(null);
      setMobileImportModalVisible(true);
    }, [closeInlineMenuInWebView, flashHeaderStatus, performImportDocument]);

    const handleCloseMobileImportModal = useCallback(() => {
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
      } catch (err: any) {
        setMobileImportError(err?.message || 'Unable to parse pasted document.');
      }
    };

    const openImportModal = useCallback(() => {
      handleDirectImportPress();
    }, [handleDirectImportPress]);

    useImperativeHandle(
      ref,
      () => ({
        getHTML: readCurrentHTML,
        getJSON: readCurrentJSON,
        getText: readCurrentText,
        getMarkdown: async () => htmlToMarkdown(await readCurrentHTML()),
        exportDocument: performExportDocument,
        setContent: applySetContent,
        applyRemoteContent,
        setEditable: (nextEditable: boolean) => {
          setImperativeEditable(nextEditable);
          editor.setEditable?.(nextEditable);
        },
        setToolbarHidden: (nextHidden: boolean) => {
          setToolbarHiddenState(Boolean(nextHidden));
        },
        importDocument: performImportDocument,
        insertContent: (content) => {
          hasUserEditedRef.current = true;
          editor.insertContent(content as any);
          refreshStats();
        },
        clear: (options) => applySetContent('<p></p>', options),
        focus: (pos) => editor.focus(pos ?? null),
        blur: () => editor.blur(),
        openExportModal,
        openImportModal,
      }),
      [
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
      ]
    );

    // Inject dynamic theme styling immediately whenever dark mode, surface styling, padding, or placeholder changes
    const applyTheme = useCallback(() => {
      const css = getLekhaThemeCss(isDark, {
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
    const applySuggestions = useCallback(() => {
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

    const applyThemeRef = useRef(applyTheme);
    const applySuggestionsRef = useRef(applySuggestions);
    applyThemeRef.current = applyTheme;
    applySuggestionsRef.current = applySuggestions;

    // Apply theme & suggestions immediately (no 150ms flash)
    useEffect(() => {
      applyTheme();
      applySuggestions();
    }, [applyTheme, applySuggestions]);

    // Central processor for messages from TipTap web runtime (always reads fresh refs)
    const processEditorData = useCallback((data: any) => {
      if (!data || !data.type) return;
      const payload =
        data.payload && typeof data.payload === 'object' && !Array.isArray(data.payload)
          ? data.payload
          : data;

      if (data.type === 'EDITOR_READY') {
        applyThemeRef.current();
        applySuggestionsRef.current();
      } else if (data.type === 'EDITOR_STATS') {
        const nextStats: EditorStats = {
          words: payload.words || 0,
          chars: payload.chars || 0,
        };
        setStats(nextStats);
        if (typeof payload.isCodeBlockActive === 'boolean') {
          setIsCodeBlockActive(payload.isCodeBlockActive);
        }
        onStatsChangeRef.current?.(nextStats);
      } else if (data.type === 'OPEN_BOOKMARK_MODAL') {
        if (!isEditableRef.current) return;
        closeInlineMenuInWebViewRef.current();
        setBookmarkError(null);
        setBookmarkModalVisible(true);
      } else if (data.type === 'OPEN_YOUTUBE_MODAL') {
        if (!isEditableRef.current) return;
        closeInlineMenuInWebViewRef.current();
        setVideoError(null);
        setVideoModalVisible(true);
      } else if (data.type === 'WIKILINK_CLICK') {
        const title = payload.title ?? data.title;
        const pageId = payload.pageId ?? data.pageId;
        if (onWikiLinkPressRef.current) {
          onWikiLinkPressRef.current({ title, pageId });
        } else {
          showLekhaAlert('Internal Note', `Linked page: ${title}`);
        }
      } else if (data.type === 'MENTION_CLICK') {
        const id = payload.id ?? data.id;
        const label = payload.label ?? data.label;
        if (onMentionPressRef.current) {
          onMentionPressRef.current({ id, label });
        } else {
          showLekhaAlert('Member Mention', `@${label || id}`);
        }
      } else if (data.type === 'OPEN_URL') {
        const rawUrl = payload.url ?? data.url;
        if (!rawUrl) return;
        const safeUrl = sanitizeExternalUrl(rawUrl, { allowMailtoTel: true });
        if (!safeUrl) return;
        if (onOpenUrlRef.current) {
          onOpenUrlRef.current(safeUrl);
        } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(safeUrl, '_blank', 'noopener,noreferrer');
        } else {
          Linking.openURL(safeUrl).catch(() => {});
        }
      } else if (data.type === 'TOGGLE_TOOLBAR') {
        if (canShowToolbarToggleRef.current) {
          handleToggleToolbarHiddenRef.current();
        }
      } else if (data.type === 'COPY_TEXT') {
        const textToCopy = typeof payload.text === 'string' ? payload.text : '';
        if (textToCopy) {
          void copyStringToClipboard(textToCopy);
        }
      } else if (data.type === 'INLINE_MENU_STATE') {
        if (!payload.open) {
          setInlineMenuState(null);
          return;
        }
        const rawRect = payload.caretRect || {};
        const nextState: InlineMenuHostState = {
          open: true,
          mode:
            payload.mode === 'mention' || payload.mode === 'wikilink'
              ? payload.mode
              : 'slash',
          triggerChar:
            payload.triggerChar === '/' ||
            payload.triggerChar === '@' ||
            payload.triggerChar === '[[' ||
            payload.triggerChar === '#'
              ? payload.triggerChar
              : null,
          query: typeof payload.query === 'string' ? payload.query : '',
          selectedIndex:
            typeof payload.selectedIndex === 'number' ? payload.selectedIndex : 0,
          caretRect: {
            left: typeof rawRect.left === 'number' ? rawRect.left : 24,
            caretLeft:
              typeof rawRect.caretLeft === 'number'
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
        measureElementRect(editorSurfaceRef.current).then((rect) => {
          if (rect) setEditorSurfaceRect(rect);
        });
        if (Platform.OS !== 'web') {
          measureElementRect(rootViewRef.current).then((rect) => {
            if (rect) setInlineRootRect(rect);
          });
        }
      }
    }, []);

    const processEditorDataRef = useRef(processEditorData);
    processEditorDataRef.current = processEditorData;

    // Stable callback so @10play/react-native-web-webview's [] useEffect never holds a stale closure,
    // plus strict JSON envelope & editorId isolation for multi-instance safety.
    const handleWebViewMessage = useCallback((event: any) => {
      try {
        const raw = event?.nativeEvent?.data;
        if (typeof raw !== 'string') return;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.type !== 'string') {
          return;
        }
        const expectedEditorId = bridgeEditorIdRef.current;
        if (expectedEditorId) {
          const matchesEditorId = data.editorId === expectedEditorId;
          const matchesBridgeId =
            data.editorId === undefined && data.bridgeId === expectedEditorId;
          if (!matchesEditorId && !matchesBridgeId) return;
        }
        processEditorDataRef.current(data);
      } catch (_) {}
    }, []);

    const handleCloseYoutubeModal = useCallback(() => {
      setVideoUrl('');
      setVideoTitle('');
      setVideoError(null);
      setVideoModalVisible(false);
      restoreEditorFocusAfterDialog();
    }, [restoreEditorFocusAfterDialog]);

    const handleInsertYoutube = useCallback(() => {
      const cleanUrl = sanitizeExternalUrl(videoUrl.trim(), { allowMailtoTel: false });
      if (!cleanUrl || !extractYoutubeVideoId(cleanUrl)) {
        setVideoError(
          'Enter a valid YouTube video URL (e.g. youtube.com/watch?v=... or youtu.be/...).'
        );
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

    const handleInsertCodeBlock = useCallback(
      (lang: string = 'typescript') => {
        editor.injectJS?.(`
          if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
          if (window.tiptapInsertCodeBlock) {
            window.tiptapInsertCodeBlock(${JSON.stringify(lang)});
          }
          true;
        `);
      },
      [editor]
    );

    const handleInsertCallout = useCallback(
      (type: string = 'info') => {
        editor.injectJS?.(`
          if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
          if (window.tiptapInsertCallout) {
            window.tiptapInsertCallout(${JSON.stringify(type)});
          }
          true;
        `);
      },
      [editor]
    );

    const handleInsertToggle = useCallback(() => {
      editor.injectJS?.(`
        if (window.tiptapCloseInlineMenu) window.tiptapCloseInlineMenu();
        if (window.tiptapInsertToggle) {
          window.tiptapInsertToggle();
        }
        true;
      `);
    }, [editor]);

    const handleCloseBookmarkModal = useCallback(() => {
      setBookmarkUrl('');
      setBookmarkTitle('');
      setBookmarkError(null);
      setBookmarkModalVisible(false);
      restoreEditorFocusAfterDialog();
    }, [restoreEditorFocusAfterDialog]);

    const handleInsertBookmark = useCallback(() => {
      const raw = bookmarkUrl.trim();
      const safeUrl = raw
        ? sanitizeExternalUrl(raw, { allowMailtoTel: false })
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

    const handleOpenMentionMenu = useCallback(() => {
      editor.focus?.(null);
      editor.injectJS?.(`
        if (window.tiptapOpenMentionMenu) {
          window.tiptapOpenMentionMenu();
        }
        true;
      `);
    }, [editor]);

    const handleOpenWikiLinkMenu = useCallback(() => {
      editor.focus?.(null);
      editor.injectJS?.(`
        if (window.tiptapOpenWikiLinkMenu) {
          window.tiptapOpenWikiLinkMenu();
        }
        true;
      `);
    }, [editor]);

    // Ensure modal URL/import TextInput immediately holds native focus without dropping the active keyboard
    useEffect(() => {
      const targetRef = videoModalVisible
        ? videoUrlInputRef
        : bookmarkModalVisible
        ? bookmarkUrlInputRef
        : mobileImportModalVisible
        ? mobileImportInputRef
        : null;
      if (!targetRef) return;

      let cancelled = false;
      const ensureFocus = () => {
        if (cancelled) return;
        const input = targetRef.current;
        if (input && typeof input.focus === 'function' && !input.isFocused?.()) {
          input.focus();
        }
      };

      const rafId =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(ensureFocus)
          : setTimeout(ensureFocus, 0);
      const fallbackTimer = setTimeout(ensureFocus, 60);

      return () => {
        cancelled = true;
        if (typeof cancelAnimationFrame === 'function' && typeof rafId === 'number') {
          cancelAnimationFrame(rafId);
        } else {
          clearTimeout(rafId as any);
        }
        clearTimeout(fallbackTimer);
      };
    }, [bookmarkModalVisible, mobileImportModalVisible, videoModalVisible]);

    // Hardware Back dismissal for in-tree mobile overlays on Android
    const useInTreeInputOverlay = isMobile && !dynamicHeight;
    useEffect(() => {
      if (Platform.OS !== 'android' || !useInTreeInputOverlay) return;
      if (!videoModalVisible && !bookmarkModalVisible && !mobileImportModalVisible) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (videoModalVisible) handleCloseYoutubeModal();
        else if (bookmarkModalVisible) handleCloseBookmarkModal();
        else if (mobileImportModalVisible) handleCloseMobileImportModal();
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
    useEffect(() => {
      if (Platform.OS !== 'web') return;
      if (!webInlineMenuHostRef.current) {
        webInlineMenuHostRef.current = createWebInlineMenuHost({
          onSelect: (itemId) => {
            editorBridgeRef.current.injectJS?.(
              `if (window.tiptapSelectInlineMenuItem) { window.tiptapSelectInlineMenuItem(${JSON.stringify(itemId)}); } true;`
            );
          },
          onHover: (idx) => {
            editorBridgeRef.current.injectJS?.(
              `if (window.tiptapHoverInlineMenuItem) { window.tiptapHoverInlineMenuItem(${Number(idx)}); } true;`
            );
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

    useEffect(() => {
      if (Platform.OS !== 'web' || !webInlineMenuHostRef.current) return;
      webInlineMenuHostRef.current.update({
        state: inlineMenuState,
        anchorEl: editorSurfaceRef.current,
        isDark,
      });
    }, [inlineMenuState, isDark, editorSurfaceRect]);

    // Host Web keyboard shortcut (Ctrl+Shift+H / Cmd+Shift+H) to hide/show the formatting toolbar
    useEffect(() => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (
          !canShowToolbarToggleRef.current ||
          videoModalVisible ||
          bookmarkModalVisible ||
          mobileImportModalVisible ||
          exportDropdownVisible
        ) {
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
    useEffect(() => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
      if (!videoModalVisible && !bookmarkModalVisible && !mobileImportModalVisible) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (videoModalVisible) handleCloseYoutubeModal();
          else if (bookmarkModalVisible) handleCloseBookmarkModal();
          else if (mobileImportModalVisible) handleCloseMobileImportModal();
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
    const handleHeaderCopy = useCallback(async () => {
      setActiveTooltip(null);
      try {
        const currentHtml = await readCurrentHTML();
        const markdown = htmlToMarkdown(currentHtml);
        if (Platform.OS === 'web') {
          const ok = await copyRichAndMarkdownToClipboard(currentHtml, markdown);
          if (ok) {
            setCopySuccess(true);
            flashHeaderStatus('✓ Copied');
            setTimeout(() => setCopySuccess(false), 1800);
          } else {
            flashHeaderStatus('Copy unavailable');
          }
        } else {
          const ok = await copyTextToNativeClipboard(markdown);
          if (ok) {
            setCopySuccess(true);
            setTimeout(() => setCopySuccess(false), 1800);
          } else {
            flashHeaderStatus('Copy unavailable');
          }
        }
      } catch (_) {
        flashHeaderStatus('Copy unavailable');
      }
    }, [flashHeaderStatus, readCurrentHTML]);

    // Direct Web file input handler (runs immediately on choosing file from computer)
    const handleWebFileInputChange = async (event: any) => {
      const target = event?.target;
      const file = target?.files?.[0];
      if (!file) return;
      try {
        const inferred = inferFormatFromFilename(file.name);
        if (inferred === 'docx') {
          const buf = await readWebFileArrayBuffer(file);
          await performImportDocument(buf, { format: 'docx', mode: 'replace', emitChange: true });
        } else {
          const buf = await readWebFileArrayBuffer(file);
          if (detectDocxBinary(buf)) {
            await performImportDocument(buf, { format: 'docx', mode: 'replace', emitChange: true });
          } else {
            const text = await readWebFileText(file);
            await performImportDocument(text, {
              format: inferred,
              mode: 'replace',
              emitChange: true,
            });
          }
        }
        flashHeaderStatus(`✓ Imported ${file.name}`);
      } catch (err: any) {
        showLekhaAlert('Import Error', err?.message || 'Could not import selected file.');
      } finally {
        try {
          if (target) target.value = '';
        } catch (_) {}
      }
    };

    // Direct Export handler when any dropdown option is clicked or activated via Enter
    const handleSelectDirectExport = useCallback(
      async (targetFormat: LekhaDocumentFormat) => {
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

          if (Platform.OS === 'web') {
            triggerWebDownload(
              payload.filename,
              payload.binaryContent ?? payload.content,
              payload.mimeType
            );
            setExportDropdownVisible(false);
            flashHeaderStatus(`✓ Downloaded ${payload.filename}`);
          } else {
            await shareExportedDocumentOnMobile(payload);
            setExportDropdownVisible(false);
            flashHeaderStatus(`✓ Exported ${payload.filename}`);
          }
        } catch (err: any) {
          setExportErrorMsg(err?.message || 'Failed to export document.');
        } finally {
          setExportBusyFormat(null);
        }
      },
      [flashHeaderStatus, performExportDocument]
    );

    // Move focus to the dropdown card on Web open so editor iframe/trigger button never hijacks keys
    useEffect(() => {
      if (!exportDropdownVisible || Platform.OS !== 'web') return;
      const raf = requestAnimationFrame(() => {
        const cardNode = exportDropdownCardRef.current;
        if (cardNode && typeof cardNode.focus === 'function') {
          try {
            cardNode.focus({ preventScroll: true });
          } catch (_) {
            try {
              cardNode.focus();
            } catch (_) {}
          }
        }
      });
      return () => cancelAnimationFrame(raf);
    }, [exportDropdownVisible]);

    // Close Export dropdown on window blur, resize, or outside scroll on Web
    useEffect(() => {
      if (!exportDropdownVisible || Platform.OS !== 'web' || typeof window === 'undefined') {
        return;
      }
      const closeDropdown = () => setExportDropdownVisible(false);
      const handleScroll = (e: Event) => {
        const cardNode = exportDropdownCardRef.current;
        const target = e?.target;
        if (
          cardNode &&
          typeof cardNode.contains === 'function' &&
          target &&
          typeof Node !== 'undefined' &&
          target instanceof Node &&
          cardNode.contains(target)
        ) {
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
    useEffect(() => {
      if (!exportDropdownVisible || exportNavSourceRef.current !== 'keyboard') return;

      if (Platform.OS === 'web') {
        const scrollNode =
          exportScrollRef.current?.getScrollableNode?.() ?? exportScrollRef.current;
        const rowNode = exportRowRefs.current[highlightedExportIdx];
        if (
          scrollNode &&
          rowNode &&
          typeof scrollNode.getBoundingClientRect === 'function' &&
          typeof rowNode.getBoundingClientRect === 'function'
        ) {
          const containerRect = scrollNode.getBoundingClientRect();
          const rowRect = rowNode.getBoundingClientRect();
          const pad = 6;
          if (rowRect.top < containerRect.top + pad) {
            scrollNode.scrollTop = Math.max(
              0,
              scrollNode.scrollTop - (containerRect.top + pad - rowRect.top)
            );
          } else if (rowRect.bottom > containerRect.bottom - pad) {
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
        } else if (layout.y + layout.height > curY + listVisibleH - pad) {
          const nextY = Math.max(0, layout.y + layout.height - listVisibleH + pad);
          exportScrollOffsetRef.current = nextY;
          exportScrollRef.current.scrollTo({ y: nextY, animated: false });
        }
      }
    }, [exportDropdownVisible, highlightedExportIdx]);

    // Full keyboard navigation (ArrowUp / ArrowDown / Home / End / PageUp / PageDown / Enter / Escape)
    useEffect(() => {
      if (!exportDropdownVisible || Platform.OS !== 'web' || typeof window === 'undefined') {
        return;
      }
      const handleKeyDown = (e: KeyboardEvent) => {
        const count = availableExportFormats.length;
        if (count === 0) return;

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx((prev) => Math.min(count - 1, prev + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx((prev) => Math.max(0, prev - 1));
        } else if (e.key === 'Home') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx(count - 1);
        } else if (e.key === 'PageDown') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx((prev) => Math.min(count - 1, prev + 3));
        } else if (e.key === 'PageUp') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          exportNavSourceRef.current = 'keyboard';
          setHighlightedExportIdx((prev) => Math.max(0, prev - 3));
        } else if (e.key === 'Enter' || e.key === ' ') {
          if (exportBusyFormat !== null) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          const selectedFormat = availableExportFormats[highlightedExportIdxRef.current];
          if (selectedFormat) {
            handleSelectDirectExport(selectedFormat);
          }
        } else if (e.key === 'Escape' || e.key === 'Tab') {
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
    const lekhaHeadingItems: LekhaToolbarItem[] = useMemo(
      () => [
        {
          id: 'close-headings',
          label: 'Back to Toolbar',
          description: 'Return to the main formatting toolbar',
          onPress: ({ setToolbarContext }) => () => setToolbarContext(ToolbarContext.Main),
          active: () => false,
          disabled: () => false,
          image: () => Images.close,
        },
        ...([1, 2, 3] as const).map(
          (level): LekhaToolbarItem => ({
            id: `h${level}`,
            label: `Heading ${level}`,
            description:
              level === 1
                ? 'Large section title'
                : level === 2
                ? 'Medium section heading'
                : 'Small subsection heading',
            shortcut: '#'.repeat(level),
            onPress: ({ editor: ed }) => () => ed.toggleHeading(level),
            active: ({ editorState }) => editorState.headingLevel === level,
            disabled: ({ editorState }) => !editorState.canToggleHeading,
            image: () => Images[`h${level}`],
          })
        ),
      ],
      []
    );

    // Unified Single-Row Toolbar Items with Web hover tooltips
    const lekhaToolbarItems: LekhaToolbarItem[] = useMemo(
      () => [
        {
          id: 'undo',
          label: 'Undo',
          description: 'Revert the last edit',
          shortcut: 'Ctrl+Z',
          onPress: ({ editor: ed }) => () => ed.undo(),
          active: () => false,
          disabled: ({ editorState }) => !editorState.canUndo,
          image: () => Images.undo,
        },
        {
          id: 'redo',
          label: 'Redo',
          description: 'Re-apply undone change',
          shortcut: 'Ctrl+Y',
          onPress: ({ editor: ed }) => () => ed.redo(),
          active: () => false,
          disabled: ({ editorState }) => !editorState.canRedo,
          image: () => Images.redo,
        },
        {
          id: 'bold',
          label: 'Bold',
          description: 'Make selected text bold',
          shortcut: 'Ctrl+B',
          onPress: ({ editor: ed }) => () => ed.toggleBold(),
          active: ({ editorState }) => editorState.isBoldActive,
          disabled: ({ editorState }) => !editorState.canToggleBold,
          image: () => Images.bold,
        },
        {
          id: 'italic',
          label: 'Italic',
          description: 'Italicize selected text',
          shortcut: 'Ctrl+I',
          onPress: ({ editor: ed }) => () => ed.toggleItalic(),
          active: ({ editorState }) => editorState.isItalicActive,
          disabled: ({ editorState }) => !editorState.canToggleItalic,
          image: () => Images.italic,
        },
        {
          id: 'underline',
          label: 'Underline',
          description: 'Underline selected text',
          shortcut: 'Ctrl+U',
          onPress: ({ editor: ed }) => () => ed.toggleUnderline(),
          active: ({ editorState }) => editorState.isUnderlineActive,
          disabled: ({ editorState }) => !editorState.canToggleUnderline,
          image: () => Images.underline,
        },
        {
          id: 'code',
          label: 'Inline Code',
          description: 'Format selection as inline code',
          shortcut: '`code`',
          onPress: ({ editor: ed }) => () => ed.toggleCode(),
          active: ({ editorState }) => editorState.isCodeActive,
          disabled: ({ editorState }) => !editorState.canToggleCode,
          image: () => Images.code,
        },
        {
          id: 'checklist',
          label: 'Checklist',
          description: 'Insert interactive to-do checkboxes',
          shortcut: '[]',
          onPress: ({ editor: ed }) => () => ed.toggleTaskList(),
          active: ({ editorState }) => editorState.isTaskListActive,
          disabled: ({ editorState }) => !editorState.canToggleTaskList,
          image: () => Images.checkList,
        },
        {
          id: 'link',
          label: 'Insert Link',
          description: 'Add or edit a hyperlink URL',
          shortcut: 'Ctrl+K',
          onPress: ({ setToolbarContext, editorState, editor: ed }) => () => {
            if (Platform.OS === 'android') {
              setTimeout(() => {
                ed.setSelection(editorState.selection.from, editorState.selection.to);
              });
            }
            setToolbarContext(ToolbarContext.Link);
          },
          active: ({ editorState }) => editorState.isLinkActive,
          disabled: ({ editorState }) => !editorState.isLinkActive && !editorState.canSetLink,
          image: () => Images.link,
        },
        {
          id: 'heading',
          label: 'Headings',
          description: 'Switch between H1, H2, and H3 headings',
          shortcut: 'Aa',
          onPress: ({ setToolbarContext }) => () => setToolbarContext(ToolbarContext.Heading),
          active: ({ editorState }) => Boolean(editorState.headingLevel),
          disabled: ({ editorState }) => !editorState.canToggleHeading,
          image: () => Images.Aa,
        },
        {
          id: 'strike',
          label: 'Strikethrough',
          description: 'Cross out selected text',
          shortcut: '~~text~~',
          onPress: ({ editor: ed }) => () => ed.toggleStrike(),
          active: ({ editorState }) => editorState.isStrikeActive,
          disabled: ({ editorState }) => !editorState.canToggleStrike,
          image: () => Images.strikethrough,
        },
        {
          id: 'bullet-list',
          label: 'Bullet List',
          description: 'Create an unordered bulleted list',
          shortcut: '-',
          onPress: ({ editor: ed }) => () => ed.toggleBulletList(),
          active: ({ editorState }) => editorState.isBulletListActive,
          disabled: ({ editorState }) => !editorState.canToggleBulletList,
          image: () => Images.bulletList,
        },
        {
          id: 'ordered-list',
          label: 'Numbered List',
          description: 'Create a numbered list',
          shortcut: '1.',
          onPress: ({ editor: ed }) => () => ed.toggleOrderedList(),
          active: ({ editorState }) => editorState.isOrderedListActive,
          disabled: ({ editorState }) => !editorState.canToggleOrderedList,
          image: () => Images.orderedList,
        },
        {
          id: 'quote',
          label: 'Quote',
          description: 'Capture a styled blockquote',
          shortcut: '>',
          onPress: ({ editor: ed }) => () => ed.toggleBlockquote(),
          active: ({ editorState }) => editorState.isBlockquoteActive,
          disabled: ({ editorState }) => !editorState.canToggleBlockquote,
          image: () => Images.quote,
        },
        {
          id: 'indent',
          label: 'Indent',
          description: 'Nest list item deeper',
          shortcut: 'Tab',
          onPress: ({ editor: ed, editorState }) => () =>
            editorState.canSink ? ed.sink() : ed.sinkTaskListItem(),
          active: () => false,
          disabled: ({ editorState }) => !editorState.canSink && !editorState.canSinkTaskListItem,
          image: () => Images.indent,
        },
        {
          id: 'outdent',
          label: 'Outdent',
          description: 'Move nested list item back',
          shortcut: 'Shift+Tab',
          onPress: ({ editor: ed, editorState }) => () =>
            editorState.canLift ? ed.lift() : ed.liftTaskListItem(),
          active: () => false,
          disabled: ({ editorState }) => !editorState.canLift && !editorState.canLiftTaskListItem,
          image: () => Images.outdent,
        },
        {
          id: 'code-block',
          label: 'Code Block',
          description: 'Insert syntax-highlighted code snippet',
          shortcut: '```',
          onPress: () => () => handleInsertCodeBlock('typescript'),
          active: ({ editorState }) =>
            Boolean((editorState as any).isCodeBlockActive) || isCodeBlockActive,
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
      ],
      [
        closeInlineMenuInWebView,
        handleInsertCallout,
        handleInsertCodeBlock,
        handleInsertToggle,
        handleOpenMentionMenu,
        handleOpenWikiLinkMenu,
        isCodeBlockActive,
      ]
    );

    const toolbarPreferredPlacement: 'above' | 'below' =
      effectiveToolbarPosition === 'bottom' ? 'above' : 'below';

    const showHeaderTooltip = (
      id: string,
      refNode: any,
      title: string,
      description: string
    ) => {
      if (Platform.OS !== 'web') return;
      hoveredTooltipIdRef.current = id;
      measureElementRect(refNode).then((rect) => {
        if (!rect || hoveredTooltipIdRef.current !== id) return;
        handleShowTooltip({
          id,
          title,
          description,
          preferredPlacement: 'below',
          rect,
        });
      });
    };

    const activeBottomSafeInset =
      isMobile && !isKeyboardUp && !dynamicHeight ? unpaddedBottomInset : 0;

    const renderToolbar = (placement: 'top' | 'bottom') => {
      if (!isEditable) return null;
      return (
        <View
          testID={`${testIDPrefix}-toolbar`}
          style={[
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
          ]}
        >
          <LekhaToolbar
            editor={editor}
            items={lekhaToolbarItems}
            headingItems={lekhaHeadingItems}
            preferredTooltipPlacement={toolbarPreferredPlacement}
            onShowTooltip={handleShowTooltip}
            onHideTooltip={handleHideTooltip}
            onTooltipHoverStart={handleTooltipHoverStart}
            toolbarPosition={placement}
            isDark={isDark}
            testIDPrefix={testIDPrefix}
            hidden={false}
            showToolbarToggle={canShowToolbarToggle}
            onHideToolbar={handleToggleToolbarHidden}
          />
        </View>
      );
    };

    // Merge external collaborators prop with multi-tab presence peers
    const mergedCollaborators = useMemo<LekhaCollaborator[]>(() => {
      const byId = new Map<string, LekhaCollaborator>();
      for (const peer of Object.values(tabCollaborators)) {
        if (peer?.user?.id) byId.set(peer.user.id, peer);
      }
      if (Array.isArray(collaborators)) {
        for (const col of collaborators) {
          if (col?.user?.id) byId.set(col.user.id, col);
        }
      }
      return Array.from(byId.values());
    }, [collaborators, tabCollaborators]);

    const showTopHeaderRow = Boolean(headerLeft) || showExportImport || Boolean(headerStatusMsg);
    const showPresenceBar = mergedCollaborators.length > 0;

    // Compute anchored dropdown coordinates inside window bounds
    const winW =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerWidth
        : windowDims.width;
    const winH =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.innerHeight
        : windowDims.height;

    const usableWinH = Math.max(240, winH - activeBottomSafeInset);
    const screenH =
      Platform.OS === 'web' ? winH : Math.max(winH, Dimensions.get('screen').height);
    const sameOrientationAsInitial =
      !initialSafeMetrics ||
      (initialSafeMetrics.frame.height >= initialSafeMetrics.frame.width) ===
        (winH >= winW);
    const navBarBottomInset =
      Platform.OS === 'android' && sameOrientationAsInitial
        ? initialSafeMetrics?.insets.bottom ?? 0
        : 0;
    const modalTopPad =
      Platform.OS === 'android'
        ? Math.max(20, (sameOrientationAsInitial ? initialSafeMetrics?.insets.top ?? 24 : 16) + 12)
        : 20;
    const modalKeyboardHeightFromBottom = isKeyboardUp
      ? Platform.OS === 'android'
        ? Math.max(
            keyboardHeight + navBarBottomInset,
            keyboardTop !== null && keyboardTop > 0 && screenH > keyboardTop
              ? screenH - keyboardTop
              : 0
          )
        : keyboardHeight
      : 0;
    const modalEffectiveViewportH = modalViewportH > 0 ? modalViewportH : screenH;
    const modalUncoveredByOS = Math.max(0, screenH - modalEffectiveViewportH);
    const modalBottomPad =
      Platform.OS === 'android'
        ? isKeyboardUp
          ? Math.max(16, modalKeyboardHeightFromBottom - modalUncoveredByOS + 16)
          : Math.max(20, activeBottomSafeInset + 16)
        : 20;
    const inTreeCoveredBottom = isKeyboardUp
      ? keyboardTop !== null
        ? Math.max(
            0,
            Math.round(Math.min(rootBottomInWindow ?? winH, screenH) - keyboardTop)
          )
        : keyboardCoverHeight > 0
        ? keyboardCoverHeight
        : keyboardHeight + navBarBottomInset
      : 0;
    const inTreeModalBottomPad = isKeyboardUp
      ? inTreeCoveredBottom + 16
      : Math.max(20, activeBottomSafeInset + 16);

    const dropdownWidth = Math.min(isMobile ? 312 : 300, winW - 16);
    const dropdownMaxHeight = Math.min(430, Math.max(200, usableWinH - 72));
    const exportListMaxHeight = Math.max(150, dropdownMaxHeight - (Platform.OS === 'web' ? 68 : 44));
    const anchorTop = exportTriggerRect
      ? exportTriggerRect.y + exportTriggerRect.height + 6
      : 48;
    const dropdownTop =
      anchorTop + dropdownMaxHeight > usableWinH - 12 &&
      exportTriggerRect &&
      exportTriggerRect.y > dropdownMaxHeight + 12
        ? Math.max(8, exportTriggerRect.y - dropdownMaxHeight - 6)
        : Math.max(8, Math.min(anchorTop, usableWinH - dropdownMaxHeight - 12));
    const dropdownRight = exportTriggerRect
      ? Math.max(
          8,
          Math.min(winW - (exportTriggerRect.x + exportTriggerRect.width), winW - dropdownWidth - 8)
        )
      : 10;

    const visibleCollaborators = mergedCollaborators.slice(0, 5);
    const overflowCollaborators = Math.max(0, mergedCollaborators.length - visibleCollaborators.length);

    return (
      <View
        ref={rootViewRef}
        testID={testIDPrefix}
        onLayout={measureRootBottomInset}
        style={[
          dynamicHeight ? styles.containerDynamic : styles.container,
          { backgroundColor: bgColor },
          containerStyle,
        ]}
      >
        {showTopHeaderRow && (
          <View
            testID={`${testIDPrefix}-header-bar`}
            style={[styles.headerBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}
          >
            <View style={styles.headerLeftSlot}>
              {headerLeft}
              {!isEditable ? (
                <View
                  testID={`${testIDPrefix}-readonly-badge`}
                  style={[
                    styles.readOnlyBadge,
                    {
                      borderColor,
                      backgroundColor: surfaceBg,
                    },
                  ]}
                >
                  <Text style={[styles.readOnlyBadgeText, { color: subtextColor }]}>Read only</Text>
                </View>
              ) : null}
              {headerStatusMsg ? (
                <Text
                  testID={`${testIDPrefix}-header-status`}
                  style={[styles.headerStatusChip, { color: isDark ? '#34d399' : '#059669' }]}
                  numberOfLines={1}
                >
                  {headerStatusMsg}
                </Text>
              ) : null}
            </View>

            {showExportImport && (
              <View style={styles.statsActions}>
                {/* Copy Document Button */}
                <TouchableOpacity
                  ref={copyBtnRef}
                  testID={`${testIDPrefix}-copy-btn`}
                  style={[
                    styles.headerActionBtn,
                    {
                      borderColor: copySuccess ? '#10b981' : borderColor,
                      backgroundColor: copySuccess
                        ? isDark
                          ? 'rgba(16, 185, 129, 0.2)'
                          : 'rgba(16, 185, 129, 0.12)'
                        : surfaceBg,
                    },
                  ]}
                  onPress={handleHeaderCopy}
                  activeOpacity={0.7}
                  accessibilityLabel="Copy document"
                  {...(Platform.OS === 'web'
                    ? {
                        onMouseEnter: () =>
                          showHeaderTooltip(
                            'hdr-copy',
                            copyBtnRef.current,
                            'Copy Document',
                            'Copies the full formatted document & Markdown to your clipboard.'
                          ),
                        onMouseLeave: () => handleHideTooltip('hdr-copy'),
                      }
                    : {})}
                >
                  <Text
                    style={[
                      styles.headerActionText,
                      {
                        color: copySuccess
                          ? isDark
                            ? '#6ee7b7'
                            : '#047857'
                          : textColor,
                      },
                    ]}
                  >
                    {copySuccess ? '✓ Copied' : 'Copy'}
                  </Text>
                </TouchableOpacity>

                {/* Direct Import Button (hidden in read-only mode) */}
                {isEditable &&
                  (Platform.OS === 'web' && !onImportRequest ? (
                    <View
                      ref={importBtnRef}
                      testID={`${testIDPrefix}-import-btn`}
                      style={[
                        styles.headerActionBtn,
                        styles.chooseFileWebBtn,
                        { borderColor, backgroundColor: surfaceBg },
                      ]}
                      accessibilityLabel="Import document"
                      {...({
                        onMouseEnter: () =>
                          showHeaderTooltip(
                            'hdr-import',
                            importBtnRef.current,
                            'Import Document',
                            'Open a file from your computer — supports DOCX (.docx), Markdown (.md), TipTap JSON, HTML & Plain Text with auto-detection.'
                          ),
                        onMouseLeave: () => handleHideTooltip('hdr-import'),
                      } as any)}
                    >
                      <Text style={[styles.headerActionText, { color: textColor }]}>Import</Text>
                      {React.createElement('input' as any, {
                        ref: webImportInputRef,
                        'data-testid': `${testIDPrefix}-import-file-input`,
                        type: 'file',
                        accept:
                          '.docx,.md,.markdown,.html,.htm,.json,.lekha,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
                        onChange: (e: any) => {
                          handleHideTooltip('hdr-import');
                          handleWebFileInputChange(e);
                        },
                        onMouseEnter: () =>
                          showHeaderTooltip(
                            'hdr-import',
                            importBtnRef.current,
                            'Import Document',
                            'Open a file from your computer — supports DOCX (.docx), Markdown (.md), TipTap JSON, HTML & Plain Text with auto-detection.'
                          ),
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
                    </View>
                  ) : (
                    <TouchableOpacity
                      ref={importBtnRef}
                      testID={`${testIDPrefix}-import-btn`}
                      style={[styles.headerActionBtn, { borderColor, backgroundColor: surfaceBg }]}
                      onPress={handleDirectImportPress}
                      activeOpacity={0.7}
                      accessibilityLabel="Import document"
                    >
                      <Text style={[styles.headerActionText, { color: textColor }]}>Import</Text>
                    </TouchableOpacity>
                  ))}

                {/* Anchored Keyboard-Navigable Export Dropdown Trigger */}
                <TouchableOpacity
                  ref={exportBtnRef}
                  testID={`${testIDPrefix}-export-btn`}
                  style={[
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
                  ]}
                  onPress={toggleExportDropdown}
                  activeOpacity={0.7}
                  accessibilityLabel="Export document"
                  accessibilityState={{ expanded: exportDropdownVisible }}
                  {...(Platform.OS === 'web'
                    ? {
                        onMouseEnter: () =>
                          showHeaderTooltip(
                            'hdr-export',
                            exportBtnRef.current,
                            'Export Document',
                            'Choose a format to export immediately: Word (.docx), PDF (.pdf), TipTap JSON (.json), Markdown (.md), HTML (.html), or Plain Text (.txt).'
                          ),
                        onMouseLeave: () => handleHideTooltip('hdr-export'),
                      }
                    : {})}
                >
                  <Text
                    style={[
                      styles.headerActionText,
                      {
                        color:
                          exportDropdownVisible && !isMobile
                            ? isDark
                              ? '#c7d2fe'
                              : '#4338ca'
                            : textColor,
                      },
                    ]}
                  >
                    Export ▾
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Compact Collaborator Presence Bar (Web & Mobile) */}
        {showPresenceBar && (
          <View
            testID={`${testIDPrefix}-presence-bar`}
            style={[
              styles.presenceBar,
              {
                backgroundColor: isDark ? '#121215' : '#f8fafc',
                borderBottomColor: borderColor,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presenceList}
            >
              {visibleCollaborators.map((col) => {
                const badgeColor = getCollaboratorColor(col.user.id, col.user.color);
                const safeAvatarUrl = col.user.avatarUrl
                  ? sanitizeExternalUrl(col.user.avatarUrl, { allowMailtoTel: false })
                  : null;
                return (
                  <View
                    key={col.user.id}
                    testID={`${testIDPrefix}-presence-pill-${col.user.id}`}
                    style={[
                      styles.presencePill,
                      {
                        backgroundColor: cardBg,
                        borderColor: col.isTyping ? badgeColor : borderColor,
                      },
                    ]}
                  >
                    {safeAvatarUrl ? (
                      <Image source={{ uri: safeAvatarUrl }} style={styles.presenceAvatarImg} />
                    ) : (
                      <View style={[styles.presenceAvatar, { backgroundColor: badgeColor }]}>
                        <Text style={styles.presenceAvatarText}>{getInitials(col.user.name)}</Text>
                      </View>
                    )}
                    <View style={[styles.presenceDot, { backgroundColor: badgeColor }]} />
                    <Text style={[styles.presenceName, { color: textColor }]} numberOfLines={1}>
                      {col.user.name}
                    </Text>
                    {col.isTyping ? (
                      <Text style={[styles.presenceTyping, { color: badgeColor }]}>typing…</Text>
                    ) : null}
                  </View>
                );
              })}
              {overflowCollaborators > 0 && (
                <View style={[styles.presencePill, { backgroundColor: cardBg, borderColor }]}>
                  <Text style={[styles.presenceName, { color: subtextColor }]}>
                    +{overflowCollaborators}
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        )}

        <EditorKeyboardAvoidingView
          style={dynamicHeight ? styles.keyboardAvoidingDynamic : styles.keyboardAvoiding}
        >
          {effectiveToolbarPosition === 'top' &&
            isEditable &&
            !isToolbarActuallyHidden &&
            renderToolbar('top')}

          <View
            ref={editorSurfaceRef}
            onLayout={() => {
              if (inlineMenuState?.open) {
                measureElementRect(editorSurfaceRef.current).then((rect) => {
                  if (rect) setEditorSurfaceRect(rect);
                });
              }
            }}
            style={[
              dynamicHeight ? styles.editorContainerDynamic : styles.editorContainer,
              {
                backgroundColor: editorSurfaceBg,
                paddingBottom:
                  effectiveToolbarPosition !== 'bottom' || !isEditable || isToolbarActuallyHidden
                    ? activeBottomSafeInset
                    : 0,
              },
              editorStyle,
            ]}
          >
            <RichText
              editor={editor}
              style={[!dynamicHeight && styles.richText, { backgroundColor: editorSurfaceBg }]}
              containerStyle={{ backgroundColor: editorSurfaceBg }}
              onMessage={handleWebViewMessage}
              exclusivelyUseCustomOnMessage={false}
              {...(Platform.OS === 'web' && editorSurfaceBg === 'transparent'
                ? ({ allowTransparency: 'true' } as any)
                : {})}
            />

            {/* Single icon-only Show Toolbar restore button when collapsed */}
            {isToolbarActuallyHidden && (
              <TouchableOpacity
                ref={showToolbarBtnRef}
                testID={`${testIDPrefix}-toolbar-show-btn`}
                onPress={handleToggleToolbarHidden}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Show toolbar"
                style={[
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
                ]}
                {...(Platform.OS === 'web'
                  ? {
                      onMouseDown: (e: any) => e.preventDefault(),
                      onMouseEnter: () => {
                        hoveredTooltipIdRef.current = 'tb-show-toolbar';
                        measureElementRect(showToolbarBtnRef.current).then((rect) => {
                          if (!rect || hoveredTooltipIdRef.current !== 'tb-show-toolbar') return;
                          handleShowTooltip({
                            id: 'tb-show-toolbar',
                            title: 'Show toolbar',
                            description: 'Restore the formatting toolbar',
                            shortcut: 'Ctrl+Shift+H',
                            preferredPlacement:
                              effectiveToolbarPosition === 'bottom' ? 'above' : 'below',
                            rect,
                          });
                        });
                      },
                      onMouseLeave: () => handleHideTooltip('tb-show-toolbar'),
                    }
                  : {})}
              >
                <ShowToolbarIcon
                  color={isDark ? '#e4e4e7' : '#334155'}
                  size={17}
                  placement={effectiveToolbarPosition === 'bottom' ? 'bottom' : 'top'}
                />
              </TouchableOpacity>
            )}

            {/* Floating Bottom-Right Word & Character Counter (Web only) */}
            {effectiveShowStatsBar && (
              <View
                testID={`${testIDPrefix}-stats-bar`}
                pointerEvents="none"
                style={[
                  styles.statsFloatingBadge,
                  {
                    backgroundColor: isDark
                      ? 'rgba(24, 24, 27, 0.92)'
                      : 'rgba(248, 250, 252, 0.94)',
                    borderColor,
                  },
                ]}
              >
                <Text style={[styles.statsFloatingText, { color: subtextColor }]} numberOfLines={1}>
                  {stats.words} {stats.words === 1 ? 'word' : 'words'} • {stats.chars}{' '}
                  {stats.chars === 1 ? 'character' : 'characters'}
                </Text>
              </View>
            )}
          </View>

          {effectiveToolbarPosition === 'bottom' &&
            isEditable &&
            !isToolbarActuallyHidden &&
            renderToolbar('bottom')}
        </EditorKeyboardAvoidingView>

        {/* Directional Web Hover Tooltip Overlay */}
        <LekhaTooltipOverlay
          tooltip={activeTooltip}
          rootRect={rootRect}
          isDark={isDark}
          testIDPrefix={testIDPrefix}
        />

        {/* Anchored Keyboard-Navigable Export Dropdown */}
        <Modal
          visible={exportDropdownVisible}
          transparent
          animationType="none"
          onRequestClose={() => setExportDropdownVisible(false)}
        >
          <View style={styles.dropdownOverlayRoot} pointerEvents="box-none">
            <Pressable
              testID={`${testIDPrefix}-export-backdrop`}
              style={StyleSheet.absoluteFill}
              onPress={() => setExportDropdownVisible(false)}
            />
            <View
              ref={exportDropdownCardRef}
              testID={`${testIDPrefix}-export-dropdown`}
              style={[
                styles.exportDropdownCard,
                {
                  top: dropdownTop,
                  right: dropdownRight,
                  width: dropdownWidth,
                  backgroundColor: cardBg,
                  borderColor,
                },
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
              ]}
              {...(Platform.OS === 'web' ? ({ tabIndex: -1 } as any) : {})}
            >
              <View style={[styles.exportDropdownHeader, { borderBottomColor: borderColor }]}>
                <Text style={[styles.exportDropdownTitle, { color: textColor }]}>
                  Export Format
                </Text>
                <ModalCloseButton
                  onPress={() => setExportDropdownVisible(false)}
                  isDark={isDark}
                  testID={`${testIDPrefix}-export-close-btn`}
                />
              </View>

              <ScrollView
                ref={exportScrollRef}
                testID={`${testIDPrefix}-export-scroll`}
                style={[styles.exportDropdownList, { maxHeight: exportListMaxHeight }]}
                contentContainerStyle={styles.exportDropdownListContent}
                onScroll={(e) => {
                  exportScrollOffsetRef.current = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={16}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                {availableExportFormats.map((fmt, idx) => {
                  const meta = EXPORT_FORMAT_META[fmt];
                  const isBusy = exportBusyFormat === fmt;
                  const isHighlighted = !isMobile && highlightedExportIdx === idx;
                  return (
                    <TouchableOpacity
                      key={fmt}
                      ref={(el: any) => {
                        exportRowRefs.current[idx] = el;
                      }}
                      testID={`${testIDPrefix}-export-option-${fmt}`}
                      onLayout={(e) => {
                        exportRowLayoutsRef.current[idx] = {
                          y: e.nativeEvent.layout.y,
                          height: e.nativeEvent.layout.height,
                        };
                      }}
                      style={[
                        styles.exportDropdownRow,
                        {
                          borderColor: isHighlighted ? activeColor : 'transparent',
                          backgroundColor: isHighlighted
                            ? isDark
                              ? 'rgba(99, 102, 241, 0.22)'
                              : 'rgba(99, 102, 241, 0.1)'
                            : 'transparent',
                        },
                      ]}
                      onPress={() => handleSelectDirectExport(fmt)}
                      disabled={exportBusyFormat !== null}
                      activeOpacity={isMobile ? 0.65 : 0.75}
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected: isHighlighted }}
                      {...(Platform.OS === 'web'
                        ? {
                            onMouseMove: (e: any) => {
                              const x = e?.clientX ?? e?.nativeEvent?.clientX;
                              const y = e?.clientY ?? e?.nativeEvent?.clientY;
                              const prev = exportLastPointerPosRef.current;
                              if (
                                typeof x === 'number' &&
                                typeof y === 'number' &&
                                prev &&
                                prev.x === x &&
                                prev.y === y
                              ) {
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
                        : {})}
                    >
                      <View
                        style={[
                          styles.exportOptionBadge,
                          {
                            backgroundColor: isHighlighted
                              ? activeColor
                              : isDark
                              ? '#27272a'
                              : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.exportOptionBadgeText,
                            {
                              color: isHighlighted
                                ? '#ffffff'
                                : isDark
                                ? '#e4e4e7'
                                : '#334155',
                            },
                          ]}
                        >
                          {meta.extension.toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.exportOptionInfo}>
                        <Text style={[styles.exportOptionTitle, { color: textColor }]}>
                          {meta.shortLabel}
                        </Text>
                        <Text
                          style={[styles.exportOptionDesc, { color: subtextColor }]}
                          numberOfLines={2}
                        >
                          {EXPORT_OPTION_DESCRIPTIONS[fmt]}
                        </Text>
                      </View>
                      {isBusy && <ActivityIndicator size="small" color={activeColor} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {exportErrorMsg ? (
                <Text testID={`${testIDPrefix}-export-error`} style={[styles.dropdownErrorText, { color: '#ef4444' }]}>
                  {exportErrorMsg}
                </Text>
              ) : null}

              {Platform.OS === 'web' && (
                <View style={[styles.exportDropdownFooter, { borderTopColor: borderColor }]}>
                  <Text style={[styles.exportDropdownHint, { color: subtextColor }]}>
                    ↑↓ Navigate · Enter Export · Esc Close
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Modal>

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
            const caretX =
              relEditorLeft +
              (inlineMenuState.caretRect.caretLeft ?? inlineMenuState.caretRect.left);
            const caretTop = relEditorTop + inlineMenuState.caretRect.top;
            const caretBottom = relEditorTop + inlineMenuState.caretRect.bottom;
            const visibleBottom =
              isKeyboardUp && keyboardTop !== null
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
            const sectionOrder =
              inlineMenuState.mode === 'mention'
                ? ['Mention member']
                : inlineMenuState.mode === 'wikilink'
                ? ['Link note / page']
                : ['Basic blocks', 'Blocks', 'Media'];
            const emptyLabel =
              inlineMenuState.mode === 'mention'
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

            return (
              <View
                testID={`${testIDPrefix}-inline-menu`}
                pointerEvents="box-none"
                style={styles.mobileInlineMenuShell}
              >
                <View
                  style={[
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
                  ]}
                >
                  <ScrollView
                    style={{ maxHeight: maxListHeight }}
                    contentContainerStyle={styles.mobileInlineMenuScrollContent}
                    keyboardShouldPersistTaps="always"
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                  >
                    {grouped.length === 0 ? (
                      <Text style={[styles.mobileInlineMenuEmpty, { color: menuMuted }]}>
                        {emptyLabel}
                      </Text>
                    ) : (
                      grouped.map((section, sIdx) => (
                        <View
                          key={section.title}
                          style={
                            sIdx > 0
                              ? [styles.mobileInlineMenuSectionSep, { borderTopColor: menuBorder }]
                              : undefined
                          }
                        >
                          <Text
                            style={[styles.mobileInlineMenuSectionTitle, { color: menuMuted }]}
                          >
                            {section.title}
                          </Text>
                          {section.items.map((item) => (
                            <TouchableOpacity
                              key={item.id}
                              testID={`${testIDPrefix}-inline-menu-item-${item.id}`}
                              activeOpacity={0.65}
                              style={styles.mobileInlineMenuItem}
                              onPress={() => {
                                editor.injectJS?.(
                                  `if (window.tiptapSelectInlineMenuItem) { window.tiptapSelectInlineMenuItem(${JSON.stringify(item.id)}); } true;`
                                );
                              }}
                            >
                              <View style={styles.mobileInlineMenuLeft}>
                                <View
                                  style={[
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
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.mobileInlineMenuIconText,
                                      inlineMenuState.mode === 'mention'
                                        ? { color: '#ffffff', fontSize: 10 }
                                        : inlineMenuState.mode === 'wikilink'
                                        ? {
                                            color: isDark ? '#c7d2fe' : '#4f46e5',
                                            fontWeight: '800',
                                          }
                                        : { color: isDark ? '#d4d4d8' : '#334155' },
                                    ]}
                                  >
                                    {item.iconText}
                                  </Text>
                                </View>
                                <Text
                                  style={[styles.mobileInlineMenuLabel, { color: textColor }]}
                                  numberOfLines={1}
                                >
                                  {item.label}
                                </Text>
                              </View>
                              {item.shortcut ? (
                                <Text
                                  style={[styles.mobileInlineMenuShortcut, { color: menuMuted }]}
                                >
                                  {item.shortcut}
                                </Text>
                              ) : item.meta ? (
                                <Text
                                  style={[styles.mobileInlineMenuMeta, { color: menuMuted }]}
                                  numberOfLines={1}
                                >
                                  {item.meta}
                                </Text>
                              ) : null}
                            </TouchableOpacity>
                          ))}
                        </View>
                      ))
                    )}
                  </ScrollView>
                </View>
              </View>
            );
          })()}

        {/* Mobile Quick Import Sheet (only when no native picker is available) */}
        <LekhaInputDialog
          visible={mobileImportModalVisible}
          onClose={handleCloseMobileImportModal}
          useInTreeOverlay={useInTreeInputOverlay}
          modalTopPad={modalTopPad}
          modalBottomPad={modalBottomPad}
          inTreeBottomPad={inTreeModalBottomPad}
          onBackdropLayout={(h) =>
            setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))
          }
          cardBg={cardBg}
          borderColor={borderColor}
          testID={`${testIDPrefix}-mobile-import-overlay`}
        >
          <View style={styles.inputModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.inputModalTitle, { color: textColor }]}>
                Import Document
              </Text>
              <Text style={[styles.docModalSubtitle, { color: subtextColor }]}>
                Paste Markdown, TipTap JSON, HTML, or Plain Text
              </Text>
            </View>
            <ModalCloseButton
              onPress={handleCloseMobileImportModal}
              isDark={isDark}
              testID={`${testIDPrefix}-mobile-import-close-btn`}
            />
          </View>
          <TextInput
            ref={mobileImportInputRef}
            style={[
              styles.modalTextInput,
              styles.mobileImportTextArea,
              { backgroundColor: surfaceBg, color: textColor, borderColor },
            ]}
            placeholder="Paste Markdown, HTML, JSON, or plain text here..."
            placeholderTextColor={subtextColor}
            value={mobileImportInput}
            onChangeText={(txt) => {
              setMobileImportInput(txt);
              if (mobileImportError) setMobileImportError(null);
            }}
            autoFocus
            showSoftInputOnFocus
            multiline
            textAlignVertical="top"
          />
          {mobileImportError ? (
            <Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {mobileImportError}
            </Text>
          ) : null}
          <View style={styles.modalButtonRow}>
            <TouchableOpacity
              style={[styles.modalButton, { borderColor }]}
              onPress={handleCloseMobileImportModal}
            >
              <Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]}
              onPress={handleConfirmMobileImport}
            >
              <Text style={styles.modalButtonPrimaryText}>Import</Text>
            </TouchableOpacity>
          </View>
        </LekhaInputDialog>

        {/* YouTube URL Dialog */}
        <LekhaInputDialog
          visible={videoModalVisible}
          onClose={handleCloseYoutubeModal}
          useInTreeOverlay={useInTreeInputOverlay}
          modalTopPad={modalTopPad}
          modalBottomPad={modalBottomPad}
          inTreeBottomPad={inTreeModalBottomPad}
          onBackdropLayout={(h) =>
            setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))
          }
          cardBg={cardBg}
          borderColor={borderColor}
          testID={`${testIDPrefix}-youtube-overlay`}
        >
          <View style={styles.inputModalHeader}>
            <Text style={[styles.inputModalTitle, { color: textColor }]}>
              Embed YouTube Video
            </Text>
            <ModalCloseButton
              onPress={handleCloseYoutubeModal}
              isDark={isDark}
              testID={`${testIDPrefix}-youtube-close-btn`}
            />
          </View>
          <TextInput
            ref={videoUrlInputRef}
            style={[
              styles.modalTextInput,
              {
                backgroundColor: surfaceBg,
                color: textColor,
                borderColor: videoError ? '#ef4444' : borderColor,
              },
            ]}
            placeholder="https://www.youtube.com/watch?v=..."
            placeholderTextColor={subtextColor}
            value={videoUrl}
            onChangeText={(txt) => {
              setVideoUrl(txt);
              if (videoError) setVideoError(null);
            }}
            onSubmitEditing={handleInsertYoutube}
            returnKeyType="done"
            autoFocus
            showSoftInputOnFocus
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextInput
            style={[
              styles.modalTextInput,
              { backgroundColor: surfaceBg, color: textColor, borderColor },
            ]}
            placeholder="Video Title (Optional)"
            placeholderTextColor={subtextColor}
            value={videoTitle}
            onChangeText={setVideoTitle}
            onSubmitEditing={handleInsertYoutube}
            returnKeyType="done"
          />
          {videoError ? (
            <Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {videoError}
            </Text>
          ) : null}
          <View style={styles.modalButtonRow}>
            <TouchableOpacity
              style={[styles.modalButton, { borderColor }]}
              onPress={handleCloseYoutubeModal}
            >
              <Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButtonPrimary, { backgroundColor: '#ef4444' }]}
              onPress={handleInsertYoutube}
            >
              <Text style={styles.modalButtonPrimaryText}>Embed</Text>
            </TouchableOpacity>
          </View>
        </LekhaInputDialog>

        {/* Bookmark URL Dialog */}
        <LekhaInputDialog
          visible={bookmarkModalVisible}
          onClose={handleCloseBookmarkModal}
          useInTreeOverlay={useInTreeInputOverlay}
          modalTopPad={modalTopPad}
          modalBottomPad={modalBottomPad}
          inTreeBottomPad={inTreeModalBottomPad}
          onBackdropLayout={(h) =>
            setModalViewportH((prev) => (Math.abs(prev - h) <= 1 ? prev : h))
          }
          cardBg={cardBg}
          borderColor={borderColor}
          testID={`${testIDPrefix}-bookmark-overlay`}
        >
          <View style={styles.inputModalHeader}>
            <Text style={[styles.inputModalTitle, { color: textColor }]}>
              Insert Web Bookmark
            </Text>
            <ModalCloseButton
              onPress={handleCloseBookmarkModal}
              isDark={isDark}
              testID={`${testIDPrefix}-bookmark-close-btn`}
            />
          </View>
          <TextInput
            ref={bookmarkUrlInputRef}
            style={[
              styles.modalTextInput,
              {
                backgroundColor: surfaceBg,
                color: textColor,
                borderColor: bookmarkError ? '#ef4444' : borderColor,
              },
            ]}
            placeholder="https://example.com"
            placeholderTextColor={subtextColor}
            value={bookmarkUrl}
            onChangeText={(txt) => {
              setBookmarkUrl(txt);
              if (bookmarkError) setBookmarkError(null);
            }}
            onSubmitEditing={handleInsertBookmark}
            returnKeyType="done"
            autoFocus
            showSoftInputOnFocus
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextInput
            style={[
              styles.modalTextInput,
              { backgroundColor: surfaceBg, color: textColor, borderColor },
            ]}
            placeholder="Title (Optional)"
            placeholderTextColor={subtextColor}
            value={bookmarkTitle}
            onChangeText={setBookmarkTitle}
            onSubmitEditing={handleInsertBookmark}
            returnKeyType="done"
          />
          {bookmarkError ? (
            <Text style={[styles.statusBanner, { color: '#ef4444', marginBottom: 8 }]}>
              {bookmarkError}
            </Text>
          ) : null}
          <View style={styles.modalButtonRow}>
            <TouchableOpacity
              style={[styles.modalButton, { borderColor }]}
              onPress={handleCloseBookmarkModal}
            >
              <Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]}
              onPress={handleInsertBookmark}
            >
              <Text style={styles.modalButtonPrimaryText}>Insert</Text>
            </TouchableOpacity>
          </View>
        </LekhaInputDialog>
      </View>
    );
  }
);

LekhaEditor.displayName = 'LekhaEditor';

const styles = StyleSheet.create({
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
