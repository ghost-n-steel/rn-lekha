import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  FlatList,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { generateEditorHtml } from './editorHtml';
import { htmlToMarkdown, markdownToHtml } from './markdown';
import { useLekhaTheme } from './theme';
import {
  FormatCommand,
  LekhaEditorProps,
  LekhaEditorRef,
  SlashCommandEvent,
  SlashCommandItem,
} from './types';

const DEFAULT_SLASH_ITEMS: SlashCommandItem[] = [
  { id: 'h1', label: 'Heading 1', description: 'Large section heading', icon: 'H1', command: 'h1' },
  { id: 'h2', label: 'Heading 2', description: 'Medium section heading', icon: 'H2', command: 'h2' },
  { id: 'h3', label: 'Heading 3', description: 'Small section heading', icon: 'H3', command: 'h3' },
  { id: 'task', label: 'To-do List', description: 'Track tasks with checkboxes', icon: '☑', command: 'task' },
  { id: 'ul', label: 'Bullet List', description: 'Create a bulleted list', icon: '•', command: 'ul' },
  { id: 'ol', label: 'Numbered List', description: 'Create a numbered list', icon: '1.', command: 'ol' },
  { id: 'blockquote', label: 'Quote', description: 'Capture a quote or callout', icon: '”', command: 'blockquote' },
  { id: 'code', label: 'Code Block', description: 'Code snippet with copy button', icon: '</>', command: 'code' },
  { id: 'hr', label: 'Divider', description: 'Visual horizontal divider', icon: '―', command: 'hr' },
];

