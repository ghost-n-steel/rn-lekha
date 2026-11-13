import type React from 'react';
import type { ViewStyle, StyleProp } from 'react-native';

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
}

export interface LekhaEditorProps {
  /** Initial HTML content rendered inside the editor */
  initialContent?: string;
  /** Placeholder text shown when editor is empty */
  placeholder?: string;
  /** Callback fired with updated HTML on every keystroke/change */
  onChangeHtml?: (html: string) => void;
  /** Callback fired with live word count and character count */
  onStatsChange?: (stats: EditorStats) => void;
  /** Custom CSS string to inject into the editor */
  customCss?: string;
  /** Custom style for the wrapper container */
  style?: StyleProp<ViewStyle>;
  /** Make editor read-only */
  readOnly?: boolean;
}

export interface LekhaToolbarProps {
  /** Ref to the LekhaEditor */
  editorRef: React.RefObject<LekhaEditorRef | null>;
  /** Optional custom styling for the toolbar container */
  style?: StyleProp<ViewStyle>;
  /** Optional list of actions to display */
  actions?: FormatCommand[];
}
