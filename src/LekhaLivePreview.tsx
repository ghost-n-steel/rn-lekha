import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { generateEditorHtml } from './editorHtml';
import { markdownToHtml } from './markdown';
import { useLekhaTheme } from './theme';
import { ThemeMode } from './types';

export interface LekhaLivePreviewProps {
  /** HTML content to render */
  html?: string;
  /** Markdown content to render (automatically parsed to HTML) */
  markdown?: string;
  /** Theme mode ('light', 'dark', or 'auto'). Defaults to 'light'. */
  theme?: ThemeMode;
  /** Custom CSS string to inject into the preview */
  customCss?: string;
  /** Custom wrapper style */
  style?: StyleProp<ViewStyle>;
}

export const LekhaLivePreview: React.FC<LekhaLivePreviewProps> = ({
  html,
  markdown,
  theme = 'light',
  customCss = '',
  style,
}: LekhaLivePreviewProps) => {
  const { colors } = useLekhaTheme(theme);
  const content = html !== undefined ? html : markdown ? markdownToHtml(markdown) : '';
  const previewHtml = generateEditorHtml(content, '', customCss, true, colors);
  const WebViewComponent = WebView as any;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }, style]}>
      <WebViewComponent
        originWhitelist={['*']}
        source={{ html: previewHtml }}
        style={[styles.webview, { backgroundColor: colors.background }]}
        scrollEnabled={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
});
