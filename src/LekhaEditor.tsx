import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { generateEditorHtml } from './editorHtml';
import { htmlToMarkdown, markdownToHtml } from './markdown';
import { useLekhaTheme } from './theme';
import { FormatCommand, LekhaEditorProps, LekhaEditorRef } from './types';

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
          webViewRef.current?.injectJavaScript(`window.insertCodeBlock(); true;`);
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
        webViewRef.current?.injectJavaScript(`window.setEditorContent(''); true;`);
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
        if (data.type === 'ACTIVE_COMMANDS_CHANGE' && Array.isArray(data.commands)) {
          updateActiveCommands(data.commands);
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
    const html = generateEditorHtml(
      effectiveInitialContent,
      placeholder,
      customCss,
      isEffectiveReadOnly,
      colors
    );
    const WebViewComponent = WebView as any;

    return (
      <View style={[styles.container, { backgroundColor: colors.background }, style]}>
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
  },
  webview: {
    flex: 1,
  },
});
