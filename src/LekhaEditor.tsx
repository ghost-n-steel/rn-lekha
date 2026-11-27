import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  EditorKeyboardAvoidingView,
  Images,
  RichText,
  Toolbar,
  ToolbarContext,
  useEditorBridge,
  darkEditorTheme,
  defaultEditorTheme,
  type EditorBridge,
  type ToolbarItem,
} from '@10play/tentap-editor';
import { editorHtml } from './editorHtml';
import {
  DEFAULT_MENTIONS,
  DEFAULT_WIKILINKS,
  getLekhaThemeCss,
} from './lekhaTheme';
import type {
  EditorStats,
  LekhaEditorProps,
  MentionItem,
  SlashItem,
  WikiLinkItem,
} from './types';

const ICON_CODEBLOCK = require('./assets/icons/codeblock.png');
const ICON_CALLOUT = require('./assets/icons/callout.png');
const ICON_TOGGLE = require('./assets/icons/toggle.png');
const ICON_BOOKMARK = require('./assets/icons/bookmark.png');
const ICON_YOUTUBE = require('./assets/icons/youtube.png');
const ICON_MENTION = require('./assets/icons/mention.png');
const ICON_WIKILINK = require('./assets/icons/wikilink.png');

const BlockBadge: React.FC<{ badge: string; color?: string; isDark: boolean }> = ({
  badge,
  color,
  isDark,
}) => {
  const badgeBg = isDark ? '#27272a' : '#f1f5f9';
  const badgeBorder = isDark ? '#3f3f46' : '#cbd5e1';
  const badgeColor = color || (isDark ? '#e4e4f7' : '#09090b');

  return (
    <View style={[styles.badgeContainer, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
      <Text style={[styles.badgeText, { color: badgeColor }]}>{badge}</Text>
    </View>
  );
};

const ModalCloseButton: React.FC<{ onPress: () => void; isDark: boolean }> = ({
  onPress,
  isDark,
}) => (
  <TouchableOpacity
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

export const LekhaEditor: React.FC<LekhaEditorProps> = ({
  isDark = false,
  initialContent = '<p></p>',
  placeholder,
  mentions = DEFAULT_MENTIONS,
  wikiLinks = DEFAULT_WIKILINKS,
  showStatsBar = true,
  autofocus = false,
  onChange,
  onStatsChange,
  onMentionPress,
  onWikiLinkPress,
}) => {
  const isMobile = Platform.OS !== 'web';
  const bgColor = isDark ? '#09090b' : '#ffffff';
  const cardBg = isDark ? '#18181b' : '#ffffff';
  const textColor = isDark ? '#f4f4f5' : '#09090b';
  const subtextColor = isDark ? '#a1a1aa' : '#64748b';
  const borderColor = isDark ? '#27272a' : '#e2e8f0';
  const activeColor = isDark ? '#4338ca' : '#6366f1';

  // Single-row toolbar theme (shared across Web & Mobile)
  const theme = useMemo(() => {
    const base = isDark ? darkEditorTheme : defaultEditorTheme;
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
          alignItems: 'center' as const,
          justifyContent: 'center' as const,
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
  const [stats, setStats] = useState<EditorStats>({ words: 0, chars: 0 });

  // Slash Command Menu (/ - Web only)
  const [slashVisible, setSlashVisible] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');

  // Mention Menu (@)
  const [mentionVisible, setMentionVisible] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const mentionManualRef = useRef(false);

  // WikiLink Menu ([[)
  const [wikiVisible, setWikiVisible] = useState(false);
  const [wikiQuery, setWikiQuery] = useState('');
  const wikiManualRef = useRef(false);

  // Modals for YouTube Embed and Web Bookmark
  const [videoModalVisible, setVideoModalVisible] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');

  const [bookmarkModalVisible, setBookmarkModalVisible] = useState(false);
  const [bookmarkUrl, setBookmarkUrl] = useState('');
  const [bookmarkTitle, setBookmarkTitle] = useState('');

  // Initialize editor bridge with custom bundled TipTap runtime
  const editor: EditorBridge = useEditorBridge({
    customSource: editorHtml,
    autofocus,
    avoidIosKeyboard: true,
    scrollBottomOffset: 24,
    theme: theme as any,
    initialContent,
    onChange,
  } as any);

  // Inject dynamic theme styling whenever dark mode, platform, or placeholder changes
  const applyTheme = useCallback(() => {
    const css = getLekhaThemeCss(isDark, isMobile, placeholder);
    if (editor.injectCSS) {
      editor.injectCSS(css, 'rn-lekha-theme-css');
    }
  }, [isDark, isMobile, placeholder, editor]);

  useEffect(() => {
    const timer = setTimeout(applyTheme, 150);
    return () => clearTimeout(timer);
  }, [applyTheme]);

  // Central processor for messages from TipTap web runtime
  const processEditorData = useCallback(
    (data: any) => {
      if (!data || !data.type) return;

      if (data.type === 'EDITOR_STATS') {
        const nextStats: EditorStats = {
          words: data.words || 0,
          chars: data.chars || 0,
        };
        setStats(nextStats);
        onStatsChange?.(nextStats);
      } else if (data.type === 'SLASH_TRIGGER') {
        if (Platform.OS === 'web') {
          setSlashQuery(data.query || '');
          setSlashVisible(true);
          mentionManualRef.current = false;
          wikiManualRef.current = false;
          setMentionVisible(false);
          setWikiVisible(false);
        }
      } else if (data.type === 'MENTION_TRIGGER') {
        mentionManualRef.current = false;
        setMentionQuery(data.query || '');
        setMentionVisible(true);
        setSlashVisible(false);
        setWikiVisible(false);
      } else if (data.type === 'WIKILINK_TRIGGER') {
        wikiManualRef.current = false;
        setWikiQuery(data.query || '');
        setWikiVisible(true);
        setSlashVisible(false);
        setMentionVisible(false);
      } else if (data.type === 'WIKILINK_CLICK') {
        if (onWikiLinkPress) {
          onWikiLinkPress({ title: data.title, pageId: data.pageId });
        } else {
          Alert.alert('Internal Note', `Linked page: ${data.title}`);
        }
      } else if (data.type === 'MENTION_CLICK') {
        if (onMentionPress) {
          onMentionPress({ id: data.id, label: data.label });
        } else {
          Alert.alert('Member Mention', `@${data.label || data.id}`);
        }
      } else if (data.type === 'OPEN_URL' && data.url) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(data.url, '_blank', 'noopener,noreferrer');
        } else {
          Linking.openURL(data.url).catch(() => {});
        }
      } else if (data.type === 'CLOSE_TRIGGERS') {
        setSlashVisible(false);
        if (!mentionManualRef.current) {
          setMentionVisible(false);
        }
        if (!wikiManualRef.current) {
          setWikiVisible(false);
        }
      }
    },
    [onMentionPress, onStatsChange, onWikiLinkPress]
  );

  // Handle messages from Mobile WebView
  const handleWebViewMessage = (event: any) => {
    try {
      const data =
        typeof event.nativeEvent?.data === 'string'
          ? JSON.parse(event.nativeEvent.data)
          : event.nativeEvent?.data;
      processEditorData(data);
    } catch (_) {}
  };

  // Handle messages from Web iframe
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleWebMsg = (e: MessageEvent) => {
        try {
          const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
          processEditorData(data);
        } catch (_) {}
      };
      window.addEventListener('message', handleWebMsg);
      return () => window.removeEventListener('message', handleWebMsg);
    }
  }, [processEditorData]);

  // Execute slash action atomically inside TipTap
  const executeSlashAction = useCallback(
    (actionId: string) => {
      setSlashVisible(false);
      editor.injectJS?.(`
        if (window.tiptapExecSlashAction) {
          window.tiptapExecSlashAction(${JSON.stringify(actionId)});
        }
        true;
      `);
    },
    [editor]
  );

  // Delete '/' trigger synchronously before opening Bookmark/YouTube modals
  const deleteSlashAndOpenModal = useCallback(
    (openModal: () => void) => {
      setSlashVisible(false);
      editor.injectJS?.(`
        if (window.tiptapDeleteTrigger) {
          window.tiptapDeleteTrigger('/');
        }
        true;
      `);
      openModal();
    },
    [editor]
  );

  const handleCloseYoutubeModal = () => {
    setVideoUrl('');
    setVideoTitle('');
    setVideoModalVisible(false);
  };

  const handleInsertYoutube = () => {
    const cleanUrl = videoUrl.trim();
    if (!cleanUrl) return;
    const cleanTitle = videoTitle.trim();
    editor.injectJS?.(`
      if (window.tiptapInsertYoutube) {
        window.tiptapInsertYoutube(${JSON.stringify(cleanUrl)}, ${JSON.stringify(cleanTitle)});
      }
      true;
    `);
    handleCloseYoutubeModal();
  };

  const handleInsertCodeBlock = useCallback(
    (lang: string = 'typescript') => {
      editor.injectJS?.(`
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

  const handleSelectMention = (item: MentionItem) => {
    editor.injectJS?.(`
      if (window.tiptapInsertMention) {
        window.tiptapInsertMention(${JSON.stringify({ id: item.id, name: item.name })});
      }
      true;
    `);
    mentionManualRef.current = false;
    setMentionVisible(false);
  };

  const handleSelectWikiLink = (item: WikiLinkItem) => {
    editor.injectJS?.(`
      if (window.tiptapInsertWikiLink) {
        window.tiptapInsertWikiLink(${JSON.stringify(item.title)}, ${JSON.stringify(item.pageId)});
      }
      true;
    `);
    wikiManualRef.current = false;
    setWikiVisible(false);
  };

  // Heading sub-toolbar items (Aa): H1, H2, H3
  const lekhaHeadingItems: ToolbarItem[] = useMemo(
    () => [
      {
        onPress: ({ setToolbarContext }) => () => setToolbarContext(ToolbarContext.Main),
        active: () => false,
        disabled: () => false,
        image: () => Images.close,
        label: 'Close headings',
      },
      ...([1, 2, 3] as const).map(
        (level): ToolbarItem => ({
          onPress: ({ editor: ed }) => () => ed.toggleHeading(level),
          active: ({ editorState }) => editorState.headingLevel === level,
          disabled: ({ editorState }) => !editorState.canToggleHeading,
          image: () => Images[`h${level}`],
          label: `Heading ${level}`,
        })
      ),
    ],
    []
  );

  // Unified Single-Row Toolbar Items (shared across Web & Mobile)
  const lekhaToolbarItems: ToolbarItem[] = useMemo(
    () => [
      {
        onPress: ({ editor: ed }) => () => ed.undo(),
        active: () => false,
        disabled: ({ editorState }) => !editorState.canUndo,
        image: () => Images.undo,
        label: 'Undo',
      },
      {
        onPress: ({ editor: ed }) => () => ed.redo(),
        active: () => false,
        disabled: ({ editorState }) => !editorState.canRedo,
        image: () => Images.redo,
        label: 'Redo',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleBold(),
        active: ({ editorState }) => editorState.isBoldActive,
        disabled: ({ editorState }) => !editorState.canToggleBold,
        image: () => Images.bold,
        label: 'Bold',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleItalic(),
        active: ({ editorState }) => editorState.isItalicActive,
        disabled: ({ editorState }) => !editorState.canToggleItalic,
        image: () => Images.italic,
        label: 'Italic',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleUnderline(),
        active: ({ editorState }) => editorState.isUnderlineActive,
        disabled: ({ editorState }) => !editorState.canToggleUnderline,
        image: () => Images.underline,
        label: 'Underline',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleCode(),
        active: ({ editorState }) => editorState.isCodeActive,
        disabled: ({ editorState }) => !editorState.canToggleCode,
        image: () => Images.code,
        label: 'Inline Code',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleTaskList(),
        active: ({ editorState }) => editorState.isTaskListActive,
        disabled: ({ editorState }) => !editorState.canToggleTaskList,
        image: () => Images.checkList,
        label: 'Checkbox',
      },
      {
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
        label: 'Link',
      },
      {
        onPress: ({ setToolbarContext }) => () => setToolbarContext(ToolbarContext.Heading),
        active: () => false,
        disabled: ({ editorState }) => !editorState.canToggleHeading,
        image: () => Images.Aa,
        label: 'Heading',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleStrike(),
        active: ({ editorState }) => editorState.isStrikeActive,
        disabled: ({ editorState }) => !editorState.canToggleStrike,
        image: () => Images.strikethrough,
        label: 'Strikethrough',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleBulletList(),
        active: ({ editorState }) => editorState.isBulletListActive,
        disabled: ({ editorState }) => !editorState.canToggleBulletList,
        image: () => Images.bulletList,
        label: 'Bullet List',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleOrderedList(),
        active: ({ editorState }) => editorState.isOrderedListActive,
        disabled: ({ editorState }) => !editorState.canToggleOrderedList,
        image: () => Images.orderedList,
        label: 'Ordered List',
      },
      {
        onPress: ({ editor: ed }) => () => ed.toggleBlockquote(),
        active: ({ editorState }) => editorState.isBlockquoteActive,
        disabled: ({ editorState }) => !editorState.canToggleBlockquote,
        image: () => Images.quote,
        label: 'Quote',
      },
      {
        onPress: ({ editor: ed, editorState }) => () =>
          editorState.canSink ? ed.sink() : ed.sinkTaskListItem(),
        active: () => false,
        disabled: ({ editorState }) => !editorState.canSink && !editorState.canSinkTaskListItem,
        image: () => Images.indent,
        label: 'Indent',
      },
      {
        onPress: ({ editor: ed, editorState }) => () =>
          editorState.canLift ? ed.lift() : ed.liftTaskListItem(),
        active: () => false,
        disabled: ({ editorState }) => !editorState.canLift && !editorState.canLiftTaskListItem,
        image: () => Images.outdent,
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
        onPress: () => () => {
          mentionManualRef.current = true;
          setMentionQuery('');
          setMentionVisible(true);
        },
        active: () => false,
        disabled: () => false,
        image: () => ICON_MENTION,
        label: 'Mention',
      },
      {
        onPress: () => () => {
          wikiManualRef.current = true;
          setWikiQuery('');
          setWikiVisible(true);
        },
        active: () => false,
        disabled: () => false,
        image: () => ICON_WIKILINK,
        label: 'Internal Note Link',
      },
    ],
    [handleInsertCodeBlock, handleInsertCallout, handleInsertToggle]
  );

  // Slash Menu Items (Web only)
  const SLASH_ITEMS: (SlashItem & { action: () => void })[] = [
    {
      id: 'h1',
      label: 'Heading 1',
      description: 'Large section heading',
      category: 'Basic',
      badge: 'H1',
      shortcut: '#',
      action: () => executeSlashAction('h1'),
    },
    {
      id: 'h2',
      label: 'Heading 2',
      description: 'Medium sub-section heading',
      category: 'Basic',
      badge: 'H2',
      shortcut: '##',
      action: () => executeSlashAction('h2'),
    },
    {
      id: 'h3',
      label: 'Heading 3',
      description: 'Small group heading',
      category: 'Basic',
      badge: 'H3',
      shortcut: '###',
      action: () => executeSlashAction('h3'),
    },
    {
      id: 'bullet',
      label: 'Bullet List',
      description: 'Unordered point list',
      category: 'Structure',
      badge: '•',
      shortcut: '-',
      action: () => executeSlashAction('bullet'),
    },
    {
      id: 'ordered',
      label: 'Numbered List',
      description: 'Sequential ordered list',
      category: 'Structure',
      badge: '1.',
      shortcut: '1.',
      action: () => executeSlashAction('ordered'),
    },
    {
      id: 'task',
      label: 'To-do Task List',
      description: 'Interactive checklist',
      category: 'Structure',
      badge: '✓',
      badgeColor: '#10b981',
      shortcut: '[]',
      action: () => executeSlashAction('task'),
    },
    {
      id: 'quote',
      label: 'Quote Block',
      description: 'Indented quotation callout',
      category: 'Structure',
      badge: '“ ”',
      shortcut: '>',
      action: () => executeSlashAction('quote'),
    },
    {
      id: 'code',
      label: 'Code Block',
      description: 'Syntax-highlighted code snippet',
      category: 'Blocks',
      badge: '</>',
      badgeColor: '#8b5cf6',
      shortcut: '```',
      action: () => executeSlashAction('code'),
    },
    {
      id: 'callout',
      label: 'Callout Box',
      description: 'Highlighted note card',
      category: 'Blocks',
      badge: 'i',
      badgeColor: '#0284c7',
      action: () => executeSlashAction('callout'),
    },
    {
      id: 'toggle',
      label: 'Toggle Section',
      description: 'Collapsible accordion for long text',
      category: 'Blocks',
      badge: '>',
      badgeColor: '#6366f1',
      action: () => executeSlashAction('toggle'),
    },
    {
      id: 'bookmark',
      label: 'Web Bookmark',
      description: 'Embed a web link card',
      category: 'Media',
      badge: 'URL',
      badgeColor: '#6366f1',
      action: () => deleteSlashAndOpenModal(() => setBookmarkModalVisible(true)),
    },
    {
      id: 'youtube',
      label: 'YouTube Embed',
      description: 'Embed a YouTube video',
      category: 'Media',
      badge: 'VID',
      badgeColor: '#ef4444',
      action: () => deleteSlashAndOpenModal(() => setVideoModalVisible(true)),
    },
  ];

  const filteredSlashItems = SLASH_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(slashQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(slashQuery.toLowerCase()) ||
      (item.shortcut && item.shortcut.includes(slashQuery))
  );

  const filteredMentions = mentions.filter(
    (m) =>
      m.name.toLowerCase().includes(mentionQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  const filteredWikiLinks = wikiLinks.filter(
    (w) =>
      w.title.toLowerCase().includes(wikiQuery.toLowerCase()) ||
      w.category.toLowerCase().includes(wikiQuery.toLowerCase())
  );

  return (
    <View style={[styles.container, { backgroundColor: bgColor }]}>
      {showStatsBar && (
        <View style={[styles.statsBar, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
          <View style={styles.statsLeft}>
            <Text style={[styles.statsLabel, { color: subtextColor }]}>
              {stats.words} words • {stats.chars} characters
            </Text>
          </View>
        </View>
      )}

      <EditorKeyboardAvoidingView style={styles.keyboardAvoiding}>
        <View style={styles.editorContainer}>
          <RichText
            editor={editor}
            style={[styles.richText, { backgroundColor: bgColor }]}
            onMessage={handleWebViewMessage}
            exclusivelyUseCustomOnMessage={false}
          />
        </View>

        <View style={[styles.toolbarRow, { backgroundColor: cardBg, borderTopColor: borderColor }]}>
          <Toolbar
            editor={editor}
            hidden={false}
            items={lekhaToolbarItems}
            headingItems={lekhaHeadingItems}
          />
        </View>
      </EditorKeyboardAvoidingView>

      {/* Slash Command Dropdown Menu (/ - Web only) */}
      {!isMobile && (
        <Modal visible={slashVisible} transparent animationType="fade" onRequestClose={() => setSlashVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor }]}>
              <View style={[styles.modalHeader, { borderBottomColor: borderColor }]}>
                <View style={styles.modalHeaderLeft}>
                  <BlockBadge badge="/" color={isDark ? '#f4f4f5' : '#09090b'} isDark={isDark} />
                  <Text style={[styles.modalTitle, { color: textColor }]}>Insert Block</Text>
                </View>
                <ModalCloseButton onPress={() => setSlashVisible(false)} isDark={isDark} />
              </View>

              <FlatList
                data={filteredSlashItems}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 340 }}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.menuItem, { borderBottomColor: borderColor }]}
                    onPress={item.action}
                  >
                    <View style={styles.menuItemLeft}>
                      <BlockBadge badge={item.badge} color={item.badgeColor} isDark={isDark} />
                      <View style={styles.menuItemTextCol}>
                        <Text style={[styles.menuItemLabel, { color: textColor }]}>{item.label}</Text>
                        <Text style={[styles.menuItemDesc, { color: subtextColor }]}>{item.description}</Text>
                      </View>
                    </View>
                    {item.shortcut && (
                      <View style={[styles.shortcutBadge, { backgroundColor: isDark ? '#27272a' : '#f1f5f9' }]}>
                        <Text style={[styles.shortcutText, { color: subtextColor }]}>{item.shortcut}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}
              />
            </View>
          </View>
        </Modal>
      )}

      {/* Mention Menu Modal (@) */}
      <Modal
        visible={mentionVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          mentionManualRef.current = false;
          setMentionVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderColor }]}>
              <View style={styles.modalHeaderLeft}>
                <BlockBadge badge="@" color="#f43f5e" isDark={isDark} />
                <Text style={[styles.modalTitle, { color: textColor }]}>Mention Member</Text>
              </View>
              <ModalCloseButton
                onPress={() => {
                  mentionManualRef.current = false;
                  setMentionVisible(false);
                }}
                isDark={isDark}
              />
            </View>

            <FlatList
              data={filteredMentions}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 280 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.menuItem, { borderBottomColor: borderColor }]}
                  onPress={() => handleSelectMention(item)}
                >
                  <View style={styles.menuItemLeft}>
                    <View style={[styles.avatarCircle, { backgroundColor: '#f43f5e' }]}>
                      <Text style={styles.avatarInitials}>{item.initials}</Text>
                    </View>
                    <View style={styles.menuItemTextCol}>
                      <Text style={[styles.menuItemLabel, { color: textColor }]}>{item.name}</Text>
                      <Text style={[styles.menuItemDesc, { color: subtextColor }]}>{item.role}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* WikiLink Menu Modal ([[) */}
      <Modal
        visible={wikiVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          wikiManualRef.current = false;
          setWikiVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderColor }]}>
              <View style={styles.modalHeaderLeft}>
                <BlockBadge badge="#" color="#6366f1" isDark={isDark} />
                <Text style={[styles.modalTitle, { color: textColor }]}>Link Note / Page</Text>
              </View>
              <ModalCloseButton
                onPress={() => {
                  wikiManualRef.current = false;
                  setWikiVisible(false);
                }}
                isDark={isDark}
              />
            </View>

            <FlatList
              data={filteredWikiLinks}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 280 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.menuItem, { borderBottomColor: borderColor }]}
                  onPress={() => handleSelectWikiLink(item)}
                >
                  <View style={styles.menuItemLeft}>
                    <BlockBadge badge="#" color="#6366f1" isDark={isDark} />
                    <View style={styles.menuItemTextCol}>
                      <Text style={[styles.menuItemLabel, { color: textColor }]}>{item.title}</Text>
                      <Text style={[styles.menuItemDesc, { color: subtextColor }]}>{item.category}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* YouTube URL Modal */}
      <Modal visible={videoModalVisible} transparent animationType="fade" onRequestClose={handleCloseYoutubeModal}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
            <View style={styles.inputModalHeader}>
              <Text style={[styles.inputModalTitle, { color: textColor }]}>Embed YouTube Video</Text>
              <ModalCloseButton onPress={handleCloseYoutubeModal} isDark={isDark} />
            </View>
            <TextInput
              style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]}
              placeholder="https://www.youtube.com/watch?v=..."
              placeholderTextColor={subtextColor}
              value={videoUrl}
              onChangeText={setVideoUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextInput
              style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]}
              placeholder="Video Title (Optional)"
              placeholderTextColor={subtextColor}
              value={videoTitle}
              onChangeText={setVideoTitle}
            />
            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseYoutubeModal}>
                <Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: '#ef4444' }]} onPress={handleInsertYoutube}>
                <Text style={styles.modalButtonPrimaryText}>Embed</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bookmark URL Modal */}
      <Modal visible={bookmarkModalVisible} transparent animationType="fade" onRequestClose={handleCloseBookmarkModal}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.inputModalCard, { backgroundColor: cardBg, borderColor }]}>
            <View style={styles.inputModalHeader}>
              <Text style={[styles.inputModalTitle, { color: textColor }]}>Insert Web Bookmark</Text>
              <ModalCloseButton onPress={handleCloseBookmarkModal} isDark={isDark} />
            </View>
            <TextInput
              style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]}
              placeholder="https://example.com"
              placeholderTextColor={subtextColor}
              value={bookmarkUrl}
              onChangeText={setBookmarkUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextInput
              style={[styles.modalTextInput, { backgroundColor: isDark ? '#27272a' : '#f8fafc', color: textColor, borderColor }]}
              placeholder="Title (Optional)"
              placeholderTextColor={subtextColor}
              value={bookmarkTitle}
              onChangeText={setBookmarkTitle}
            />
            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={[styles.modalButton, { borderColor }]} onPress={handleCloseBookmarkModal}>
                <Text style={[styles.modalButtonText, { color: subtextColor }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: activeColor }]} onPress={handleInsertBookmark}>
                <Text style={styles.modalButtonPrimaryText}>Insert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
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
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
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
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  menuItemTextCol: {
    flex: 1,
  },
  menuItemLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  menuItemDesc: {
    fontSize: 11.5,
    marginTop: 2,
  },
  shortcutBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  shortcutText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  avatarCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  badgeContainer: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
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
