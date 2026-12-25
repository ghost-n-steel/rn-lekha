import type { LekhaContentPadding, MentionItem, WikiLinkItem } from './types';

export const DEFAULT_MENTIONS: MentionItem[] = [
  { id: 'alex', name: 'Alex Rivera', role: 'Lead Architect', initials: 'AR' },
  { id: 'sarah', name: 'Sarah Chen', role: 'Product Design', initials: 'SC' },
  { id: 'david', name: 'David Kim', role: 'Frontend Engineer', initials: 'DK' },
  { id: 'elena', name: 'Elena Rostova', role: 'QA & Testing', initials: 'ER' },
  { id: 'today', name: 'Today', role: 'Date Anchor', initials: 'TD' },
  { id: 'tomorrow', name: 'Tomorrow', role: 'Due Date', initials: 'TM' },
];

export const DEFAULT_WIKILINKS: WikiLinkItem[] = [
  { id: '1', title: 'Product Roadmap 2026', category: 'Planning', pageId: 'roadmap-2026' },
  { id: '2', title: 'Design System & Tokens', category: 'Design', pageId: 'design-system' },
  { id: '3', title: 'Architecture & Tech Stack', category: 'Engineering', pageId: 'tech-stack' },
  { id: '4', title: 'Sprint Review Notes', category: 'Meetings', pageId: 'sprint-review' },
  { id: '5', title: 'Security & Auth Specification', category: 'DevOps', pageId: 'security-spec' },
];

export const CODE_LANGUAGES = [
  { label: 'TypeScript', value: 'typescript' },
  { label: 'JavaScript', value: 'javascript' },
  { label: 'Python', value: 'python' },
  { label: 'HTML', value: 'html' },
  { label: 'CSS', value: 'css' },
  { label: 'JSON', value: 'json' },
  { label: 'SQL', value: 'sql' },
  { label: 'Bash', value: 'bash' },
  { label: 'Rust', value: 'rust' },
  { label: 'Go', value: 'go' },
  { label: 'C++', value: 'cpp' },
  { label: 'Markdown', value: 'markdown' },
];

export interface LekhaThemeCssOptions {
  isMobile?: boolean;
  placeholder?: string;
  backgroundColor?: string;
  contentPadding?: LekhaContentPadding;
  minHeight?: number | string;
  dynamicHeight?: boolean;
  customCss?: string;
}

