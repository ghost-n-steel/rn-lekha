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
  | 'callout'
  | 'bookmark'
  | 'video'
  | 'link'
  | 'image'
  | 'hr'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'task'
  | 'undo'
  | 'redo'
  | 'removeFormat';

export interface SlashCommandPosition {
  top: number;
  bottom: number;
  left: number;
}

export interface SlashCommandEvent {
  active: boolean;
  query?: string;
  rect?: SlashCommandPosition;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  command: FormatCommand | string;
}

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
  /** Insert horizontal divider line */
  insertHorizontalRule: () => void;
  /** Set text alignment ('left', 'center', 'right') */
  setAlignment: (alignment: 'left' | 'center' | 'right') => void;
  /** Set text foreground color */
  setColor: (color: string) => void;
  /** Set text highlight / background color */
  setHighlight: (color: string) => void;
  /** Insert interactive task checkbox */
  insertTaskItem: (text?: string, checked?: boolean) => void;
  /** Insert structured code block container with copy header */
  insertCodeBlock: (lang?: string, code?: string) => void;
  /** Insert callout alert box */
  insertCallout: (text?: string) => void;
  /** Insert web bookmark preview card */
  insertBookmark: (url?: string, title?: string) => void;
  /** Insert video embed player */
  insertVideo: (url?: string) => void;
  /** Execute a slash command item programmatically */
  insertSlashCommand: (command: FormatCommand | string, extra?: string) => void;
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
  /** Subscribe to editor focus changes */
  subscribeFocus?: (listener: (focused: boolean) => void) => () => void;
  /** Subscribe to keyboard visibility and height changes from editor */
  subscribeKeyboard?: (listener: (visible: boolean, height: number) => void) => () => void;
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
  /** Callback fired when editor receives focus */
  onFocus?: () => void;
  /** Callback fired when editor loses focus */
  onBlur?: () => void;
  /** Enable the built-in floating slash ('/') command overlay menu (default: true) */
  enableSlashCommands?: boolean;
  /** Custom handler for slash command events */
  onSlashCommand?: (event: SlashCommandEvent) => void;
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
  /** Custom color button press handler */
  onPressColor?: () => void;
  /** Custom highlight button press handler */
  onPressHighlight?: () => void;
}
