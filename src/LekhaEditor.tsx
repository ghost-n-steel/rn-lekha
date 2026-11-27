import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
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

export const DEFAULT_SLASH_ITEMS: SlashCommandItem[] = [
  { id: 'p', label: 'Text', description: 'Plain body text paragraph', icon: '¶', command: 'p' },
  { id: 'h1', label: 'Heading 1', description: 'Large section heading', icon: 'H1', command: 'h1' },
  { id: 'h2', label: 'Heading 2', description: 'Medium section heading', icon: 'H2', command: 'h2' },
  { id: 'h3', label: 'Heading 3', description: 'Small section heading', icon: 'H3', command: 'h3' },
  { id: 'task', label: 'To-do List', description: 'Track tasks with checkboxes', icon: '☑', command: 'task' },
  { id: 'ul', label: 'Bullet List', description: 'Create a bulleted list', icon: '•', command: 'ul' },
  { id: 'ol', label: 'Numbered List', description: 'Create a numbered list', icon: '1.', command: 'ol' },
  { id: 'blockquote', label: 'Quote', description: 'Capture a quote or citation', icon: '”', command: 'blockquote' },
  { id: 'code', label: 'Code Block', description: 'Code block with language select & copy', icon: '</>', command: 'code' },
  { id: 'callout', label: 'Callout', description: 'Notion-style highlight callout block', icon: '💡', command: 'callout' },
  { id: 'bookmark', label: 'Web Bookmark', description: 'Rich web link preview card', icon: '🔗', command: 'bookmark' },
  { id: 'video', label: 'Video Embed', description: 'Embed responsive YouTube player', icon: '▶', command: 'video' },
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
    const { colors } = useLekhaTheme(theme);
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
          webViewRef.current?.injectJavaScript(`window.insertCodeBlock('javascript', ''); true;`);
        } else if (cmd === 'callout') {
          webViewRef.current?.injectJavaScript(`window.insertCallout(${JSON.stringify(val || '')}); true;`);
        } else if (cmd === 'bookmark') {
          webViewRef.current?.injectJavaScript(`window.insertBookmark(${JSON.stringify(val || '')}); true;`);
        } else if (cmd === 'video') {
          webViewRef.current?.injectJavaScript(`window.insertVideo(${JSON.stringify(val || '')}); true;`);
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
          `window.insertCodeBlock(${JSON.stringify(lang || 'javascript')}, ${JSON.stringify(code || '')}); true;`
        );
      },
      insertCallout: (text?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertCallout(${JSON.stringify(text || '')}); true;`
        );
      },
      insertBookmark: (url?: string, title?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertBookmark(${JSON.stringify(url || '')}, ${JSON.stringify(title || '')}); true;`
        );
      },
      insertVideo: (url?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertVideo(${JSON.stringify(url || '')}); true;`
        );
      },
      insertSlashCommand: (command: FormatCommand | string, extra?: string) => {
        webViewRef.current?.injectJavaScript(
          `window.insertSlashCommand(${JSON.stringify(command)}, ${JSON.stringify(extra || '')}); true;`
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
          notifyKeyboardChange(!!data.visible, data.height || 0);
          notifyFocusChange(!!data.visible);
        } else if (data.type === 'ACTIVE_COMMANDS_CHANGE' && Array.isArray(data.commands)) {
          updateActiveCommands(data.commands);
        } else if (data.type === 'SLASH_COMMAND') {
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

    return (
      <View
        style={[styles.container, { backgroundColor: colors.background }, style]}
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
});
