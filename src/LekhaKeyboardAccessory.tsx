import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { LekhaToolbar } from './LekhaToolbar';
import { LekhaToolbarProps } from './types';

export interface LekhaKeyboardAccessoryProps extends LekhaToolbarProps {
  /** Keep toolbar mounted even when keyboard is hidden (default: false) */
  alwaysVisible?: boolean;
  /** Custom container style */
  containerStyle?: ViewStyle;
}

export const LekhaKeyboardAccessory: React.FC<LekhaKeyboardAccessoryProps> = ({
  alwaysVisible = false,
  containerStyle,
  ...toolbarProps
}) => {
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    const interval = setInterval(() => {
      const editor = toolbarProps.editorRef?.current;
      if (editor && typeof (editor as any).subscribeFocus === 'function') {
        unsub = (editor as any).subscribeFocus((focused: boolean) => {
          if (focused) setIsKeyboardVisible(true);
        });
        clearInterval(interval);
      }
    }, 100);
    return () => {
      clearInterval(interval);
      if (unsub) unsub();
    };
  }, [toolbarProps.editorRef]);

  if (!alwaysVisible && !isKeyboardVisible) {
    return null;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      style={[styles.container, containerStyle]}
    >
      <LekhaToolbar {...toolbarProps} dockToKeyboard={false} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
});