const CSS_UNSAFE_PATTERN =
  /[;{}<>\\`\r\n]|!important|expression\s*\(|url\s*\(|javascript:|\/\*|\*\//i;

function sanitizeFinitePx(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(value, 2000));
  }
  return fallback;
}

function sanitizeCssColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (CSS_UNSAFE_PATTERN.test(trimmed)) return fallback;
  if (!/^[#a-zA-Z0-9(),.%\s-]+$/.test(trimmed)) return fallback;
  return trimmed;
}

function sanitizeCssMinHeight(value: unknown): string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return `${Math.max(0, Math.min(value, 10000))}px`;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (CSS_UNSAFE_PATTERN.test(trimmed)) return null;
    if (!/^[a-zA-Z0-9().%+\-\s/*]+$/.test(trimmed)) return null;
    return trimmed;
  }
  return null;
}

function sanitizeCssPlaceholder(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\r\n|\r|\n/g, '\\A ')
    .replace(/</g, '\\3C ')
    .replace(/>/g, '\\3E ');
}

function resolvePaddingValues(
  padding?: LekhaContentPadding,
  dynamicHeight: boolean = false
): {
  top: number;
  right: number;
  bottom: number;
  left: number;
  isCustom: boolean;
} {
  const defaultPad = dynamicHeight
    ? { top: 10, right: 12, bottom: 8, left: 12, isCustom: false }
    : { top: 20, right: 24, bottom: 220, left: 24, isCustom: false };

  if (padding === undefined) {
    return defaultPad;
  }
  if (typeof padding === 'number') {
    if (!Number.isFinite(padding)) {
      return defaultPad;
    }
    const v = sanitizeFinitePx(padding, 0);
    return { top: v, right: v, bottom: v, left: v, isCustom: true };
  }
  if (typeof padding !== 'object' || padding === null) {
    return defaultPad;
  }
  return {
    top: sanitizeFinitePx(padding.top ?? padding.vertical, 0),
    right: sanitizeFinitePx(padding.right ?? padding.horizontal, 0),
    bottom: sanitizeFinitePx(padding.bottom ?? padding.vertical, 0),
    left: sanitizeFinitePx(padding.left ?? padding.horizontal, 0),
    isCustom: true,
  };
}

/**
 * Returns theme-adaptive CSS injected into the rn-lekha TipTap editor surface.
 */
export function getLekhaThemeCss(
  isDark: boolean,
  isMobileOrOptions: boolean | LekhaThemeCssOptions = false,
  customPlaceholder?: string
): string {
  const opts: LekhaThemeCssOptions =
    typeof isMobileOrOptions === 'object' && isMobileOrOptions !== null
      ? isMobileOrOptions
      : { isMobile: isMobileOrOptions, placeholder: customPlaceholder };

  const isMobile = opts.isMobile ?? false;
  const isDynamic = Boolean(opts.dynamicHeight);
  const placeholderText = opts.placeholder ?? customPlaceholder;
  const defaultBg = isDark ? '#09090b' : '#ffffff';
  const bg = sanitizeCssColor(opts.backgroundColor, defaultBg);
  const pad = resolvePaddingValues(opts.contentPadding, isDynamic);
  const paddingCss = `${pad.top}px ${pad.right}px ${pad.bottom}px ${pad.left}px`;
  const scrollPaddingBottom = pad.isCustom
    ? Math.min(140, Math.max(8, pad.bottom + 8))
    : isDynamic
    ? 12
    : 140;

  const customMinHeight = sanitizeCssMinHeight(opts.minHeight);
  const hasExplicitMinHeight = customMinHeight !== null;
  const resolvedMinHeight = hasExplicitMinHeight
    ? customMinHeight
    : isDynamic
    ? '0'
    : pad.isCustom
    ? '100%'
    : 'calc(100vh - 20px)';
  const minHeightRule =
    isDynamic && !hasExplicitMinHeight
      ? 'min-height: 0;'
      : `min-height: ${resolvedMinHeight} !important;`;
  const isCompactMode = pad.isCustom || isDynamic || hasExplicitMinHeight;

  const text = isDark ? '#f4f4f5' : '#09090b';
  const textSecondary = isDark ? '#a1a1aa' : '#64748b';
  const border = isDark ? '#27272a' : '#e2e8f0';
  const codeBg = isDark ? '#141416' : '#f8fafc';
  const codeHeaderBg = isDark ? '#1c1c20' : '#f1f5f9';
  const codeBorder = isDark ? '#2e2e33' : '#cbd5e1';
  const caretColor = isDark ? '#818cf8' : '#4f46e5';
  const menuBg = isDark ? '#1f1f22' : '#ffffff';
  const menuBorder = isDark ? '#323236' : '#e2e8f0';
  const menuHover = isDark ? '#2b2b30' : '#f1f5f9';
  const menuMuted = isDark ? '#8e8e93' : '#64748b';
  const menuShadow = isDark
    ? '0 14px 36px rgba(0, 0, 0, 0.52)'
    : '0 12px 30px rgba(15, 23, 42, 0.14)';
  const defaultPlaceholder = isMobile
    ? 'Start writing...'
    : 'Type "/" for commands, or start writing...';
  const escapedPlaceholder = sanitizeCssPlaceholder(placeholderText || defaultPlaceholder);
  const safeCustomCss =
    typeof opts.customCss === 'string' && opts.customCss.trim().length > 0
      ? opts.customCss.replace(/<\/style/gi, '')
      : '';

  return `
    /* === GLOBAL ROOT & PADDING FIX === */
    html, body {
      background: ${bg} !important;
      background-color: ${bg} !important;
      color: ${text} !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
      margin: 0 !important;
      padding: 0 !important;
      box-sizing: border-box !important;
      -webkit-font-smoothing: antialiased;
    }

    #root, .tentap-root, #root > div:first-child {
      background: ${bg} !important;
      background-color: ${bg} !important;
      color: ${text} !important;
      box-sizing: border-box !important;
      scroll-padding-bottom: ${scrollPaddingBottom}px !important;
      scroll-behavior: smooth !important;
    }

    /* Configurable margins & min-height for document or inline/compact mode */
    #root .ProseMirror,
    .tiptap,
    .ProseMirror {
      background: ${bg} !important;
      background-color: ${bg} !important;
      color: ${text} !important;
      padding: ${paddingCss} !important;
      ${minHeightRule}
      box-sizing: border-box !important;
      outline: none !important;
      word-break: break-word !important;
      overflow-wrap: break-word !important;
      caret-color: ${caretColor} !important;
    }
    .ProseMirror[contenteditable="false"] {
      caret-color: transparent !important;
    }
    .ProseMirror[contenteditable="false"] .block-close-btn {
      display: none !important;
    }
    ${
      isCompactMode
        ? `
    .ProseMirror > :first-child {
      margin-top: 0 !important;
    }
    .ProseMirror > :last-child {
      margin-bottom: 0 !important;
    }`
        : ''
    }

    /* === GHOST PLACEHOLDER SUPPRESSION === */
    .notion-toggle::before,
    .notion-toggle *:before,
    .code-block-wrapper::before,
    .code-block-wrapper *:before,
    .notion-callout::before,
    .notion-callout *:before,
    .notion-bookmark-container::before,
    .notion-bookmark-container *:before,
    .youtube-preview-card::before,
    .youtube-preview-card *:before,
    ol::before,
    ul::before,
    li::before,
    ul[data-type="taskList"] li::before,
    .is-editor-empty:first-child::before,
    .ProseMirror p.is-empty::before,
    .ProseMirror p.is-editor-empty::before {
      content: none !important;
      display: none !important;
    }

    /* Only show placeholder when the editor is completely empty on the root paragraph */
    .ProseMirror > p:only-child.is-empty::before,
    .ProseMirror.is-editor-empty > p:only-child::before {
      content: '${escapedPlaceholder}' !important;
      display: block !important;
      float: left !important;
      color: ${textSecondary} !important;
      pointer-events: none !important;
      height: 0 !important;
      opacity: 0.6 !important;
    }

    /* Typography */
    .ProseMirror p {
      color: ${text} !important;
      font-size: 16px !important;
      line-height: 1.65 !important;
      margin: 8px 0 !important;
    }

    .ProseMirror h1 {
      color: ${text} !important;
      font-size: 28px !important;
      font-weight: 800 !important;
      line-height: 1.25 !important;
      margin: 24px 0 12px 0 !important;
      letter-spacing: -0.5px;
    }

    .ProseMirror h2 {
      color: ${text} !important;
      font-size: 22px !important;
      font-weight: 700 !important;
      line-height: 1.3 !important;
      margin: 20px 0 10px 0 !important;
      letter-spacing: -0.3px;
    }

    .ProseMirror h3 {
      color: ${text} !important;
      font-size: 18px !important;
      font-weight: 600 !important;
      line-height: 1.4 !important;
      margin: 16px 0 8px 0 !important;
    }

    .ProseMirror blockquote {
      border-left: 3px solid ${caretColor} !important;
      padding-left: 14px !important;
      margin: 14px 0 !important;
      color: ${textSecondary} !important;
      font-style: italic;
    }

    .ProseMirror ul,
    .ProseMirror ol {
      padding-left: 24px !important;
      margin: 10px 0 !important;
    }

    .ProseMirror li {
      margin: 4px 0 !important;
      line-height: 1.6 !important;
    }

    /* Task List: clean flex layout, checkbox centered with first line of text */
    .ProseMirror ul[data-type="taskList"],
    ul[data-type="taskList"],
    ul.task-list {
      list-style: none !important;
      padding-left: 0 !important;
      margin: 10px 0 !important;
    }

    .ProseMirror ul[data-type="taskList"] ul[data-type="taskList"],
    ul[data-type="taskList"] ul[data-type="taskList"] {
      padding-left: 24px !important;
      margin: 4px 0 !important;
    }

    .ProseMirror ul[data-type="taskList"] li,
    ul[data-type="taskList"] li,
    ul.task-list li {
      display: flex !important;
      flex-direction: row !important;
      align-items: flex-start !important;
      margin: 6px 0 !important;
      gap: 10px !important;
    }

    .ProseMirror ul[data-type="taskList"] li > div p,
    .ProseMirror ul[data-type="taskList"] p,
    ul[data-type="taskList"] p,
    ul.task-list li > div p {
      margin: 0 !important;
    }

    .ProseMirror ul[data-type="taskList"] li > label,
    .ProseMirror ul[data-type="taskList"] li label,
    ul[data-type="taskList"] li > label,
    ul[data-type="taskList"] li label,
    ul.task-list li label {
      margin: 0 !important;
      padding: 0 !important;
      user-select: none;
      flex: 0 0 auto !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      height: 26.4px !important;
    }

    .ProseMirror ul[data-type="taskList"] li > label > span,
    ul[data-type="taskList"] li > label > span {
      display: none !important;
    }

    .ProseMirror ul[data-type="taskList"] li > label > input,
    .ProseMirror ul[data-type="taskList"] li input[type="checkbox"],
    ul[data-type="taskList"] li > label > input,
    ul[data-type="taskList"] li input[type="checkbox"],
    ul.task-list li input[type="checkbox"] {
      appearance: none;
      -webkit-appearance: none;
      box-sizing: border-box !important;
      width: 18px !important;
      height: 18px !important;
      padding: 0 !important;
      border: 2px solid ${border};
      border-radius: 4px;
      outline: none;
      cursor: pointer;
      background: transparent;
      margin: 0 !important;
      position: relative;
      transition: all 0.15s ease;
    }

    .ProseMirror ul[data-type="taskList"] li > label > input:checked,
    .ProseMirror ul[data-type="taskList"] li input[type="checkbox"]:checked,
    ul[data-type="taskList"] li > label > input:checked,
    ul[data-type="taskList"] li input[type="checkbox"]:checked,
    ul.task-list li input[type="checkbox"]:checked {
      background: #10b981;
      border-color: #10b981;
    }

    .ProseMirror ul[data-type="taskList"] li input[type="checkbox"]:checked::after,
    ul[data-type="taskList"] li input[type="checkbox"]:checked::after,
    ul.task-list li input[type="checkbox"]:checked::after {
      content: "";
      width: 5px;
      height: 9px;
      border: solid #ffffff;
      border-width: 0 2px 2px 0;
      position: absolute;
      top: 1px;
      left: 4.5px;
      transform: rotate(45deg);
      display: block !important;
    }

    ul[data-type="taskList"] li > div,
    ul.task-list li > div {
      flex: 1 !important;
      min-width: 0 !important;
    }

    .ProseMirror ul[data-type="taskList"] li[data-checked="true"] > div,
    .ProseMirror ul[data-type="taskList"] li[data-checked="true"] > div p,
    ul[data-type="taskList"] li[data-checked="true"] > div,
    ul[data-type="taskList"] li[data-checked="true"] > div p,
    ul.task-list li.checked .task-text {
      text-decoration: line-through !important;
      color: ${textSecondary} !important;
    }

    /* Persistent Close Button for blocks */
    .block-close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      min-width: 26px;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${isDark ? '#27272a' : '#ffffff'};
      color: ${textSecondary};
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      padding: 0;
      line-height: 1;
      transition: all 0.15s ease;
      user-select: none;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      z-index: 20;
    }
    .block-close-btn:hover,
    .block-close-btn:active {
      background: #ef4444;
      border-color: #ef4444;
      color: #ffffff;
    }

    /* Inline code styling */
    .ProseMirror code {
      background: ${isDark ? '#27272a' : '#f1f5f9'};
      color: ${isDark ? '#f472b6' : '#db2777'};
      padding: 2px 5px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
    }

    /* CodeBlock Lowlight with Language Dropdown & Copy Button */
    .code-block-wrapper {
      position: relative;
      background: ${codeBg};
      border: 1px solid ${codeBorder};
      border-radius: 8px;
      margin: 16px 0;
      overflow: hidden;
    }

    .code-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 12px;
      background: ${codeHeaderBg};
      border-bottom: 1px solid ${codeBorder};
      user-select: none;
    }

    .code-header-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .code-badge-icon {
      font-size: 11px;
      font-weight: 800;
      color: #8b5cf6;
      font-family: monospace;
    }

    .code-lang-select {
      appearance: none;
      -webkit-appearance: none;
      background-color: ${isDark ? '#1c1c20' : '#ffffff'};
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='${isDark ? '%23a1a1aa' : '%23475569'}' stroke-width='1.5' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 7px center;
      background-size: 10px 6px;
      border: 1px solid ${border};
      border-radius: 5px;
      color: ${text};
      font-size: 11px;
      font-weight: 700;
      padding: 3px 22px 3px 8px;
      cursor: pointer;
      outline: none;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
      line-height: 1.3;
    }
    .code-lang-select:hover, .code-lang-select:focus {
      background-color: ${isDark ? '#27272a' : '#f1f5f9'};
      border-color: ${isDark ? '#52525b' : '#cbd5e1'};
    }
    .code-lang-select option {
      background: ${isDark ? '#1c1c20' : '#ffffff'};
      color: ${text};
    }

    .code-header-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .copy-btn {
      background: transparent;
      border: 1px solid ${border};
      border-radius: 4px;
      color: ${textSecondary};
      font-size: 11px;
      font-weight: 600;
      padding: 4px 9px;
      cursor: pointer;
      outline: none;
      -webkit-tap-highlight-color: transparent;
      transition: all 0.15s ease;
    }
    .copy-btn:hover {
      background: ${isDark ? '#27272a' : '#e2e8f0'};
      color: ${text};
    }

    .code-block-wrapper pre {
      margin: 0 !important;
      padding: 12px 14px !important;
      background: transparent !important;
      overflow-x: auto !important;
      white-space: pre-wrap !important;
      word-break: normal !important;
      overflow-wrap: break-word !important;
      min-height: 44px;
      cursor: text;
    }

    /* Keep code inline inside block <pre> so Android/iOS contenteditable Enter inserts newlines cleanly */
    .code-block-wrapper code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace !important;
      font-size: 13.5px !important;
      line-height: 1.55 !important;
      color: ${text} !important;
      background: transparent !important;
      padding: 0 !important;
      border-radius: 0 !important;
      white-space: pre-wrap !important;
      word-break: normal !important;
      overflow-wrap: break-word !important;
    }

    /* Placeholder inside empty code block */
    pre code:empty::before,
    pre code.hljs:empty::before {
      content: '// Write code here...' !important;
      color: ${textSecondary} !important;
      opacity: 0.5 !important;
      pointer-events: none !important;
      float: left !important;
      height: 0 !important;
    }

    /* Syntax Highlighting */
    .hljs-comment, .hljs-quote { color: ${isDark ? '#71717a' : '#94a3b8'}; font-style: italic; }
    .hljs-keyword, .hljs-selector-tag, .hljs-subst { color: ${isDark ? '#c084fc' : '#7c3aed'}; font-weight: 600; }
    .hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable, .hljs-tag .hljs-attr { color: ${isDark ? '#fb923c' : '#ea580c'}; }
    .hljs-string, .hljs-doctag { color: ${isDark ? '#86efac' : '#16a34a'}; }
    .hljs-title, .hljs-section, .hljs-selector-id { color: ${isDark ? '#67e8f9' : '#0284c7'}; font-weight: 700; }
    .hljs-type, .hljs-class .hljs-title { color: ${isDark ? '#fde047' : '#d97706'}; font-weight: 700; }
    .hljs-built_in, .hljs-builtin-name { color: ${isDark ? '#38bdf8' : '#0284c7'}; }
    .hljs-function { color: ${isDark ? '#67e8f9' : '#0284c7'}; }

    /* YouTube Preview Card */
    .youtube-preview-card {
      position: relative;
      width: 100%;
      max-width: 560px;
      border: 1px solid ${border};
      border-radius: 10px;
      overflow: hidden;
      margin: 16px 0;
      background: ${isDark ? '#141416' : '#ffffff'};
      user-select: none;
    }

    .youtube-card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: ${isDark ? '#18181b' : '#f8fafc'};
      border-bottom: 1px solid ${border};
    }

    .youtube-logo-badge {
      display: inline-flex;
      align-items: center;
      font-size: 11px;
      font-weight: 700;
      color: #ef4444;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .youtube-thumb-wrapper {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #000000;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .youtube-thumb-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .youtube-play-overlay {
      position: absolute;
      width: 58px;
      height: 40px;
      background: rgba(239, 68, 68, 0.9);
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
      transition: transform 0.15s ease;
    }
    .youtube-play-overlay:hover {
      transform: scale(1.1);
    }

    .youtube-play-triangle {
      width: 0;
      height: 0;
      border-style: solid;
      border-width: 8px 0 8px 14px;
      border-color: transparent transparent transparent #ffffff;
      margin-left: 3px;
    }

    .youtube-active-iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
    }

    .youtube-card-info {
      padding: 10px 14px;
      background: ${isDark ? '#141416' : '#ffffff'};
    }

    .youtube-card-title {
      font-size: 13.5px;
      font-weight: 700;
      color: ${text};
    }

    .youtube-card-url {
      font-size: 11.5px;
      color: ${isDark ? '#818cf8' : '#4f46e5'};
      margin-top: 3px;
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-decoration: none;
      cursor: pointer;
    }
    .youtube-card-url:hover {
      text-decoration: underline;
    }

    /* Callout Box */
    .notion-callout {
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 44px 12px 14px;
      border-radius: 8px;
      margin: 14px 0;
      font-size: 14px;
      line-height: 1.55;
      border: 1px solid transparent;
    }
    .notion-callout.info {
      background: ${isDark ? '#1e1b4b' : '#eff6ff'};
      border-color: ${isDark ? '#3730a3' : '#bfdbfe'};
      color: ${isDark ? '#e0e7ff' : '#1e3a8a'};
    }
    .notion-callout.tip {
      background: ${isDark ? '#052e16' : '#ecfdf5'};
      border-color: ${isDark ? '#166534' : '#a7f3d0'};
      color: ${isDark ? '#bbf7d0' : '#065f46'};
    }
    .notion-callout.warning {
      background: ${isDark ? '#422006' : '#fffbeb'};
      border-color: ${isDark ? '#854d0e' : '#fde68a'};
      color: ${isDark ? '#fef08a' : '#92400e'};
    }
    .notion-callout.caution {
      background: ${isDark ? '#450a0a' : '#fef2f2'};
      border-color: ${isDark ? '#991b1b' : '#fecaca'};
      color: ${isDark ? '#fecaca' : '#991b1b'};
    }
    .notion-callout-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 4px;
      background: ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'};
      font-size: 12px;
      font-weight: 800;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .notion-callout-body {
      flex: 1;
      min-width: 0;
    }
    .ProseMirror .notion-callout .notion-callout-body p,
    .notion-callout-body p {
      margin: 0 !important;
      line-height: 1.5 !important;
      color: inherit !important;
    }
    .callout-close-btn {
      position: absolute;
      top: 10px;
      right: 10px;
    }

    /* Toggle Accordion */
    .notion-toggle {
      border: 1px solid ${border};
      border-radius: 8px;
      padding: 8px 12px;
      margin: 12px 0;
      background: ${isDark ? '#18181b' : '#fafafa'};
    }
    .notion-toggle-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      font-weight: 700;
      font-size: 14px;
      color: ${text};
      user-select: none;
      outline: none;
      list-style: none;
      -webkit-tap-highlight-color: transparent;
    }
    .notion-toggle-summary::-webkit-details-marker {
      display: none;
    }
    .notion-toggle-chevron {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: ${isDark ? '#818cf8' : '#6366f1'};
      font-size: 10px;
      flex-shrink: 0;
      transition: transform 0.15s ease;
    }
    details.notion-toggle[open] > summary .notion-toggle-chevron {
      transform: rotate(90deg);
    }
    .notion-toggle-title {
      font-size: 13.5px;
      font-weight: 700;
    }
    .notion-toggle-title-input {
      flex: 1;
      min-width: 0;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 4px;
      color: ${text};
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 700;
      padding: 2px 6px;
      margin: -2px 0;
      outline: none;
      cursor: text;
    }
    .notion-toggle-title-input:hover:not(:disabled) {
      border-color: ${border};
    }
    .notion-toggle-title-input:focus {
      background: ${isDark ? '#27272a' : '#ffffff'};
      border-color: ${isDark ? '#6366f1' : '#818cf8'};
    }
    .notion-toggle-title-input::placeholder {
      color: ${textSecondary};
      opacity: 0.65;
      font-weight: 500;
    }
    .toggle-close-btn {
      margin-left: auto;
    }
    .notion-toggle-content {
      padding-top: 10px;
      padding-left: 18px;
      border-top: 1px solid ${border};
      margin-top: 8px;
    }

    /* Bookmark Card with Persistent Close Button */
    .notion-bookmark-container {
      position: relative;
      margin: 14px 0;
      user-select: none;
    }
    .notion-bookmark {
      display: flex;
      border: 1px solid ${border};
      border-radius: 8px;
      overflow: hidden;
      text-decoration: none;
      background: ${isDark ? '#141416' : '#ffffff'};
      color: ${text};
      cursor: pointer;
      transition: border-color 0.15s ease;
    }
    .notion-bookmark:hover {
      border-color: #6366f1;
    }
    .notion-bookmark-content {
      flex: 1;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      min-width: 0;
    }
    .notion-bookmark-title {
      font-weight: 700;
      font-size: 14px;
      color: ${text};
    }
    .notion-bookmark-desc {
      font-size: 12px;
      color: ${textSecondary};
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .notion-bookmark-url {
      font-size: 11.5px;
      color: ${isDark ? '#818cf8' : '#4f46e5'};
      margin-top: 2px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .notion-bookmark-thumb {
      width: 96px;
      padding-right: 36px;
      box-sizing: border-box;
      background: ${isDark ? '#1f1f23' : '#f1f5f9'};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
      color: ${textSecondary};
      user-select: none;
      letter-spacing: 0.5px;
      border-left: 1px solid ${border};
    }
    .bookmark-close-btn {
      position: absolute;
      top: 50%;
      right: 10px;
      transform: translateY(-50%);
      z-index: 25;
    }

    /* WikiLink and Hyperlink styling */
    .ProseMirror a {
      color: #6366f1 !important;
      text-decoration: underline !important;
      font-weight: 600 !important;
    }

    .wikilink-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      background: ${isDark ? '#1e1b4b' : '#e0e7ff'};
      color: ${isDark ? '#c7d2fe' : '#4338ca'} !important;
      border: 1px solid ${isDark ? '#3730a3' : '#c7d2fe'};
      padding: 2px 8px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 13px;
      text-decoration: none !important;
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .wikilink-icon {
      font-weight: 800;
      opacity: 0.7;
    }

    .mention-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      background: ${isDark ? '#27272a' : '#f1f5f9'};
      color: ${isDark ? '#f43f5e' : '#e11d48'} !important;
      border: 1px solid ${isDark ? '#3f3f46' : '#e2e8f0'};
      padding: 2px 8px;
      border-radius: 12px;
      font-weight: 700;
      font-size: 13px;
      text-decoration: none !important;
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .mention-initials-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 8px;
      background: ${isDark ? '#f43f5e' : '#e11d48'};
      color: #ffffff;
      font-size: 9px;
      font-weight: 800;
    }

    /* === NOTION-STYLE INLINE SLASH COMMAND MENU === */
    .notion-slash-type-hint {
      position: fixed;
      pointer-events: none;
      color: ${menuMuted};
      font-size: 16px;
      opacity: 0.72;
      z-index: 40;
      user-select: none;
      white-space: nowrap;
    }

    .notion-slash-menu-shell {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 9999;
    }

    .notion-slash-menu {
      position: fixed;
      pointer-events: auto;
      width: 296px;
      max-width: calc(100vw - 24px);
      background: ${menuBg};
      border: 1px solid ${menuBorder};
      border-radius: 10px;
      box-shadow: ${menuShadow};
      overflow: hidden;
      display: flex;
      flex-direction: column;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    .notion-slash-scroll {
      max-height: 292px;
      overflow-y: auto;
      padding: 6px;
    }

    .notion-slash-scroll::-webkit-scrollbar {
      width: 6px;
    }
    .notion-slash-scroll::-webkit-scrollbar-thumb {
      background: ${isDark ? '#3f3f46' : '#cbd5e1'};
      border-radius: 3px;
    }

    .notion-slash-section-sep {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid ${menuBorder};
    }

    .notion-slash-section-title {
      font-size: 11px;
      font-weight: 600;
      color: ${menuMuted};
      padding: 4px 8px 6px 8px;
      user-select: none;
    }

    .notion-slash-item {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: ${isMobile ? '9px 10px' : '7px 9px'};
      border: 1.5px solid transparent;
      border-radius: 7px;
      background: transparent;
      color: ${text};
      cursor: pointer;
      text-align: left;
      outline: none;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
      touch-action: manipulation;
      transition: background 0.1s ease, border-color 0.1s ease;
    }

    .notion-slash-item:focus,
    .notion-slash-item:focus-visible {
      outline: none;
    }

    ${
      isMobile
        ? `
    .notion-slash-item:hover,
    .notion-slash-item.active {
      background: transparent;
      border-color: transparent;
    }
    .notion-slash-item:active {
      background: ${menuHover};
    }
    .notion-slash-footer,
    .notion-slash-tooltip {
      display: none !important;
    }
    `
        : `
    .notion-slash-item:hover {
      background: ${menuHover};
    }

    .notion-slash-item.active {
      background: ${menuHover};
      border-color: #3b82f6;
    }
    `
    }

    .notion-slash-item-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .notion-slash-icon {
      width: 24px;
      height: 24px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: ${isDark ? '#d4d4d8' : '#334155'};
      background: ${isDark ? '#27272a' : '#f1f5f9'};
      flex-shrink: 0;
    }

    .notion-slash-label {
      font-size: 13.5px;
      font-weight: 500;
      color: ${text};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .notion-slash-icon.notion-mention-avatar {
      border-radius: 999px;
      background: #f43f5e;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.2px;
    }

    .notion-slash-icon.notion-wiki-badge {
      background: ${isDark ? '#1e1b4b' : '#e0e7ff'};
      color: ${isDark ? '#c7d2fe' : '#4f46e5'};
      font-weight: 800;
    }

    .notion-slash-shortcut {
      font-size: 11px;
      color: ${menuMuted};
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      flex-shrink: 0;
    }

    .notion-slash-meta {
      font-size: 11px;
      color: ${menuMuted};
      flex-shrink: 0;
      max-width: 110px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .notion-slash-empty {
      padding: 16px 10px;
      text-align: center;
      font-size: 12.5px;
      color: ${menuMuted};
    }

    .notion-slash-footer {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border: 0;
      border-top: 1px solid ${menuBorder};
      background: ${menuBg};
      color: ${menuMuted};
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      font-family: inherit;
    }

    .notion-slash-footer:hover {
      background: ${menuHover};
      color: ${text};
    }

    .notion-slash-esc {
      font-size: 11px;
      color: ${menuMuted};
    }

    .notion-slash-tooltip {
      position: fixed;
      pointer-events: none;
      width: 176px;
      padding: 8px 10px;
      border-radius: 8px;
      background: ${menuBg};
      border: 1px solid ${menuBorder};
      box-shadow: ${menuShadow};
      color: ${text};
      font-size: 12px;
      line-height: 1.4;
      z-index: 10000;
    }
    ${safeCustomCss ? `\n    /* === CUSTOM USER CSS === */\n${safeCustomCss}` : ''}
  `;
}
