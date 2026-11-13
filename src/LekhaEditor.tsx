import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { generateEditorHtml } from './editorHtml';
import { FormatCommand, LekhaEditorProps, LekhaEditorRef } from './types';

export const LekhaEditor = forwardRef<LekhaEditorRef, LekhaEditorProps>(
  (
    {
      initialContent = '',
      placeholder = 'Start typing...',
      onChangeHtml,
      onStatsChange,
      customCss = '',
      style,
      readOnly = false,
    }: LekhaEditorProps,
    ref: React.Ref<LekhaEditorRef>
  ) => {
    const webViewRef = useRef<any>(null);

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
        } else {
          webViewRef.current?.injectJavaScript(`window.formatDoc('${cmd}', '${val || ''}'); true;`);
        }
      },
      setContent: (html: string) => {
        webViewRef.current?.injectJavaScript(
          `window.setEditorContent(${JSON.stringify(html)}); true;`
        );
      },
      clear: () => {
        webViewRef.current?.injectJavaScript(`window.setEditorContent(''); true;`);
      },
      undo: () => {
        webViewRef.current?.injectJavaScript(`window.undoDoc(); true;`);
      },
      redo: () => {
        webViewRef.current?.injectJavaScript(`window.redoDoc(); true;`);
      },
    }));

    const handleMessage = (event: any) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === 'CONTENT_CHANGE') {
          if (data.stats && onStatsChange) {
            onStatsChange(data.stats);
          }
          if (data.html !== undefined && onChangeHtml) {
            onChangeHtml(data.html);
          }
        }
      } catch (e) {
        // Ignore parse error
      }
    };

    const html = generateEditorHtml(initialContent, placeholder, customCss, readOnly);
    const WebViewComponent = WebView as any;

    return (
      <View style={[styles.container, style]}>
        <WebViewComponent
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html }}
          hideKeyboardAccessoryView={false}
          keyboardDisplayRequiresUserAction={false}
          style={styles.webview}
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
    backgroundColor: '#ffffff',
  },
  webview: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
