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
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (!alwaysVisible && !isKeyboardVisible) {
    return null;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      style={[styles.container, containerStyle]}
    >
      <LekhaToolbar {...toolbarProps} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
  },
});