export const LekhaEditor = forwardRef<LekhaEditorRef, LekhaEditorProps>(
  (
    {
      initialContent = '',
      initialMarkdown,
      placeholder = 'Start typing...',
      onChangeHtml,
      onChangeMarkdown,
      onStatsChange,
      onActiveCommandsChange,
      onFocus,
      onBlur,
      enableSlashCommands = true,
      onSlashCommand,
      theme = 'light',
      customCss = '',
      style,
      readOnly = false,
      preview = false,
    }: LekhaEditorProps,
    ref: React.Ref<LekhaEditorRef>
  ) => {
    const webViewRef = useRef<any>(null);
    const { colors, isDark } = useLekhaTheme(theme);
    const activeCommandsRef = useRef<FormatCommand[]>([]);
    const subscribersRef = useRef<Set<(commands: FormatCommand[]) => void>>(new Set());
    const focusSubscribersRef = useRef<Set<(focused: boolean) => void>>(new Set());
    const keyboardSubscribersRef = useRef<Set<(visible: boolean, height: number) => void>>(new Set());

    const notifyKeyboardChange = (visible: boolean, height: number) => {
      keyboardSubscribersRef.current.forEach((fn) => {
        try { fn(visible, height); } catch (e) {}
      });
    };

    const notifyFocusChange = (focused: boolean) => {
      focusSubscribersRef.current.forEach((fn) => {
        try { fn(focused); } catch (e) {}
      });
    };

    const effectiveInitialContent = initialMarkdown
      ? markdownToHtml(initialMarkdown)
      : initialContent;

    const currentHtmlRef = useRef<string>(effectiveInitialContent);
    const currentTextRef = useRef<string>('');

    // Slash command state
    const [slashEvent, setSlashEvent] = useState<SlashCommandEvent | null>(null);
    const [containerLayout, setContainerLayout] = useState<{ width: number; height: number }>({
      width: 0,
      height: 0,
    });

    const updateActiveCommands = (commands: FormatCommand[]) => {
      activeCommandsRef.current = commands;
      subscribersRef.current.forEach((listener) => {
        try {
          listener(commands);
        } catch (e) {
          // ignore listener errors
        }
      });
      if (onActiveCommandsChange) {
        onActiveCommandsChange(commands);
      }
    };

    useImperativeHandle(ref, () => ({
      focus: () => {
        webViewRef.current?.injectJavaScript(`document.getElementById('editor').focus(); true;`);
      },
      blur: () => {
        webViewRef.current?.injectJavaScript(`document.getElementById('editor').blur(); true;`);
      },
      format: (cmd: FormatCommand, val?: string) => {
        if (cmd === 'undo') {
          webViewRef.current?.injectJavaScript(`window.undoDoc(); true;`);
        } else if (cmd === 'redo') {
          webViewRef.current?.injectJavaScript(`window.redoDoc(); true;`);
        } else if (cmd === 'blockquote') {
          webViewRef.current?.injectJavaScript(`window.insertBlockquote(); true;`);
        } else if (cmd === 'code') {
          webViewRef.current?.injectJavaScript(`window.insertCodeBlock('js', ''); true;`);
        } else if (cmd === 'hr') {
          webViewRef.current?.injectJavaScript(`window.insertHorizontalRule(); true;`);
        } else if (cmd === 'task') {
          webViewRef.current?.injectJavaScript(`window.insertTaskItem(); true;`);
        } else if (cmd === 'alignLeft' || cmd === 'alignCenter' || cmd === 'alignRight') {
          const align = cmd === 'alignCenter' ? 'center' : cmd === 'alignRight' ? 'right' : 'left';
          webViewRef.current?.injectJavaScript(`window.setAlignment('${align}'); true;`);
        } else if (cmd === 'h1' || cmd === 'h2' || cmd === 'h3' || cmd === 'p') {
          webViewRef.current?.injectJavaScript(`window.formatDoc('formatBlock', '<${cmd}>'); true;`);
        } else if (cmd === 'ul') {
          webViewRef.current?.injectJavaScript(`window.formatDoc('insertUnorderedList'); true;`);
        } else if (cmd === 'ol') {
          webViewRef.current?.injectJavaScript(`window.formatDoc('insertOrderedList'); true;`);
        } else if (cmd === 'link') {
          if (val) {
            webViewRef.current?.injectJavaScript(
              `window.insertLink(${JSON.stringify(val)}, ''); true;`
            );
          }
        } else if (cmd === 'image') {
          if (val) {
            webViewRef.current?.injectJavaScript(
              `window.insertImage(${JSON.stringify(val)}, ''); true;`
            );
          }
        } else {
          webViewRef.current?.injectJavaScript(`window.formatDoc('${cmd}', '${val || ''}'); true;`);
        }
      },
      insertLink: (url: string, text?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertLink(${JSON.stringify(url)}, ${JSON.stringify(text || '')}); true;`
        );
      },
      insertImage: (url: string, alt?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertImage(${JSON.stringify(url)}, ${JSON.stringify(alt || '')}); true;`
        );
      },
      insertHorizontalRule: () => {
        webViewRef.current?.injectJavaScript(`window.insertHorizontalRule(); true;`);
      },
      setAlignment: (alignment: 'left' | 'center' | 'right') => {
        webViewRef.current?.injectJavaScript(
          `window.setAlignment(${JSON.stringify(alignment)}); true;`
        );
      },
      setColor: (color: string) => {
        webViewRef.current?.injectJavaScript(
          `window.setTextColor(${JSON.stringify(color)}); true;`
        );
      },
      setHighlight: (color: string) => {
        webViewRef.current?.injectJavaScript(
          `window.setTextHighlight(${JSON.stringify(color)}); true;`
        );
      },
      insertTaskItem: (text?: string, checked?: boolean) => {
        webViewRef.current?.injectJavaScript(
          `window.insertTaskItem(${JSON.stringify(text || '')}, ${!!checked}); true;`
        );
      },
      insertCodeBlock: (lang?: string, code?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertCodeBlock(${JSON.stringify(lang || 'js')}, ${JSON.stringify(code || '')}); true;`
        );
      },
      insertSlashCommand: (command: FormatCommand | string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertSlashCommand(${JSON.stringify(command)}); true;`
        );
      },
      setContent: (html: string) => {
        currentHtmlRef.current = html;
        webViewRef.current?.injectJavaScript(
          `window.setEditorContent(${JSON.stringify(html)}); true;`
        );
        if (onChangeHtml) {
          onChangeHtml(html);
        }
        if (onChangeMarkdown) {
          onChangeMarkdown(htmlToMarkdown(html));
        }
      },
      clear: () => {
        currentHtmlRef.current = '';
        currentTextRef.current = '';
        webViewRef.current?.injectJavaScript(`if (window.clearEditor) { window.clearEditor(); } else { window.setEditorContent(''); } true;`);
        if (onChangeHtml) {
          onChangeHtml('');
        }
        if (onChangeMarkdown) {
          onChangeMarkdown('');
        }
      },
      undo: () => {
        webViewRef.current?.injectJavaScript(`window.undoDoc(); true;`);
      },
      redo: () => {
        webViewRef.current?.injectJavaScript(`window.redoDoc(); true;`);
      },
      getHtml: async () => currentHtmlRef.current,
      getText: async () => currentTextRef.current,
      getMarkdown: async () => htmlToMarkdown(currentHtmlRef.current),
      setMarkdown: (markdown: string) => {
        const html = markdownToHtml(markdown);
        currentHtmlRef.current = html;
        webViewRef.current?.injectJavaScript(
          `window.setEditorContent(${JSON.stringify(html)}); true;`
        );
        if (onChangeHtml) {
          onChangeHtml(html);
        }
        if (onChangeMarkdown) {
          onChangeMarkdown(markdown);
        }
      },
      getActiveCommands: () => activeCommandsRef.current,
      subscribeKeyboard: (listener: (visible: boolean, height: number) => void) => {
        keyboardSubscribersRef.current.add(listener);
        return () => {
          keyboardSubscribersRef.current.delete(listener);
        };
      },
      subscribeFocus: (listener: (focused: boolean) => void) => {
        focusSubscribersRef.current.add(listener);
        return () => {
          focusSubscribersRef.current.delete(listener);
        };
      },
      subscribeActiveCommands: (listener: (commands: FormatCommand[]) => void) => {
        subscribersRef.current.add(listener);
        listener(activeCommandsRef.current);
        return () => {
          subscribersRef.current.delete(listener);
        };
      },
    }));

    // Dynamic theme update without full WebView reload
    useEffect(() => {
      webViewRef.current?.injectJavaScript(
        `if (window.updateThemeColors) { window.updateThemeColors(${JSON.stringify(colors)}); } true;`
      );
    }, [colors]);

    const handleMessage = (event: any) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === 'EDITOR_FOCUS') {
          notifyFocusChange(true);
          if (onFocus) onFocus();
        } else if (data.type === 'EDITOR_BLUR') {
          notifyFocusChange(false);
          if (onBlur) onBlur();
        } else if (data.type === 'KEYBOARD_CHANGE') {
          notifyFocusChange(!!data.visible);
        } else if (data.type === 'ACTIVE_COMMANDS_CHANGE' && Array.isArray(data.commands)) {
          updateActiveCommands(data.commands);
        } else if (data.type === 'SLASH_COMMAND') {
          if (enableSlashCommands) {
            setSlashEvent(data);
          }
          if (onSlashCommand) {
            onSlashCommand(data);
          }
        } else if (data.type === 'CONTENT_CHANGE') {
          if (Array.isArray(data.commands)) {
            updateActiveCommands(data.commands);
          }
          if (data.html !== undefined) {
            currentHtmlRef.current = data.html;
            if (onChangeHtml) {
              onChangeHtml(data.html);
            }
            if (onChangeMarkdown) {
              onChangeMarkdown(htmlToMarkdown(data.html));
            }
          }
          if (data.text !== undefined) {
            currentTextRef.current = data.text;
          }
          if (data.stats && onStatsChange) {
            onStatsChange(data.stats);
          }
        }
      } catch (e) {
        // Ignore parse error
      }
    };

    const handleSelectSlashItem = (item: SlashCommandItem) => {
      webViewRef.current?.injectJavaScript(
        `window.insertSlashCommand(${JSON.stringify(item.command)}); true;`
      );
      setSlashEvent({ active: false });
    };

    const isEffectiveReadOnly = readOnly || preview;
    const initialHtmlRef = useRef<string | null>(null);
    if (!initialHtmlRef.current) {
      initialHtmlRef.current = generateEditorHtml(
        effectiveInitialContent,
        placeholder,
        customCss,
        isEffectiveReadOnly,
        colors
      );
    }
    const html = initialHtmlRef.current;
    const WebViewComponent = WebView as any;

    const filteredSlashItems = slashEvent?.active
      ? DEFAULT_SLASH_ITEMS.filter((item) => {
          const q = (slashEvent.query || '').toLowerCase().trim();
          if (!q) return true;
          return (
            item.label.toLowerCase().includes(q) ||
            item.id.toLowerCase().includes(q) ||
            (item.description && item.description.toLowerCase().includes(q))
          );
        })
      : [];

    const overlayTop = slashEvent?.rect
      ? Math.min(
          Math.max(12, slashEvent.rect.bottom + 6),
          Math.max(12, (containerLayout.height || 300) - 220)
        )
      : 50;

    const overlayLeft = slashEvent?.rect
      ? Math.min(
          Math.max(12, slashEvent.rect.left),
          Math.max(12, (containerLayout.width || 300) - 260)
        )
      : 16;

    return (
      <View
        style={[styles.container, { backgroundColor: colors.background }, style]}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          setContainerLayout({ width, height });
        }}
      >
        <WebViewComponent
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html }}
          hideKeyboardAccessoryView={false}
          keyboardDisplayRequiresUserAction={false}
          style={[styles.webview, { backgroundColor: colors.background }]}
          onMessage={handleMessage}
        />

        {/* Floating Slash Command Menu Overlay */}
        {enableSlashCommands && slashEvent?.active && filteredSlashItems.length > 0 && (
          <View
            style={[
              styles.slashMenuContainer,
              {
                top: overlayTop,
                left: overlayLeft,
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderColor: colors.border,
                shadowColor: isDark ? '#000' : '#64748b',
              },
            ]}
          >
            <View style={styles.slashMenuHeader}>
              <Text style={[styles.slashMenuHeaderText, { color: colors.placeholder }]}>
                BLOCKS {slashEvent.query ? `(${slashEvent.query})` : ''}
              </Text>
            </View>
            <FlatList
              data={filteredSlashItems}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              style={styles.slashMenuList}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.slashMenuItem, { borderBottomColor: colors.divider }]}
                  onPress={() => handleSelectSlashItem(item)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.slashMenuIconBadge,
                      {
                        backgroundColor: colors.badgeBg,
                        borderColor: colors.badgeBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.slashMenuIconText, { color: colors.badgeText }]}>
                      {item.icon}
                    </Text>
                  </View>
                  <View style={styles.slashMenuItemContent}>
                    <Text style={[styles.slashMenuItemLabel, { color: colors.text }]}>
                      {item.label}
                    </Text>
                    {item.description && (
                      <Text
                        style={[styles.slashMenuItemDesc, { color: colors.placeholder }]}
                        numberOfLines={1}
                      >
                        {item.description}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        )}
      </View>
    );
  }
);

LekhaEditor.displayName = 'LekhaEditor';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
  },
  slashMenuContainer: {
    position: 'absolute',
    width: 250,
    maxHeight: 220,
    borderRadius: 10,
    borderWidth: 1,
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    overflow: 'hidden',
    zIndex: 9999,
  },
  slashMenuHeader: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150, 150, 150, 0.2)',
  },
  slashMenuHeaderText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  slashMenuList: {
    maxHeight: 180,
  },
  slashMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  slashMenuIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  slashMenuIconText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slashMenuItemContent: {
    flex: 1,
  },
  slashMenuItemLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  slashMenuItemDesc: {
    fontSize: 11,
    marginTop: 2,
  },
});
