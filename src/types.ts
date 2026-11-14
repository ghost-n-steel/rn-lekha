import type React from 'react';
import type { ViewStyle, StyleProp } from 'react-native';
import type { ThemeMode, LekhaThemeColors } from './theme';

export type { ThemeMode, LekhaThemeColors };

export interface EditorStats {
  words: number;
  chars: number;
}

export type FormatCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeThrough'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'p'
  | 'ul'
  | 'ol'
  | 'blockquote'
  | 'code'
  | 'link'
  | 'image'
  | 'undo'
  | 'redo'
  | 'removeFormat';

export interface LekhaEditorRef {
  /** Focus the editor */
  focus: () => void;
  /** Blur the editor */
  blur: () => void;
  /** Execute formatting command */
  format: (command: FormatCommand, value?: string) => void;
  /** Replace entire HTML content */
  setContent: (html: string) => void;
  /** Clear content */
  clear: () => void;
  /** Undo last action */
  undo: () => void;
  /** Redo last action */
  redo: () => void;
  /** Insert hyperlink */
  insertLink: (url: string, text?: string) => void;
  /** Insert image */
  insertImage: (url: string, alt?: string) => void;
  /** Get current HTML string */
  getHtml: () => Promise<string>;
  /** Get plain text */
  getText: () => Promise<string>;
  /** Get markdown representation */
  getMarkdown: () => Promise<string>;
  /** Set content from markdown */
  setMarkdown: (markdown: string) => void;
  /** Get current active formatting commands at selection */
  getActiveCommands: () => FormatCommand[];
  /** Subscribe to active command changes (returns an unsubscribe function) */
  subscribeActiveCommands: (listener: (commands: FormatCommand[]) => void) => () => void;
}

export interface LekhaEditorProps {
  /** Initial HTML content rendered inside the editor */
  initialContent?: string;
  /** Initial markdown content (alternative to initialContent) */
  initialMarkdown?: string;
  /** Placeholder text shown when editor is empty */
  placeholder?: string;
  /** Callback fired with updated HTML on every keystroke/change */
  onChangeHtml?: (html: string) => void;
  /** Callback fired with live markdown representation on every keystroke/change */
  onChangeMarkdown?: (markdown: string) => void;
  /** Callback fired with live word count and character count */
  onStatsChange?: (stats: EditorStats) => void;
  /** Callback fired whenever formatting styles under cursor/selection change */
  onActiveCommandsChange?: (commands: FormatCommand[]) => void;
  /** Theme mode ('light', 'dark', or 'auto'). Defaults to 'light'. */
  theme?: ThemeMode;
  /** Custom CSS string to inject into the editor */
  customCss?: string;
  /** Custom style for the wrapper container */
  style?: StyleProp<ViewStyle>;
  /** Make editor read-only */
  readOnly?: boolean;
  /** Live preview mode (renders content as read-only preview) */
  preview?: boolean;
}

export interface LekhaToolbarProps {
  /** Ref to the LekhaEditor */
  editorRef: React.RefObject<LekhaEditorRef | null>;
  /** Optional custom styling for the toolbar container */
  style?: StyleProp<ViewStyle>;
  /** Optional list of actions to display */
  actions?: FormatCommand[];
  /** Theme mode ('light', 'dark', or 'auto'). Defaults to 'light'. */
  theme?: ThemeMode;
  /** Manually supply or override active commands */
  activeCommands?: FormatCommand[];
  /** Automatically dock toolbar above the software keyboard on mobile */
  dockToKeyboard?: boolean;
  /** Custom link button press handler (e.g., to open custom modal) */
  onPressLink?: () => void;
  /** Custom image button press handler (e.g., to launch image picker) */
  onPressImage?: () => void;
}
