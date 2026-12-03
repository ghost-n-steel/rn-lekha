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
const ICON_CODEBLOCK = require('./assets/icons/codeblock.png');
const ICON_CALLOUT = require('./assets/icons/callout.png');
const ICON_TOGGLE = require('./assets/icons/toggle.png');
const ICON_BOOKMARK = require('./assets/icons/bookmark.png');
const ICON_YOUTUBE = require('./assets/icons/youtube.png');
const ICON_MENTION = require('./assets/icons/mention.png');
const ICON_WIKILINK = require('./assets/icons/wikilink.png');
const ModalCloseButton = ({ onPress, isDark, }) => (<react_native_1.TouchableOpacity onPress={onPress} style={[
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
const LekhaEditor = ({ isDark = false, initialContent = '<p></p>', placeholder, mentions = lekhaTheme_1.DEFAULT_MENTIONS, wikiLinks = lekhaTheme_1.DEFAULT_WIKILINKS, showStatsBar = true, autofocus = false, toolbarPosition = 'bottom', onChange, onHtmlChange, onStatsChange, onMentionPress, onWikiLinkPress, }) => {
    const isMobile = react_native_1.Platform.OS !== 'web';
    const bgColor = isDark ? '#09090b' : '#ffffff';
    const cardBg = isDark ? '#18181b' : '#ffffff';
    const textColor = isDark ? '#f4f4f5' : '#09090b';
    const subtextColor = isDark ? '#a1a1aa' : '#64748b';
    const borderColor = isDark ? '#27272a' : '#e2e8f0';
    const activeColor = isDark ? '#4338ca' : '#6366f1';
    // Single-row toolbar theme (shared across Web & Mobile)
    const theme = (0, react_1.useMemo)(() => {
        const base = isDark ? tentap_editor_1.darkEditorTheme : tentap_editor_1.defaultEditorTheme;
        return {
            ...base,
            toolbar: {
                ...base.toolbar,
                toolbarBody: {
                    ...base.toolbar.toolbarBody,
                    flex: 1,
                    height: 46,
                    minHeight: 46,
                    backgroundColor: isDark ? '#18181b' : '#ffffff',
                    borderTopWidth: 0,
                    borderBottomWidth: 0,
                    paddingHorizontal: 4,
                },
                toolbarButton: {
                    ...base.toolbar.toolbarButton,
                    paddingHorizontal: 6,
                    height: 46,
                    backgroundColor: isDark ? '#18181b' : '#ffffff',
                    alignItems: 'center',
                    justifyContent: 'center',
                },
                iconWrapper: {
                    ...base.toolbar.iconWrapper,
                    padding: 6,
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
                    height: 22,
                    width: 22,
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
    // Live word & character metrics
    const [stats, setStats] = (0, react_1.useState)({ words: 0, chars: 0 });
    // Modals for YouTube Embed and Web Bookmark
    const [videoModalVisible, setVideoModalVisible] = (0, react_1.useState)(false);
    const [videoUrl, setVideoUrl] = (0, react_1.useState)('');
    const [videoTitle, setVideoTitle] = (0, react_1.useState)('');
    const [bookmarkModalVisible, setBookmarkModalVisible] = (0, react_1.useState)(false);
    const [bookmarkUrl, setBookmarkUrl] = (0, react_1.useState)('');
    const [bookmarkTitle, setBookmarkTitle] = (0, react_1.useState)('');
    // Track whether the user has edited so initial mount never fires onHtmlChange
    const hasUserEditedRef = (0, react_1.useRef)(false);
    const lastHtmlRef = (0, react_1.useRef)(initialContent);
    const onChangeRef = (0, react_1.useRef)(onChange);
    const onHtmlChangeRef = (0, react_1.useRef)(onHtmlChange);
    onChangeRef.current = onChange;
    onHtmlChangeRef.current = onHtmlChange;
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
    // Handle messages from Mobile WebView
    const handleWebViewMessage = (event) => {
        try {
            const data = typeof event.nativeEvent?.data === 'string'
                ? JSON.parse(event.nativeEvent.data)
                : event.nativeEvent?.data;
            processEditorData(data);
        }
        catch (_) { }
    };
    // Handle messages from Web iframe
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
    // Heading sub-toolbar items (Aa): H1, H2, H3
    const lekhaHeadingItems = (0, react_1.useMemo)(() => [
        {
            onPress: ({ setToolbarContext }) => () => setToolbarContext(tentap_editor_1.ToolbarContext.Main),
            active: () => false,
            disabled: () => false,
            image: () => tentap_editor_1.Images.close,
            label: 'Close headings',
        },
        ...[1, 2, 3].map((level) => ({
            onPress: ({ editor: ed }) => () => ed.toggleHeading(level),
            active: ({ editorState }) => editorState.headingLevel === level,
            disabled: ({ editorState }) => !editorState.canToggleHeading,
            image: () => tentap_editor_1.Images[`h${level}`],
            label: `Heading ${level}`,
        })),
    ], []);
    // Unified Single-Row Toolbar Items (shared across Web & Mobile)
    const lekhaToolbarItems = (0, react_1.useMemo)(() => [
        {
            onPress: ({ editor: ed }) => () => ed.undo(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canUndo,
            image: () => tentap_editor_1.Images.undo,
            label: 'Undo',
        },
        {
            onPress: ({ editor: ed }) => () => ed.redo(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canRedo,
            image: () => tentap_editor_1.Images.redo,
            label: 'Redo',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleBold(),
            active: ({ editorState }) => editorState.isBoldActive,
            disabled: ({ editorState }) => !editorState.canToggleBold,
            image: () => tentap_editor_1.Images.bold,
            label: 'Bold',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleItalic(),
            active: ({ editorState }) => editorState.isItalicActive,
            disabled: ({ editorState }) => !editorState.canToggleItalic,
            image: () => tentap_editor_1.Images.italic,
            label: 'Italic',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleUnderline(),
            active: ({ editorState }) => editorState.isUnderlineActive,
            disabled: ({ editorState }) => !editorState.canToggleUnderline,
            image: () => tentap_editor_1.Images.underline,
            label: 'Underline',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleCode(),
            active: ({ editorState }) => editorState.isCodeActive,
            disabled: ({ editorState }) => !editorState.canToggleCode,
            image: () => tentap_editor_1.Images.code,
            label: 'Inline Code',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleTaskList(),
            active: ({ editorState }) => editorState.isTaskListActive,
            disabled: ({ editorState }) => !editorState.canToggleTaskList,
            image: () => tentap_editor_1.Images.checkList,
            label: 'Checkbox',
        },
        {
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
            label: 'Link',
        },
        {
            onPress: ({ setToolbarContext }) => () => setToolbarContext(tentap_editor_1.ToolbarContext.Heading),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canToggleHeading,
            image: () => tentap_editor_1.Images.Aa,
            label: 'Heading',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleStrike(),
            active: ({ editorState }) => editorState.isStrikeActive,
            disabled: ({ editorState }) => !editorState.canToggleStrike,
            image: () => tentap_editor_1.Images.strikethrough,
            label: 'Strikethrough',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleBulletList(),
            active: ({ editorState }) => editorState.isBulletListActive,
            disabled: ({ editorState }) => !editorState.canToggleBulletList,
            image: () => tentap_editor_1.Images.bulletList,
            label: 'Bullet List',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleOrderedList(),
            active: ({ editorState }) => editorState.isOrderedListActive,
            disabled: ({ editorState }) => !editorState.canToggleOrderedList,
            image: () => tentap_editor_1.Images.orderedList,
            label: 'Ordered List',
        },
        {
            onPress: ({ editor: ed }) => () => ed.toggleBlockquote(),
            active: ({ editorState }) => editorState.isBlockquoteActive,
            disabled: ({ editorState }) => !editorState.canToggleBlockquote,
            image: () => tentap_editor_1.Images.quote,
            label: 'Quote',
        },
        {
            onPress: ({ editor: ed, editorState }) => () => editorState.canSink ? ed.sink() : ed.sinkTaskListItem(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canSink && !editorState.canSinkTaskListItem,
            image: () => tentap_editor_1.Images.indent,
            label: 'Indent',
        },
        {
            onPress: ({ editor: ed, editorState }) => () => editorState.canLift ? ed.lift() : ed.liftTaskListItem(),
            active: () => false,
            disabled: ({ editorState }) => !editorState.canLift && !editorState.canLiftTaskListItem,
            image: () => tentap_editor_1.Images.outdent,
            label: 'Outdent',
        },
        {
            onPress: () => () => handleInsertCodeBlock('typescript'),
            active: () => false,
            disabled: () => false,
            image: () => ICON_CODEBLOCK,
            label: 'Code Block',
        },
        {
            onPress: () => () => handleInsertCallout('info'),
            active: () => false,
            disabled: () => false,
            image: () => ICON_CALLOUT,
            label: 'Callout',
        },
        {
            onPress: () => () => handleInsertToggle(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_TOGGLE,
            label: 'Toggle',
        },
        {
            onPress: () => () => setBookmarkModalVisible(true),
            active: () => false,
            disabled: () => false,
            image: () => ICON_BOOKMARK,
            label: 'Bookmark',
        },
        {
            onPress: () => () => setVideoModalVisible(true),
            active: () => false,
            disabled: () => false,
            image: () => ICON_YOUTUBE,
            label: 'YouTube',
        },
        {
            onPress: () => () => handleOpenMentionMenu(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_MENTION,
            label: 'Mention',
        },
        {
            onPress: () => () => handleOpenWikiLinkMenu(),
            active: () => false,
            disabled: () => false,
            image: () => ICON_WIKILINK,
            label: 'Internal Note Link',
        },
    ], [handleInsertCodeBlock, handleInsertCallout, handleInsertToggle, handleOpenMentionMenu, handleOpenWikiLinkMenu]);
    return (<react_native_1.View style={[styles.container, { backgroundColor: bgColor }]}>
      {showStatsBar && (<react_native_1.View style={[styles.statsBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
          <react_native_1.View style={styles.statsLeft}>
            <react_native_1.Text style={[styles.statsLabel, { color: subtextColor }]}>
              {stats.words} words • {stats.chars} characters
            </react_native_1.Text>
          </react_native_1.View>
        </react_native_1.View>)}

      <tentap_editor_1.EditorKeyboardAvoidingView style={styles.keyboardAvoiding}>
        {toolbarPosition === 'top' && (<react_native_1.View testID="lekha-toolbar" style={[
                styles.toolbarRow,
                {
                    backgroundColor: cardBg,
                    borderTopWidth: 0,
                    borderBottomWidth: 1,
                    borderBottomColor: borderColor,
                },
            ]}>
            <tentap_editor_1.Toolbar editor={editor} hidden={false} items={lekhaToolbarItems} headingItems={lekhaHeadingItems}/>
          </react_native_1.View>)}

        <react_native_1.View style={styles.editorContainer}>
          <tentap_editor_1.RichText editor={editor} style={[styles.richText, { backgroundColor: bgColor }]} onMessage={handleWebViewMessage} exclusivelyUseCustomOnMessage={false}/>
        </react_native_1.View>

        {toolbarPosition === 'bottom' && (<react_native_1.View testID="lekha-toolbar" style={[styles.toolbarRow, { backgroundColor: cardBg, borderTopColor: borderColor }]}>
            <tentap_editor_1.Toolbar editor={editor} hidden={false} items={lekhaToolbarItems} headingItems={lekhaHeadingItems}/>
          </react_native_1.View>)}
      </tentap_editor_1.EditorKeyboardAvoidingView>


      {/* YouTube URL Modal */}
      <react_native_1.Modal visible={videoModalVisible} transparent animationType="fade" onRequestClose={handleCloseYoutubeModal}>
        <react_native_1.View style={styles.modalBackdrop}>
          <react_native_1.View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
            <react_native_1.View style={styles.inputModalHeader}>
              <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>Embed YouTube Video</react_native_1.Text>
              <ModalCloseButton onPress={handleCloseYoutubeModal} isDark={isDark}/>
            </react_native_1.View>
            <react_native_1.TextInput style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]} placeholder="https://www.youtube.com/watch?v=..." placeholderTextColor={subtextColor} value={videoUrl} onChangeText={setVideoUrl} autoCapitalize="none" autoCorrect={false}/>
            <react_native_1.TextInput style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]} placeholder="Video Title (Optional)" placeholderTextColor={subtextColor} value={videoTitle} onChangeText={setVideoTitle}/>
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
              <react_native_1.Text style={[styles.inputModalTitle, { color: textColor }]}>Insert Web Bookmark</react_native_1.Text>
              <ModalCloseButton onPress={handleCloseBookmarkModal} isDark={isDark}/>
            </react_native_1.View>
            <react_native_1.TextInput style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]} placeholder="https://example.com" placeholderTextColor={subtextColor} value={bookmarkUrl} onChangeText={setBookmarkUrl} autoCapitalize="none" autoCorrect={false}/>
            <react_native_1.TextInput style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]} placeholder="Title (Optional)" placeholderTextColor={subtextColor} value={bookmarkTitle} onChangeText={setBookmarkTitle}/>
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
};
exports.LekhaEditor = LekhaEditor;
const styles = react_native_1.StyleSheet.create({
    container: {
        flex: 1,
    },
    keyboardAvoiding: {
        flex: 1,
    },
    statsBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderBottomWidth: 1,
    },
    statsLeft: {
        flex: 1,
    },
    statsLabel: {
        fontSize: 12,
        fontWeight: '600',
    },
    editorContainer: {
        flex: 1,
        minHeight: 0,
    },
    richText: {
        flex: 1,
    },
    toolbarRow: {
        flexDirection: 'row',
        width: '100%',
        minHeight: 46,
        borderTopWidth: 1,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCloseBtn: {
        width: 28,
        height: 28,
        borderRadius: 7,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCloseBtnText: {
        fontSize: 13,
        fontWeight: '700',
        lineHeight: 15,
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
        alignItems: 'center',
        marginBottom: 16,
    },
    inputModalTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    modalTextInput: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        marginBottom: 12,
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
