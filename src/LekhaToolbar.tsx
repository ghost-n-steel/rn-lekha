import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  useWindowDimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLekhaTheme } from './theme';
import { FormatCommand, LekhaToolbarProps } from './types';

const TEXT_COLORS = [
  '#000000',
  '#475569',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
];

const HIGHLIGHT_COLORS = [
  'transparent',
  '#fef08a',
  '#bbf7d0',
  '#bfdbfe',
  '#e9d5ff',
  '#fbcfe8',
  '#fed7aa',
  '#fecaca',
];

export const LekhaToolbar: React.FC<LekhaToolbarProps> = ({
  editorRef,
  style,
  actions,
  theme = 'light',
  activeCommands: activeCommandsProp,
  dockToKeyboard = false,
  onPressLink,
  onPressImage,
  onPressColor,
  onPressHighlight,
}: LekhaToolbarProps) => {
  const { colors, isDark } = useLekhaTheme(theme);
  const [activeCommands, setActiveCommands] = useState<FormatCommand[]>(activeCommandsProp || []);

  // Modal dialog states
  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');

  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');

  const [colorModalVisible, setColorModalVisible] = useState(false);
  const [highlightModalVisible, setHighlightModalVisible] = useState(false);
  const [bookmarkModalVisible, setBookmarkModalVisible] = useState(false);
  const [bookmarkUrl, setBookmarkUrl] = useState('');
  const [bookmarkTitle, setBookmarkTitle] = useState('');
  const [videoModalVisible, setVideoModalVisible] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [nativeKeyboardHeight, setNativeKeyboardHeight] = useState(0);
  const [webviewKeyboardHeight, setWebviewKeyboardHeight] = useState(0);
  const [isNativeKeyboardVisible, setIsNativeKeyboardVisible] = useState(false);
  const [isWebviewKeyboardVisible, setIsWebviewKeyboardVisible] = useState(false);
  const [isEditorFocused, setIsEditorFocused] = useState(false);
  const { height: windowHeight } = useWindowDimensions();

  useEffect(() => {
    if (!dockToKeyboard) return;
    const onShow = (e: any) => {
      setIsNativeKeyboardVisible(true);
      const h = e?.endCoordinates?.height;
      if (h && h > 0) {
        setNativeKeyboardHeight(h);
      }
    };
    const onHide = () => {
      setIsNativeKeyboardVisible(false);
      setNativeKeyboardHeight(0);
    };

    const s1 = Keyboard.addListener('keyboardWillShow', onShow);
    const s2 = Keyboard.addListener('keyboardDidShow', onShow);
    const h1 = Keyboard.addListener('keyboardWillHide', onHide);
    const h2 = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      s1.remove();
      s2.remove();
      h1.remove();
      h2.remove();
    };
  }, [dockToKeyboard]);

  useEffect(() => {
    if (!dockToKeyboard) return;
    let unsubFocus: (() => void) | undefined;
    let unsubKb: (() => void) | undefined;
    const interval = setInterval(() => {
      const editor = editorRef?.current;
      if (editor) {
        if (typeof editor.subscribeFocus === 'function' && !unsubFocus) {
          unsubFocus = editor.subscribeFocus((focused: boolean) => {
            setIsEditorFocused(focused);
          });
        }
        if (typeof (editor as any).subscribeKeyboard === 'function' && !unsubKb) {
          unsubKb = (editor as any).subscribeKeyboard((visible: boolean, height: number) => {
            setIsWebviewKeyboardVisible(visible);
            if (height > 0) setWebviewKeyboardHeight(height);
          });
        }
        if (unsubFocus && unsubKb) {
          clearInterval(interval);
        }
      }
    }, 100);
    return () => {
      clearInterval(interval);
      if (unsubFocus) unsubFocus();
      if (unsubKb) unsubKb();
    };
  }, [editorRef, dockToKeyboard]);

  useEffect(() => {
    if (activeCommandsProp !== undefined) {
      setActiveCommands(activeCommandsProp);
    }
  }, [activeCommandsProp]);

  useEffect(() => {
    if (activeCommandsProp !== undefined) return;

    let unsub: (() => void) | undefined;
    const interval = setInterval(() => {
      const editor = editorRef?.current;
      if (editor && typeof editor.subscribeActiveCommands === 'function') {
        unsub = editor.subscribeActiveCommands((cmds) => {
          setActiveCommands(cmds);
        });
        clearInterval(interval);
      }
    }, 100);

    return () => {
      clearInterval(interval);
      if (unsub) unsub();
    };
  }, [editorRef, activeCommandsProp]);

  const format = (cmd: FormatCommand, val?: string) => {
    editorRef.current?.format(cmd, val);
  };

  const isVisible = (cmd: FormatCommand) => !actions || actions.includes(cmd);
  const isActive = (cmd: FormatCommand) => activeCommands.includes(cmd);

  const getToolBtnStyle = (cmd: FormatCommand) => [
    styles.toolBtn,
    {
      backgroundColor: isActive(cmd) ? colors.activeButtonBg : colors.buttonBg,
      borderColor: isActive(cmd) ? colors.activeButtonBorder : colors.buttonBorder,
    },
  ];

  const getToolTextStyle = (cmd: FormatCommand) => [
    styles.toolText,
    {
      color: isActive(cmd) ? colors.activeButtonText : colors.buttonText,
    },
  ];

  const getBadgeBtnStyle = (cmd: FormatCommand) => [
    styles.toolBtnBadge,
    {
      backgroundColor: isActive(cmd) ? colors.activeBadgeBg : colors.badgeBg,
      borderColor: isActive(cmd) ? colors.activeBadgeBorder : colors.badgeBorder,
    },
  ];

  const getBadgeTextStyle = (cmd: FormatCommand) => [
    styles.toolTextBadge,
    {
      color: isActive(cmd) ? colors.activeBadgeText : colors.badgeText,
    },
  ];

  const handleInsertLink = () => {
    if (linkUrl.trim()) {
      editorRef.current?.insertLink(linkUrl.trim(), linkText.trim() || undefined);
    }
    setLinkUrl('');
    setLinkText('');
    setLinkModalVisible(false);
  };

  const handleInsertImage = () => {
    if (imageUrl.trim()) {
      editorRef.current?.insertImage(imageUrl.trim(), imageAlt.trim() || undefined);
    }
    setImageUrl('');
    setImageAlt('');
    setImageModalVisible(false);
  };

  const toolbarContent = (
    <View
      style={[
        styles.toolbarContainer,
        {
          backgroundColor: colors.toolbarBg,
          borderBottomColor: colors.border,
          borderTopColor: dockToKeyboard ? colors.border : 'transparent',
          borderTopWidth: dockToKeyboard ? StyleSheet.hairlineWidth : 0,
        },
        style,
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbarScroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Undo / Redo */}
        {isVisible('undo') && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.buttonBg, borderColor: colors.buttonBorder }]}
            onPress={() => editorRef.current?.undo()}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionBtnText, { color: colors.buttonText }]}>↶ Undo</Text>
          </TouchableOpacity>
        )}

        {isVisible('redo') && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.buttonBg, borderColor: colors.buttonBorder }]}
            onPress={() => editorRef.current?.redo()}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionBtnText, { color: colors.buttonText }]}>↷ Redo</Text>
          </TouchableOpacity>
        )}

        {(isVisible('undo') || isVisible('redo')) && (
          <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />
        )}

        {/* Basic Inline Styles */}
        {isVisible('bold') && (
          <TouchableOpacity
            style={getToolBtnStyle('bold')}
            onPress={() => format('bold')}
            activeOpacity={0.7}
          >
            <Text style={[getToolTextStyle('bold'), { fontWeight: '800' }]}>B</Text>
          </TouchableOpacity>
        )}

        {isVisible('italic') && (
          <TouchableOpacity
            style={getToolBtnStyle('italic')}
            onPress={() => format('italic')}
            activeOpacity={0.7}
          >
            <Text style={[getToolTextStyle('italic'), { fontStyle: 'italic', fontWeight: '700' }]}>I</Text>
          </TouchableOpacity>
        )}

        {isVisible('underline') && (
          <TouchableOpacity
            style={getToolBtnStyle('underline')}
            onPress={() => format('underline')}
            activeOpacity={0.7}
          >
            <Text style={[getToolTextStyle('underline'), { textDecorationLine: 'underline', fontWeight: '700' }]}>
              U
            </Text>
          </TouchableOpacity>
        )}

        {isVisible('strikeThrough') && (
          <TouchableOpacity
            style={getToolBtnStyle('strikeThrough')}
            onPress={() => format('strikeThrough')}
            activeOpacity={0.7}
          >
            <Text
              style={[
                getToolTextStyle('strikeThrough'),
                { textDecorationLine: 'line-through', fontWeight: '700' },
              ]}
            >
              S
            </Text>
          </TouchableOpacity>
        )}

        {/* Headings */}
        {(isVisible('bold') || isVisible('italic') || isVisible('underline') || isVisible('strikeThrough')) && (
          <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />
        )}

        {isVisible('h1') && (
          <TouchableOpacity
            style={getBadgeBtnStyle('h1')}
            onPress={() => format('h1')}
            activeOpacity={0.7}
          >
            <Text style={getBadgeTextStyle('h1')}>H1</Text>
          </TouchableOpacity>
        )}

        {isVisible('h2') && (
          <TouchableOpacity
            style={getBadgeBtnStyle('h2')}
            onPress={() => format('h2')}
            activeOpacity={0.7}
          >
            <Text style={getBadgeTextStyle('h2')}>H2</Text>
          </TouchableOpacity>
        )}

        {isVisible('h3') && (
          <TouchableOpacity
            style={getBadgeBtnStyle('h3')}
            onPress={() => format('h3')}
            activeOpacity={0.7}
          >
            <Text style={getBadgeTextStyle('h3')}>H3</Text>
          </TouchableOpacity>
        )}

        {isVisible('p') && (
          <TouchableOpacity
            style={getBadgeBtnStyle('p')}
            onPress={() => format('p')}
            activeOpacity={0.7}
          >
            <Text style={getBadgeTextStyle('p')}>Text</Text>
          </TouchableOpacity>
        )}

        {/* Alignment */}
        {(isVisible('alignLeft') || isVisible('alignCenter') || isVisible('alignRight')) && (
          <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />
        )}

        {isVisible('alignLeft') && (
          <TouchableOpacity
            style={getToolBtnStyle('alignLeft')}
            onPress={() => editorRef.current?.setAlignment('left')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('alignLeft')}>⇤ Left</Text>
          </TouchableOpacity>
        )}

        {isVisible('alignCenter') && (
          <TouchableOpacity
            style={getToolBtnStyle('alignCenter')}
            onPress={() => editorRef.current?.setAlignment('center')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('alignCenter')}>⇹ Center</Text>
          </TouchableOpacity>
        )}

        {isVisible('alignRight') && (
          <TouchableOpacity
            style={getToolBtnStyle('alignRight')}
            onPress={() => editorRef.current?.setAlignment('right')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('alignRight')}>⇥ Right</Text>
          </TouchableOpacity>
        )}

        {/* Lists & Blockquote & Code & Tasks */}
        <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />

        {isVisible('task') && (
          <TouchableOpacity
            style={getToolBtnStyle('task')}
            onPress={() => editorRef.current?.insertTaskItem()}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('task')}>☑ Task</Text>
          </TouchableOpacity>
        )}

        {isVisible('ul') && (
          <TouchableOpacity
            style={getToolBtnStyle('ul')}
            onPress={() => format('ul')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('ul')}>• List</Text>
          </TouchableOpacity>
        )}

        {isVisible('ol') && (
          <TouchableOpacity
            style={getToolBtnStyle('ol')}
            onPress={() => format('ol')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('ol')}>1. List</Text>
          </TouchableOpacity>
        )}

        {isVisible('blockquote') && (
          <TouchableOpacity
            style={getToolBtnStyle('blockquote')}
            onPress={() => format('blockquote')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('blockquote')}>” Quote</Text>
          </TouchableOpacity>
        )}

        {isVisible('code') && (
          <TouchableOpacity
            style={getToolBtnStyle('code')}
            onPress={() => editorRef.current?.insertCodeBlock('js', '')}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('code')}>{'</>'} Code</Text>
          </TouchableOpacity>
        )}

        {isVisible('hr') && (
          <TouchableOpacity
            style={getToolBtnStyle('hr')}
            onPress={() => editorRef.current?.insertHorizontalRule()}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('hr')}>― Rule</Text>
          </TouchableOpacity>
        )}

        {/* Text Color & Highlight */}
        <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => {
            if (onPressColor) onPressColor();
            else setColorModalVisible(true);
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { color: colors.buttonText, fontWeight: '700' }]}>
            A
          </Text>
          <View style={{ width: 14, height: 3, backgroundColor: '#ef4444', marginTop: 1, borderRadius: 1 }} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => {
            if (onPressHighlight) onPressHighlight();
            else setHighlightModalVisible(true);
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { color: colors.buttonText }]}>
            🖌️
          </Text>
        </TouchableOpacity>

        {/* Links & Images */}
        {(isVisible('link') || isVisible('image')) && (
          <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />
        )}

        {isVisible('link') && (
          <TouchableOpacity
            style={getToolBtnStyle('link')}
            onPress={() => {
              if (onPressLink) {
                onPressLink();
              } else {
                setLinkModalVisible(true);
              }
            }}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('link')}>🔗 Link</Text>
          </TouchableOpacity>
        )}

        {isVisible('image') && (
          <TouchableOpacity
            style={getToolBtnStyle('image')}
            onPress={() => {
              if (onPressImage) {
                onPressImage();
              } else {
                setImageModalVisible(true);
              }
            }}
            activeOpacity={0.7}
          >
            <Text style={getToolTextStyle('image')}>🖼️ Image</Text>
          </TouchableOpacity>
        )}

        <View style={[styles.toolDivider, { backgroundColor: colors.divider }]} />

        {isVisible('removeFormat') && (
          <TouchableOpacity
            style={[
              styles.toolBtn,
              {
                backgroundColor: isDark ? '#450a0a' : '#fee2e2',
                borderColor: isDark ? '#7f1d1d' : '#fca5a5',
              },
            ]}
            onPress={() => format('removeFormat')}
            activeOpacity={0.7}
          >
            <Text style={[styles.toolText, { color: isDark ? '#f87171' : '#dc2626', fontWeight: '700' }]}>
              Tx
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Link Dialog Modal */}
      <Modal
        visible={linkModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Insert Hyperlink</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="https://example.com"
              placeholderTextColor={colors.placeholder}
              value={linkUrl}
              onChangeText={setLinkUrl}
              autoCapitalize="none"
              keyboardType="url"
              autoFocus
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="Display text (optional)"
              placeholderTextColor={colors.placeholder}
              value={linkText}
              onChangeText={setLinkText}
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={[styles.dialogBtn, { borderColor: colors.border }]}
                onPress={() => setLinkModalVisible(false)}
              >
                <Text style={{ color: colors.buttonText, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogBtn, { backgroundColor: colors.activeButtonBg, borderColor: colors.activeButtonBorder }]}
                onPress={handleInsertLink}
              >
                <Text style={{ color: colors.activeButtonText, fontWeight: '700' }}>Insert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Image Dialog Modal */}
      <Modal
        visible={imageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setImageModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Insert Image URL</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="https://example.com/photo.png"
              placeholderTextColor={colors.placeholder}
              value={imageUrl}
              onChangeText={setImageUrl}
              autoCapitalize="none"
              keyboardType="url"
              autoFocus
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="Alt text / Caption (optional)"
              placeholderTextColor={colors.placeholder}
              value={imageAlt}
              onChangeText={setImageAlt}
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={[styles.dialogBtn, { borderColor: colors.border }]}
                onPress={() => setImageModalVisible(false)}
              >
                <Text style={{ color: colors.buttonText, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogBtn, { backgroundColor: colors.activeButtonBg, borderColor: colors.activeButtonBorder }]}
                onPress={handleInsertImage}
              >
                <Text style={{ color: colors.activeButtonText, fontWeight: '700' }}>Insert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Text Color Dialog Modal */}
      <Modal
        visible={colorModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setColorModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setColorModalVisible(false)}
        >
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Choose Text Color</Text>
            <View style={styles.colorPaletteGrid}>
              {TEXT_COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.colorSwatch, { backgroundColor: c }]}
                  onPress={() => {
                    editorRef.current?.setColor(c);
                    setColorModalVisible(false);
                  }}
                  activeOpacity={0.8}
                />
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Web Bookmark Dialog Modal */}
      <Modal
        visible={bookmarkModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBookmarkModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Insert Web Bookmark</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="https://example.com"
              placeholderTextColor={colors.placeholder}
              value={bookmarkUrl}
              onChangeText={setBookmarkUrl}
              autoCapitalize="none"
              keyboardType="url"
              autoFocus
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="Display Title (Optional)"
              placeholderTextColor={colors.placeholder}
              value={bookmarkTitle}
              onChangeText={setBookmarkTitle}
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={[styles.dialogBtn, { borderColor: colors.border }]}
                onPress={() => setBookmarkModalVisible(false)}
              >
                <Text style={{ color: colors.buttonText, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogBtn, { backgroundColor: colors.activeButtonBg, borderColor: colors.activeButtonBorder }]}
                onPress={() => {
                  if (bookmarkUrl.trim()) {
                    editorRef.current?.insertBookmark(bookmarkUrl.trim(), bookmarkTitle.trim() || undefined);
                  }
                  setBookmarkUrl('');
                  setBookmarkTitle('');
                  setBookmarkModalVisible(false);
                }}
              >
                <Text style={{ color: colors.activeButtonText, fontWeight: '700' }}>Add Bookmark</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Video Embed Dialog Modal */}
      <Modal
        visible={videoModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setVideoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Embed YouTube Video</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.buttonBg, borderColor: colors.border, color: colors.text }]}
              placeholder="https://www.youtube.com/watch?v=..."
              placeholderTextColor={colors.placeholder}
              value={videoUrl}
              onChangeText={setVideoUrl}
              autoCapitalize="none"
              keyboardType="url"
              autoFocus
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={[styles.dialogBtn, { borderColor: colors.border }]}
                onPress={() => setVideoModalVisible(false)}
              >
                <Text style={{ color: colors.buttonText, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogBtn, { backgroundColor: '#ef4444', borderColor: '#dc2626' }]}
                onPress={() => {
                  if (videoUrl.trim()) {
                    editorRef.current?.insertVideo(videoUrl.trim());
                  }
                  setVideoUrl('');
                  setVideoModalVisible(false);
                }}
              >
                <Text style={{ color: '#ffffff', fontWeight: '700' }}>Embed Video</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Highlight Color Dialog Modal */}
      <Modal
        visible={highlightModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setHighlightModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setHighlightModalVisible(false)}
        >
          <View style={[styles.dialogCard, { backgroundColor: colors.toolbarBg, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Choose Highlight Color</Text>
            <View style={styles.colorPaletteGrid}>
              {HIGHLIGHT_COLORS.map((c, i) => (
                <TouchableOpacity
                  key={c + i}
                  style={[
                    styles.colorSwatch,
                    {
                      backgroundColor: c === 'transparent' ? colors.buttonBg : c,
                      borderWidth: c === 'transparent' ? 1 : 0,
                      borderColor: colors.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                  ]}
                  onPress={() => {
                    editorRef.current?.setHighlight(c);
                    setHighlightModalVisible(false);
                  }}
                  activeOpacity={0.8}
                >
                  {c === 'transparent' && (
                    <Text style={{ fontSize: 11, color: colors.buttonText, fontWeight: '700' }}>✕</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );

  if (dockToKeyboard) {
    const isVisible = isNativeKeyboardVisible || isWebviewKeyboardVisible || isEditorFocused;
    if (!isVisible) {
      return null;
    }
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        style={styles.keyboardDockedContainer}
      >
        {toolbarContent}
      </KeyboardAvoidingView>
    );
  }

  return toolbarContent;
};

const styles = StyleSheet.create({
  keyboardDockedContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
  toolbarContainer: {
    height: 48,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolbarScroll: {
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  toolBtn: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toolBtnBadge: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toolText: {
    fontSize: 13,
    fontWeight: '600',
  },
  toolTextBadge: {
    fontSize: 12,
    fontWeight: '800',
  },
  toolDivider: {
    width: 1,
    height: 22,
    marginHorizontal: 3,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  input: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  dialogBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  colorPaletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  colorSwatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
});
