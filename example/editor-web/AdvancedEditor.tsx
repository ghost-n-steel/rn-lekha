import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useTenTap, TenTapStartKit } from '@10play/tentap-editor';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { CharacterCount } from '@tiptap/extension-character-count';
import Mention from '@tiptap/extension-mention';
import { all, createLowlight } from 'lowlight';
import { Node, mergeAttributes } from '@tiptap/core';
import { detectSmartClipboardContent } from './smartPaste';

// 1. Initialize lowlight with all syntax languages
const lowlight = createLowlight(all);

// Helper: Post message cleanly to React Native WebView or Parent Web Window
const postEditorMessage = (data: any) => {
  const json = JSON.stringify(data);
  if ((window as any).ReactNativeWebView?.postMessage) {
    (window as any).ReactNativeWebView.postMessage(json);
  } else if (window.parent && window.parent !== window) {
    window.parent.postMessage(json, '*');
  }
};

// Shared Helper: Reliable ✕ delete handler for BOTH Mobile (touch) and Desktop Web (mouse)
const attachRemoveHandler = (
  btn: HTMLElement,
  editor: any,
  getPos: (() => number | undefined) | boolean,
  fallbackNode: any
) => {
  let lastRemovedAt = 0;

  const stopPress = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const removeBlock = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();

    const now = Date.now();
    if (now - lastRemovedAt < 350) return;
    lastRemovedAt = now;

    if (typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number' && pos >= 0) {
        const liveNode = editor.state.doc.nodeAt(pos);
        const nodeSize = liveNode ? liveNode.nodeSize : fallbackNode.nodeSize;
        const tr = editor.state.tr.delete(pos, pos + nodeSize);
        editor.view.dispatch(tr);
        setTimeout(() => {
          try {
            editor.commands.focus();
          } catch (_) {}
        }, 10);
      }
    }
  };

  btn.addEventListener('pointerdown', stopPress);
  btn.addEventListener('mousedown', stopPress);
  btn.addEventListener('touchstart', stopPress, { passive: false });
  btn.addEventListener('touchend', removeBlock, { passive: false });
  btn.addEventListener('click', removeBlock);
};

// 2. Custom TipTap Node: CodeBlock with Language Dropdown, Copy Button, and ✕ Close Button
export const CustomCodeBlock = CodeBlockLowlight.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      'Shift-Enter': () => {
        if (!this.editor.isActive(this.name)) {
          return false;
        }
        return this.editor.commands.newlineInCode();
      },
    };
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      let currentNode = node;

      const dom = document.createElement('div');
      dom.className = 'code-block-wrapper';

      const header = document.createElement('div');
      header.className = 'code-block-header';
      header.contentEditable = 'false';

      const left = document.createElement('div');
      left.className = 'code-header-left';

      const badge = document.createElement('span');
      badge.className = 'code-badge-icon';
      badge.textContent = '</>';

      const select = document.createElement('select');
      select.className = 'code-lang-select';
      const languages = [
        'typescript', 'javascript', 'python', 'html', 'css', 'sql', 'json', 'bash', 'rust', 'go', 'cpp', 'markdown'
      ];
      languages.forEach((lang) => {
        const opt = document.createElement('option');
        opt.value = lang;
        opt.textContent = lang.toUpperCase();
        if (lang === (currentNode.attrs.language || 'typescript')) opt.selected = true;
        select.appendChild(opt);
      });

      const pre = document.createElement('pre');
      const code = document.createElement('code');
      const initialLang = currentNode.attrs.language || 'typescript';
      code.className = `language-${initialLang}`;
      pre.appendChild(code);

      select.addEventListener('change', (e) => {
        e.stopPropagation();
        const nextLang = select.value;
        code.className = `language-${nextLang}`;
        if (typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') {
            const liveNode = editor.state.doc.nodeAt(pos);
            if (liveNode) {
              const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
                ...liveNode.attrs,
                language: nextLang,
              });
              editor.view.dispatch(tr);

              // Release <select> focus and place/keep cursor inside this codeBlock so Enter/typing work immediately
              select.blur();
              const { from, to } = editor.state.selection;
              const startPos = pos + 1;
              const endPos = pos + 1 + liveNode.content.size;
              const insideBlock = from >= startPos && to <= endPos;
              setTimeout(() => {
                try {
                  if (insideBlock) {
                    editor.commands.focus();
                  } else {
                    editor.chain().focus().setTextSelection(endPos).run();
                  }
                } catch (_) {}
              }, 0);
            }
          }
        }
      });

      pre.addEventListener('click', (e) => {
        if (e.target === pre && typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') {
            const liveNode = editor.state.doc.nodeAt(pos);
            if (liveNode) {
              editor.chain().focus().setTextSelection(pos + 1 + liveNode.content.size).run();
            }
          }
        }
      });

      left.appendChild(badge);
      left.appendChild(select);

      const right = document.createElement('div');
      right.className = 'code-header-right';

      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-btn';
      copyBtn.type = 'button';
      copyBtn.textContent = 'Copy';
      const handleCopy = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        const liveNode = typeof pos === 'number' ? editor.state.doc.nodeAt(pos) : null;
        const text = liveNode ? liveNode.textContent : currentNode.textContent;
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text);
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
        }
      };
      copyBtn.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
      copyBtn.addEventListener('click', handleCopy);

      const removeBtn = document.createElement('button');
      removeBtn.className = 'block-close-btn';
      removeBtn.type = 'button';
      removeBtn.textContent = '✕';
      removeBtn.title = 'Remove code block';
      attachRemoveHandler(removeBtn, editor, getPos, currentNode);

      right.appendChild(copyBtn);
      right.appendChild(removeBtn);

      header.appendChild(left);
      header.appendChild(right);

      dom.appendChild(header);
      dom.appendChild(pre);

      return {
        dom,
        contentDOM: code,
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(target && (target.closest('.code-block-header') || target.closest('.block-close-btn')));
        },
        update(updatedNode) {
          if (updatedNode.type !== currentNode.type) return false;
          currentNode = updatedNode;
          const lang = updatedNode.attrs.language || 'typescript';
          select.value = lang;
          code.className = `language-${lang}`;
          return true;
        },
      };
    };
  },
});

// 3. Custom TipTap Node: YouTube with Mobile Thumbnail, Summary Card & Persistent ✕ Close Button
export const CustomYouTube = Node.create({
  name: 'youtubeCard',
  group: 'block',
  atom: true,
  selectable: false,
  draggable: false,
  addAttributes() {
    return {
      src: { default: '' },
      videoId: { default: '' },
      title: { default: 'YouTube Video' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div.youtube-preview-card',
        getAttrs: (element) => ({
          src: (element as HTMLElement).getAttribute('data-src') || '',
          videoId: (element as HTMLElement).getAttribute('data-video-id') || '',
          title: (element as HTMLElement).getAttribute('data-title') || 'YouTube Video',
        }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const videoId = node.attrs.videoId || '';
    const src = node.attrs.src || '';
    const title = node.attrs.title || 'YouTube Video';
    const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';

    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'youtube-preview-card',
        'data-src': src,
        'data-video-id': videoId,
        'data-title': title,
        contenteditable: 'false',
      }),
      [
        'div',
        { class: 'youtube-card-header' },
        ['span', { class: 'youtube-logo-badge' }, '▶ YouTube Video'],
        ['button', { class: 'block-close-btn', type: 'button' }, '✕'],
      ],
      [
        'div',
        { class: 'youtube-thumb-wrapper' },
        ['img', { class: 'youtube-thumb-img', src: thumbUrl, alt: title, loading: 'lazy' }],
        ['div', { class: 'youtube-play-overlay' }, ['div', { class: 'youtube-play-triangle' }]],
      ],
      [
        'div',
        { class: 'youtube-card-info' },
        ['div', { class: 'youtube-card-title' }, title],
        ['div', { class: 'youtube-card-url' }, src],
      ],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = 'youtube-preview-card';
      dom.contentEditable = 'false';

      const videoId = node.attrs.videoId;
      const src = node.attrs.src;
      const title = node.attrs.title || (videoId ? `YouTube Video (${videoId})` : 'YouTube Video');
      const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';

      const header = document.createElement('div');
      header.className = 'youtube-card-header';

      const badge = document.createElement('span');
      badge.className = 'youtube-logo-badge';
      badge.textContent = '▶ YouTube';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove video';
      attachRemoveHandler(closeBtn, editor, getPos, node);

      header.appendChild(badge);
      header.appendChild(closeBtn);

      const thumbWrapper = document.createElement('div');
      thumbWrapper.className = 'youtube-thumb-wrapper';

      const img = document.createElement('img');
      img.className = 'youtube-thumb-img';
      img.src = thumbUrl;
      img.alt = title;

      const playOverlay = document.createElement('div');
      playOverlay.className = 'youtube-play-overlay';
      const playIcon = document.createElement('div');
      playIcon.className = 'youtube-play-triangle';
      playOverlay.appendChild(playIcon);

      thumbWrapper.appendChild(img);
      thumbWrapper.appendChild(playOverlay);

      thumbWrapper.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!videoId) return;
        thumbWrapper.innerHTML = '';
        const iframe = document.createElement('iframe');
        iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`;
        iframe.title = title;
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen = true;
        iframe.className = 'youtube-active-iframe';
        thumbWrapper.appendChild(iframe);
      });

      const info = document.createElement('div');
      info.className = 'youtube-card-info';

      const titleEl = document.createElement('div');
      titleEl.className = 'youtube-card-title';
      titleEl.textContent = title;

      const urlEl = document.createElement('div');
      urlEl.className = 'youtube-card-url';
      urlEl.textContent = `🔗 ${src}`;
      urlEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (src) {
          postEditorMessage({ type: 'OPEN_URL', url: src });
        }
      });

      info.appendChild(titleEl);
      info.appendChild(urlEl);

      dom.appendChild(header);
      dom.appendChild(thumbWrapper);
      dom.appendChild(info);

      return {
        dom,
        stopEvent: () => true,
        ignoreMutation: () => true,
      };
    };
  },
});

// 4. Custom TipTap Node: Callout with Persistent ✕ Close Button
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      type: { default: 'info' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div.notion-callout',
        getAttrs: (element) => ({
          type: (element as HTMLElement).getAttribute('data-type') || 'info',
        }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: `notion-callout ${node.attrs.type}`,
        'data-type': node.attrs.type,
      }),
      ['span', { class: 'notion-callout-badge', contenteditable: 'false' }, 'ℹ'],
      ['div', { class: 'notion-callout-body' }, 0],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = `notion-callout ${node.attrs.type || 'info'}`;

      const badge = document.createElement('span');
      badge.className = 'notion-callout-badge';
      badge.contentEditable = 'false';
      badge.textContent = 'ℹ';

      const body = document.createElement('div');
      body.className = 'notion-callout-body';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn callout-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove callout';
      closeBtn.contentEditable = 'false';
      attachRemoveHandler(closeBtn, editor, getPos, node);

      dom.appendChild(badge);
      dom.appendChild(body);
      dom.appendChild(closeBtn);

      return {
        dom,
        contentDOM: body,
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(target && target.closest('.block-close-btn'));
        },
      };
    };
  },
});

// 5. Custom TipTap Node: Bookmark with Persistent ✕ Close Button
export const Bookmark = Node.create({
  name: 'bookmark',
  group: 'block',
  atom: true,
  selectable: false,
  draggable: false,
  addAttributes() {
    return {
      url: { default: '' },
      title: { default: '' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div.notion-bookmark-container',
        getAttrs: (element) => ({
          url: (element as HTMLElement).getAttribute('data-url') || '',
          title: (element as HTMLElement).getAttribute('data-title') || '',
        }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const url = node.attrs.url || '';
    const title = node.attrs.title || url;
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'notion-bookmark-container',
        'data-url': url,
        'data-title': title,
        contenteditable: 'false',
      }),
      [
        'div',
        { class: 'notion-bookmark' },
        [
          'div',
          { class: 'notion-bookmark-content' },
          ['div', { class: 'notion-bookmark-title' }, title],
          ['div', { class: 'notion-bookmark-url' }, `🔗 ${url}`],
        ],
        ['div', { class: 'notion-bookmark-thumb' }, 'WEB'],
      ],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = 'notion-bookmark-container';
      dom.contentEditable = 'false';

      const url = node.attrs.url || '';
      const title = node.attrs.title || url;

      const card = document.createElement('div');
      card.className = 'notion-bookmark';
      card.setAttribute('role', 'link');
      card.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (url) {
          postEditorMessage({ type: 'OPEN_URL', url });
        }
      });

      const content = document.createElement('div');
      content.className = 'notion-bookmark-content';

      const titleEl = document.createElement('div');
      titleEl.className = 'notion-bookmark-title';
      titleEl.textContent = title;

      const descEl = document.createElement('div');
      descEl.className = 'notion-bookmark-desc';
      descEl.textContent = url;

      const urlEl = document.createElement('div');
      urlEl.className = 'notion-bookmark-url';
      urlEl.textContent = `🔗 ${url}`;

      content.appendChild(titleEl);
      content.appendChild(descEl);
      content.appendChild(urlEl);

      const thumb = document.createElement('div');
      thumb.className = 'notion-bookmark-thumb';
      thumb.textContent = 'WEB';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn bookmark-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove bookmark';
      attachRemoveHandler(closeBtn, editor, getPos, node);

      card.appendChild(content);
      card.appendChild(thumb);
      dom.appendChild(card);
      dom.appendChild(closeBtn);

      return {
        dom,
        stopEvent: () => true,
        ignoreMutation: () => true,
      };
    };
  },
});

// 6. Custom TipTap Node: Toggle Accordion with Persistent ✕ Close Button
export const Toggle = Node.create({
  name: 'toggle',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML() {
    return [{ tag: 'details.notion-toggle' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'details',
      mergeAttributes(HTMLAttributes, { class: 'notion-toggle', open: 'true' }),
      [
        'summary',
        { class: 'notion-toggle-summary', contenteditable: 'false' },
        ['span', { style: 'color:#6366f1;font-size:10px;' }, '▶'],
        ['span', { class: 'notion-toggle-title' }, 'Toggle Section'],
      ],
      ['div', { class: 'notion-toggle-content' }, 0],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('details');
      dom.className = 'notion-toggle';
      dom.open = true;

      const summary = document.createElement('summary');
      summary.className = 'notion-toggle-summary';
      summary.contentEditable = 'false';

      const summaryLeft = document.createElement('div');
      summaryLeft.style.display = 'flex';
      summaryLeft.style.alignItems = 'center';
      summaryLeft.style.gap = '8px';

      const icon = document.createElement('span');
      icon.style.color = '#6366f1';
      icon.style.fontSize = '10px';
      icon.textContent = '▶';

      const title = document.createElement('span');
      title.className = 'notion-toggle-title';
      title.textContent = 'Toggle Section';

      summaryLeft.appendChild(icon);
      summaryLeft.appendChild(title);

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn toggle-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove toggle';
      attachRemoveHandler(closeBtn, editor, getPos, node);

      summary.appendChild(summaryLeft);
      summary.appendChild(closeBtn);

      const content = document.createElement('div');
      content.className = 'notion-toggle-content';

      dom.appendChild(summary);
      dom.appendChild(content);

      return {
        dom,
        contentDOM: content,
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(target && target.closest('.block-close-btn'));
        },
      };
    };
  },
});

// 7. Custom TipTap Node: Internal WikiLink Node
export const WikiLinkNode = Node.create({
  name: 'wikiLink',
  group: 'inline',
  inline: true,
  selectable: true,
  atom: true,
  addAttributes() {
    return {
      title: { default: '' },
      pageId: { default: '' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'span[data-wikilink]',
        getAttrs: (element) => ({
          title: (element as HTMLElement).getAttribute('data-wikilink') || '',
          pageId: (element as HTMLElement).getAttribute('data-page-id') || '',
        }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: 'wikilink-chip',
        'data-wikilink': node.attrs.title || '',
        'data-page-id': node.attrs.pageId || '',
        contenteditable: 'false',
      }),
      ['span', { class: 'wikilink-icon' }, '#'],
      node.attrs.title || '',
    ];
  },
});

interface SlashMenuItem {
  id: string;
  label: string;
  description: string;
  category: 'Basic blocks' | 'Blocks' | 'Media';
  iconText: string;
  shortcut?: string;
}

const SLASH_MENU_ITEMS: SlashMenuItem[] = [
  {
    id: 'text',
    label: 'Text',
    description: 'Just start writing with plain text',
    category: 'Basic blocks',
    iconText: 'T',
  },
  {
    id: 'h1',
    label: 'Heading 1',
    description: 'Big section heading',
    category: 'Basic blocks',
    iconText: 'H1',
    shortcut: '#',
  },
  {
    id: 'h2',
    label: 'Heading 2',
    description: 'Medium section heading',
    category: 'Basic blocks',
    iconText: 'H2',
    shortcut: '##',
  },
  {
    id: 'h3',
    label: 'Heading 3',
    description: 'Small section heading',
    category: 'Basic blocks',
    iconText: 'H3',
    shortcut: '###',
  },
  {
    id: 'bullet',
    label: 'Bulleted list',
    description: 'Create a simple bulleted list',
    category: 'Basic blocks',
    iconText: '•',
    shortcut: '-',
  },
  {
    id: 'ordered',
    label: 'Numbered list',
    description: 'Create a list with numbering',
    category: 'Basic blocks',
    iconText: '1.',
    shortcut: '1.',
  },
  {
    id: 'task',
    label: 'To-do list',
    description: 'Track tasks with a to-do list',
    category: 'Basic blocks',
    iconText: '☑',
    shortcut: '[]',
  },
  {
    id: 'quote',
    label: 'Quote',
    description: 'Capture a quote',
    category: 'Basic blocks',
    iconText: '”',
    shortcut: '>',
  },
  {
    id: 'code',
    label: 'Code block',
    description: 'Write code with syntax highlighting',
    category: 'Blocks',
    iconText: '</>',
    shortcut: '```',
  },
  {
    id: 'callout',
    label: 'Callout',
    description: 'Make writing stand out',
    category: 'Blocks',
    iconText: 'ℹ',
  },
  {
    id: 'toggle',
    label: 'Toggle list',
    description: 'Toggles can hide and show content',
    category: 'Blocks',
    iconText: '▶',
  },
  {
    id: 'bookmark',
    label: 'Web bookmark',
    description: 'Save a link as a visual card',
    category: 'Media',
    iconText: 'URL',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    description: 'Embed a YouTube video',
    category: 'Media',
    iconText: 'VID',
  },
];

interface MentionOption {
  id: string;
  name: string;
  role: string;
  initials: string;
}

interface WikiLinkOption {
  id: string;
  title: string;
  category: string;
  pageId: string;
}

const DEFAULT_MENTIONS: MentionOption[] = [
  { id: 'alex', name: 'Alex Rivera', role: 'Lead Architect', initials: 'AR' },
  { id: 'sarah', name: 'Sarah Chen', role: 'Product Design', initials: 'SC' },
  { id: 'david', name: 'David Kim', role: 'Frontend Engineer', initials: 'DK' },
  { id: 'elena', name: 'Elena Rostova', role: 'QA & Testing', initials: 'ER' },
  { id: 'today', name: 'Today', role: 'Date Anchor', initials: 'TD' },
  { id: 'tomorrow', name: 'Tomorrow', role: 'Due Date', initials: 'TM' },
];

const DEFAULT_WIKILINKS: WikiLinkOption[] = [
  { id: '1', title: 'Product Roadmap 2026', category: 'Planning', pageId: 'roadmap-2026' },
  { id: '2', title: 'Design System & Tokens', category: 'Design', pageId: 'design-system' },
  { id: '3', title: 'Architecture & Tech Stack', category: 'Engineering', pageId: 'tech-stack' },
  { id: '4', title: 'Sprint Review Notes', category: 'Meetings', pageId: 'sprint-review' },
  { id: '5', title: 'Security & Auth Specification', category: 'DevOps', pageId: 'security-spec' },
];

type InlineMenuMode = 'slash' | 'mention' | 'wikilink';

interface InlineMenuItem {
  id: string;
  label: string;
  description: string;
  category: string;
  iconText: string;
  shortcut?: string;
  meta?: string;
  mention?: MentionOption;
  wikiLink?: WikiLinkOption;
}

interface InlinePopupState {
  open: boolean;
  mode: InlineMenuMode;
  triggerChar: '/' | '@' | '[[' | '#' | null;
  query: string;
  startPos: number;
  left: number;
  top: number;
  above: boolean;
  caretRight: number;
  caretTop: number;
  caretBottom: number;
  lineHeight: number;
}

const INITIAL_MENU_STATE: InlinePopupState = {
  open: false,
  mode: 'slash',
  triggerChar: null,
  query: '',
  startPos: -1,
  left: 24,
  top: 64,
  above: false,
  caretRight: 24,
  caretTop: 24,
  caretBottom: 48,
  lineHeight: 24,
};

export const AdvancedEditor: React.FC = () => {
  const [menuState, setMenuState] = useState<InlinePopupState>(INITIAL_MENU_STATE);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [tooltipTop, setTooltipTop] = useState<number | null>(null);
  const [mentionOptions, setMentionOptions] = useState<MentionOption[]>(DEFAULT_MENTIONS);
  const [wikiLinkOptions, setWikiLinkOptions] = useState<WikiLinkOption[]>(DEFAULT_WIKILINKS);

  const menuStateRef = useRef<InlinePopupState>(INITIAL_MENU_STATE);
  const selectedIndexRef = useRef(0);
  const filteredItemsRef = useRef<InlineMenuItem[]>([]);
  const dismissedTriggerRef = useRef<{ mode: InlineMenuMode; startPos: number } | null>(null);
  const manualMenuLockRef = useRef<{ mode: 'mention' | 'wikilink'; startPos: number } | null>(null);
  const menuCardRef = useRef<HTMLDivElement | null>(null);
  const execMenuActionRef = useRef<(item: InlineMenuItem) => void>(() => {});
  const editorRef = useRef<any>(null);
  const mentionOptionsRef = useRef<MentionOption[]>(DEFAULT_MENTIONS);
  const wikiLinkOptionsRef = useRef<WikiLinkOption[]>(DEFAULT_WIKILINKS);

  const q = menuState.query.trim().toLowerCase();

  const filteredItems: InlineMenuItem[] =
    menuState.mode === 'mention'
      ? mentionOptions
          .filter(
            (m) =>
              !q ||
              m.name.toLowerCase().includes(q) ||
              m.role.toLowerCase().includes(q)
          )
          .map((m) => ({
            id: m.id,
            label: m.name,
            description: `Mention @${m.name} (${m.role})`,
            category: 'Mention member',
            iconText: m.initials,
            meta: m.role,
            mention: m,
          }))
      : menuState.mode === 'wikilink'
      ? wikiLinkOptions
          .filter(
            (w) =>
              !q ||
              w.title.toLowerCase().includes(q) ||
              w.category.toLowerCase().includes(q)
          )
          .map((w) => ({
            id: w.id,
            label: w.title,
            description: `Link note / page: ${w.title} (${w.category})`,
            category: 'Link note / page',
            iconText: '#',
            meta: w.category,
            wikiLink: w,
          }))
      : SLASH_MENU_ITEMS.filter((item) => {
          if (!q) return true;
          return (
            item.label.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            (item.shortcut && item.shortcut.includes(q))
          );
        });

  menuStateRef.current = menuState;
  mentionOptionsRef.current = mentionOptions;
  wikiLinkOptionsRef.current = wikiLinkOptions;
  filteredItemsRef.current = filteredItems;
  selectedIndexRef.current = Math.min(
    selectedIndex,
    Math.max(0, filteredItems.length - 1)
  );

  const closeInlineMenu = (rememberPos: boolean = false) => {
    manualMenuLockRef.current = null;
    if (
      rememberPos &&
      menuStateRef.current.triggerChar !== null &&
      menuStateRef.current.startPos >= 0
    ) {
      dismissedTriggerRef.current = {
        mode: menuStateRef.current.mode,
        startPos: menuStateRef.current.startPos,
      };
    }
    setMenuState(INITIAL_MENU_STATE);
  };

  const editor = useTenTap({
    bridges: [...TenTapStartKit],
    tiptapOptions: {
      extensions: [
        CustomYouTube,
        CustomCodeBlock.configure({
          lowlight,
          defaultLanguage: 'typescript',
        }),
        Callout,
        Bookmark,
        Toggle,
        WikiLinkNode,
        Mention.configure({
          HTMLAttributes: {
            class: 'mention-chip',
          },
          renderLabel({ node }) {
            return `@${node.attrs.label ?? node.attrs.id}`;
          },
        }),
        CharacterCount.configure(),
      ],
      editorProps: {
        attributes: {
          spellcheck: 'false',
        },
        handlePaste: (_view: any, event: ClipboardEvent) => {
          const activeEditor = editorRef.current;
          if (!activeEditor || !event?.clipboardData) return false;
          if (activeEditor.isActive('codeBlock')) return false;

          const plain = event.clipboardData.getData('text/plain') || '';
          const html = event.clipboardData.getData('text/html') || '';
          const vscodeEditorData = event.clipboardData.getData('vscode-editor-data') || '';

          const smartResult = detectSmartClipboardContent({
            plain,
            html,
            vscodeEditorData,
            lowlight,
            mentions: mentionOptionsRef.current,
            wikiLinks: wikiLinkOptionsRef.current,
          });

          if (!smartResult) return false;
          event.preventDefault();

          if (smartResult.kind === 'html') {
            activeEditor.chain().focus().insertContent(smartResult.html).run();
            return true;
          }
          if (smartResult.kind === 'json') {
            activeEditor.chain().focus().insertContent(smartResult.json).run();
            return true;
          }
          if (smartResult.kind === 'code') {
            activeEditor
              .chain()
              .focus()
              .insertContent([
                {
                  type: 'codeBlock',
                  attrs: { language: smartResult.language },
                  content: [{ type: 'text', text: smartResult.code }],
                },
                { type: 'paragraph' },
              ])
              .run();
            return true;
          }
          return false;
        },
        handleKeyDown: (_view: any, event: KeyboardEvent) => {
          if (!menuStateRef.current.open) return false;
          const items = filteredItemsRef.current;

          if (event.key === 'Escape') {
            event.preventDefault();
            closeInlineMenu(true);
            return true;
          }

          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (items.length > 0) {
              setSelectedIndex((prev) => (prev + 1) % items.length);
            }
            return true;
          }

          if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (items.length > 0) {
              setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
            }
            return true;
          }

          if (event.key === 'Enter') {
            const chosen = items[selectedIndexRef.current];
            if (chosen) {
              event.preventDefault();
              execMenuActionRef.current(chosen);
              return true;
            }
          }

          return false;
        },
      },
    },
  });

  editorRef.current = editor;

  // Keep selected item scrolled into view & align side tooltip vertically
  useEffect(() => {
    if (!menuState.open || !menuCardRef.current) {
      setTooltipTop(null);
      return;
    }
    const activeEl = menuCardRef.current.querySelector(
      `[data-slash-index="${selectedIndexRef.current}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
      const rect = activeEl.getBoundingClientRect();
      setTooltipTop(rect.top);
    } else {
      setTooltipTop(null);
    }
  }, [menuState.open, menuState.mode, menuState.query, selectedIndex, filteredItems.length]);

  useEffect(() => {
    if (!editor) return;

    (window as any).tiptapEditor = editor;

    // Helper: Focus inside the codeBlock immediately preceding the trailing paragraph
    const focusInsertedCodeBlock = (chain: any) =>
      chain.command(({ tr, commands }: any) => {
        const { $from } = tr.selection;
        if ($from.depth > 0) {
          const prevPos = $from.before($from.depth) - 1;
          if (prevPos > 0) {
            const resolved = tr.doc.resolve(prevPos);
            if (resolved.parent.type.name === 'codeBlock') {
              return commands.setTextSelection(prevPos);
            }
          }
        }
        return true;
      });

    // Helper: Find trigger range via ProseMirror state
    const getTriggerRange = (triggerChar: string) => {
      const { state } = editor;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(Math.max(0, from - 30), from, '\n');
      const idx = textBefore.lastIndexOf(triggerChar);
      if (idx !== -1 && (idx === 0 || /\s/.test(textBefore[idx - 1]))) {
        return {
          from: from - (textBefore.length - idx),
          to: from,
        };
      }
      return null;
    };

    (window as any).tiptapDeleteTrigger = (triggerChar: string) => {
      const range = getTriggerRange(triggerChar);
      if (range) {
        editor.chain().focus().deleteRange(range).run();
        return true;
      }
      editor.commands.focus();
      return false;
    };

    // Sync custom mentions & wikiLinks props from RN/Web host
    (window as any).tiptapSetSuggestions = (payload: {
      mentions?: MentionOption[];
      wikiLinks?: WikiLinkOption[];
    }) => {
      if (Array.isArray(payload?.mentions)) {
        setMentionOptions(payload.mentions);
      }
      if (Array.isArray(payload?.wikiLinks)) {
        setWikiLinkOptions(payload.wikiLinks);
      }
    };

    const computePopupGeometry = (anchorPos: number, caretPos: number) => {
      let startCoords = { left: 24, top: 24, bottom: 48, right: 24 };
      let caretCoords = { left: 24, top: 24, bottom: 48, right: 24 };
      try {
        startCoords = editor.view.coordsAtPos(anchorPos);
        caretCoords = editor.view.coordsAtPos(caretPos);
      } catch (_) {}
      const menuWidth = Math.min(296, Math.max(220, window.innerWidth - 24));
      const estimatedHeight = 320;
      const spaceBelow = window.innerHeight - caretCoords.bottom;
      const openAbove = spaceBelow < estimatedHeight && startCoords.top > estimatedHeight;
      const left = Math.max(
        12,
        Math.min(startCoords.left, window.innerWidth - menuWidth - 12)
      );
      const top = openAbove
        ? Math.max(12, startCoords.top - estimatedHeight - 6)
        : caretCoords.bottom + 6;
      return {
        left,
        top,
        above: openAbove,
        caretRight: caretCoords.right,
        caretTop: caretCoords.top,
        caretBottom: caretCoords.bottom,
        lineHeight: Math.max(18, caretCoords.bottom - caretCoords.top),
      };
    };

    const openManualInlineMenu = (mode: 'mention' | 'wikilink') => {
      editor.commands.focus();
      const from = editor.state.selection.from;
      dismissedTriggerRef.current = null;
      manualMenuLockRef.current = { mode, startPos: from };
      const geo = computePopupGeometry(from, from);
      setSelectedIndex(0);
      setMenuState({
        open: true,
        mode,
        triggerChar: null,
        query: '',
        startPos: from,
        ...geo,
      });
    };

    (window as any).tiptapOpenMentionMenu = () => openManualInlineMenu('mention');
    (window as any).tiptapOpenWikiLinkMenu = () => openManualInlineMenu('wikilink');

    // Helper: Atomic Menu Action execution (guarantees trigger characters & query NEVER stay behind)
    const runMenuAction = (item: InlineMenuItem) => {
      const activePopup = menuStateRef.current;
      dismissedTriggerRef.current = null;
      manualMenuLockRef.current = null;
      setMenuState(INITIAL_MENU_STATE);

      const getActiveRange = () => {
        if (activePopup.triggerChar && activePopup.startPos >= 0) {
          const to = editor.state.selection.from;
          if (to >= activePopup.startPos) {
            return { from: activePopup.startPos, to };
          }
        }
        return null;
      };

      if (activePopup.mode === 'mention' && item.mention) {
        const range = getActiveRange() || getTriggerRange('@');
        const chain = editor.chain().focus();
        if (range) chain.deleteRange(range);
        chain
          .insertContent([
            {
              type: 'mention',
              attrs: { id: item.mention.id, label: item.mention.name },
            },
            { type: 'text', text: ' ' },
          ])
          .run();
        return;
      }

      if (activePopup.mode === 'wikilink' && item.wikiLink) {
        const range = getActiveRange() || getTriggerRange('[[') || getTriggerRange('#');
        const chain = editor.chain().focus();
        if (range) chain.deleteRange(range);
        chain
          .insertContent([
            {
              type: 'wikiLink',
              attrs: { title: item.wikiLink.title, pageId: item.wikiLink.pageId },
            },
            { type: 'text', text: ' ' },
          ])
          .run();
        return;
      }

      const actionId = item.id;
      const range = getActiveRange() || getTriggerRange('/');
      if (actionId === 'bookmark') {
        if (range) editor.chain().focus().deleteRange(range).run();
        postEditorMessage({ type: 'OPEN_BOOKMARK_MODAL' });
        return;
      }
      if (actionId === 'youtube') {
        if (range) editor.chain().focus().deleteRange(range).run();
        postEditorMessage({ type: 'OPEN_YOUTUBE_MODAL' });
        return;
      }

      const chain = editor.chain().focus();
      if (range) {
        chain.deleteRange(range);
      }

      switch (actionId) {
        case 'text':
          chain.setParagraph().run();
          break;
        case 'h1':
          chain.toggleHeading({ level: 1 }).run();
          break;
        case 'h2':
          chain.toggleHeading({ level: 2 }).run();
          break;
        case 'h3':
          chain.toggleHeading({ level: 3 }).run();
          break;
        case 'bullet':
          chain.toggleBulletList().run();
          break;
        case 'ordered':
          chain.toggleOrderedList().run();
          break;
        case 'task':
          chain.toggleTaskList().run();
          break;
        case 'quote':
          chain.toggleBlockquote().run();
          break;
        case 'code':
          focusInsertedCodeBlock(
            chain.insertContent([
              { type: 'codeBlock', attrs: { language: 'typescript' } },
              { type: 'paragraph' },
            ])
          ).run();
          break;
        case 'callout':
          chain.insertContent([
            { type: 'callout', attrs: { type: 'info' }, content: [{ type: 'paragraph' }] },
            { type: 'paragraph' },
          ]).run();
          break;
        case 'toggle':
          chain.insertContent([
            { type: 'toggle', content: [{ type: 'paragraph' }] },
            { type: 'paragraph' },
          ]).run();
          break;
        default:
          chain.run();
          break;
      }
    };

    execMenuActionRef.current = runMenuAction;
    (window as any).tiptapExecSlashAction = (actionId: string) => {
      const found = SLASH_MENU_ITEMS.find((i) => i.id === actionId);
      if (found) runMenuAction(found);
    };

    // Helper: Insert YouTube preview card
    (window as any).tiptapInsertYoutube = (url: string, title?: string) => {
      let videoId = '';
      if (url.includes('youtu.be/')) {
        videoId = url.split('youtu.be/')[1]?.split(/[?&#]/)[0] || '';
      } else if (url.includes('youtube.com/watch')) {
        const match = url.match(/[?&]v=([^&#]+)/);
        videoId = match ? match[1] : '';
      } else if (url.includes('youtube.com/shorts/')) {
        videoId = url.split('youtube.com/shorts/')[1]?.split(/[?&#]/)[0] || '';
      } else if (url.includes('youtube.com/embed/')) {
        videoId = url.split('youtube.com/embed/')[1]?.split(/[?&#]/)[0] || '';
      }

      const displayTitle = title || (videoId ? `YouTube Video • ${videoId}` : 'YouTube Video');

      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'youtubeCard',
            attrs: {
              src: url,
              videoId,
              title: displayTitle,
            },
          },
          { type: 'paragraph' },
        ])
        .run();
    };

    // Helper: Insert CodeBlock and place cursor directly inside it
    (window as any).tiptapInsertCodeBlock = (language: string = 'typescript') => {
      focusInsertedCodeBlock(
        editor
          .chain()
          .focus()
          .insertContent([
            {
              type: 'codeBlock',
              attrs: { language },
            },
            { type: 'paragraph' },
          ])
      ).run();
    };

    // Helper: Insert Callout
    (window as any).tiptapInsertCallout = (type: string = 'info') => {
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'callout',
            attrs: { type },
            content: [{ type: 'paragraph' }],
          },
          { type: 'paragraph' },
        ])
        .run();
    };

    // Helper: Insert Bookmark
    (window as any).tiptapInsertBookmark = (url: string, title?: string) => {
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'bookmark',
            attrs: {
              url,
              title: title || url,
            },
          },
          { type: 'paragraph' },
        ])
        .run();
    };

    // Helper: Insert Toggle
    (window as any).tiptapInsertToggle = () => {
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'toggle',
            content: [{ type: 'paragraph' }],
          },
          { type: 'paragraph' },
        ])
        .run();
    };

    // Helper: Insert Mention
    (window as any).tiptapInsertMention = (item: { id: string; name: string }) => {
      const range = getTriggerRange('@');
      const chain = editor.chain().focus();
      if (range) {
        chain.deleteRange(range);
      }
      chain
        .insertContent([
          {
            type: 'mention',
            attrs: { id: item.id, label: item.name },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
    };

    // Helper: Insert WikiLink
    (window as any).tiptapInsertWikiLink = (title: string, pageId: string) => {
      const range = getTriggerRange('[[');
      const chain = editor.chain().focus();
      if (range) {
        chain.deleteRange(range);
      }
      chain
        .insertContent([
          {
            type: 'wikiLink',
            attrs: { title, pageId },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
    };

    // Global click listener: internal links, mentions, outside click for slash menu, and empty-space clicks
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      if (menuStateRef.current.open && !target.closest('.notion-slash-menu-shell')) {
        closeInlineMenu(true);
      }

      const wikiEl = target.closest('.wikilink-chip');
      if (wikiEl) {
        const title = wikiEl.getAttribute('data-wikilink') || wikiEl.textContent;
        postEditorMessage({ type: 'WIKILINK_CLICK', title });
        return;
      }

      const mentionEl = target.closest('.mention-chip');
      if (mentionEl) {
        const id = mentionEl.getAttribute('data-id');
        const label = mentionEl.textContent;
        postEditorMessage({ type: 'MENTION_CLICK', id, label });
        return;
      }

      // Empty space click below blocks (place cursor at end)
      const rootDom = editor.view.dom;
      if (
        target === rootDom ||
        target === document.documentElement ||
        target === document.body ||
        target.classList.contains('ProseMirror')
      ) {
        const lastEl = rootDom.lastElementChild;
        if (lastEl) {
          const lastRect = lastEl.getBoundingClientRect();
          if (e.clientY > lastRect.bottom) {
            const { state } = editor;
            const lastDocChild = state.doc.lastChild;
            if (!lastDocChild || lastDocChild.type.name !== 'paragraph' || lastDocChild.textContent.trim().length > 0) {
              editor.commands.insertContentAt(state.doc.content.size, { type: 'paragraph' });
            }
            editor.commands.focus('end');
          }
        }
      }
    };

    document.addEventListener('click', handleDocumentClick);

    // Live Metrics & Trigger Detector
    const reportStatsAndTriggers = () => {
      const words = editor.storage.characterCount?.words() ?? 0;
      const chars = editor.storage.characterCount?.characters() ?? 0;

      const { state } = editor;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(Math.max(0, from - 30), from, '\n');

      postEditorMessage({
        type: 'EDITOR_STATS',
        words,
        chars,
      });

      // Keep toolbar-opened Mention / WikiLink menu pinned if cursor hasn't moved away
      if (manualMenuLockRef.current && manualMenuLockRef.current.startPos === from) {
        return;
      }
      manualMenuLockRef.current = null;

      // Detect nearest active Notion-style inline trigger: [[, #, @, or /
      const insideCodeBlock = editor.isActive('codeBlock');
      const candidates: {
        mode: InlineMenuMode;
        triggerChar: '/' | '@' | '[[' | '#';
        idx: number;
        len: number;
      }[] = [];

      if (!insideCodeBlock) {
        const wikiIdx = textBefore.lastIndexOf('[[');
        if (wikiIdx !== -1 && !textBefore.substring(wikiIdx).includes(']]')) {
          const wq = textBefore.substring(wikiIdx + 2);
          if (!wq.includes('\n')) {
            candidates.push({ mode: 'wikilink', triggerChar: '[[', idx: wikiIdx, len: 2 });
          }
        }

        const hashIdx = textBefore.lastIndexOf('#');
        if (
          hashIdx !== -1 &&
          (hashIdx === 0 || /\s/.test(textBefore[hashIdx - 1])) &&
          textBefore[hashIdx - 1] !== '#'
        ) {
          const hq = textBefore.substring(hashIdx + 1);
          if (!hq.includes(' ') && !hq.includes('\n') && !hq.startsWith('#')) {
            candidates.push({ mode: 'wikilink', triggerChar: '#', idx: hashIdx, len: 1 });
          }
        }

        const atIdx = textBefore.lastIndexOf('@');
        if (atIdx !== -1 && (atIdx === 0 || /\s/.test(textBefore[atIdx - 1]))) {
          const mq = textBefore.substring(atIdx + 1);
          if (!mq.includes(' ') && !mq.includes('\n')) {
            candidates.push({ mode: 'mention', triggerChar: '@', idx: atIdx, len: 1 });
          }
        }

        const slashIdx = textBefore.lastIndexOf('/');
        if (slashIdx !== -1 && (slashIdx === 0 || /\s/.test(textBefore[slashIdx - 1]))) {
          const sq = textBefore.substring(slashIdx + 1);
          if (!sq.includes(' ') && !sq.includes('\n')) {
            candidates.push({ mode: 'slash', triggerChar: '/', idx: slashIdx, len: 1 });
          }
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => b.idx - a.idx);
        const winner = candidates[0];
        const query = textBefore.substring(winner.idx + winner.len);
        const startPos = from - (textBefore.length - winner.idx);

        if (
          dismissedTriggerRef.current &&
          dismissedTriggerRef.current.mode === winner.mode &&
          dismissedTriggerRef.current.startPos === startPos
        ) {
          return;
        }
        dismissedTriggerRef.current = null;

        try {
          const geo = computePopupGeometry(startPos, from);
          setMenuState((prev) => {
            if (prev.query !== query || prev.mode !== winner.mode || !prev.open) {
              setSelectedIndex(0);
            }
            return {
              open: true,
              mode: winner.mode,
              triggerChar: winner.triggerChar,
              query,
              startPos,
              ...geo,
            };
          });
        } catch (_) {}
        return;
      }

      dismissedTriggerRef.current = null;
      setMenuState(INITIAL_MENU_STATE);
    };

    editor.on('update', reportStatsAndTriggers);
    editor.on('selectionUpdate', reportStatsAndTriggers);

    postEditorMessage({ type: 'EDITOR_READY' });
    setTimeout(reportStatsAndTriggers, 200);

    return () => {
      document.removeEventListener('click', handleDocumentClick);
      editor.off('update', reportStatsAndTriggers);
      editor.off('selectionUpdate', reportStatsAndTriggers);
    };
  }, [editor]);

  // Group filtered items preserving section order
  const sectionOrder =
    menuState.mode === 'mention'
      ? ['Mention member']
      : menuState.mode === 'wikilink'
      ? ['Link note / page']
      : ['Basic blocks', 'Blocks', 'Media'];

  const sections: { title: string; items: { item: InlineMenuItem; flatIndex: number }[] }[] = [];
  let runningIdx = 0;
  for (const cat of sectionOrder) {
    const groupItems = filteredItems.filter((it) => it.category === cat);
    if (groupItems.length > 0) {
      sections.push({
        title: cat,
        items: groupItems.map((item) => ({ item, flatIndex: runningIdx++ })),
      });
    }
  }

  const activeItem = filteredItems[selectedIndexRef.current];
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 800;
  const menuWidth = Math.min(296, Math.max(220, viewportWidth - 24));
  const tooltipWidth = 176;
  const canShowTooltipRight = menuState.left + menuWidth + 8 + tooltipWidth + 12 <= viewportWidth;
  const canShowTooltipLeft = menuState.left - 8 - tooltipWidth >= 12;
  const showTooltip = canShowTooltipRight || canShowTooltipLeft;
  const tooltipLeft = canShowTooltipRight ? menuState.left + menuWidth + 8 : menuState.left - tooltipWidth - 8;

  const emptyMessage =
    menuState.mode === 'mention'
      ? 'No matching members'
      : menuState.mode === 'wikilink'
      ? 'No matching pages'
      : 'No matching blocks';

  return (
    <>
      <EditorContent
        editor={editor}
        className={(window as any).dynamicHeight ? 'dynamic-height' : undefined}
      />

      {/* Inline "Type to search" ghost hint immediately after '/', '@', '#', or '[[' */}
      {menuState.open && menuState.triggerChar !== null && menuState.query === '' && (
        <div
          className="notion-slash-type-hint"
          style={{
            left: menuState.caretRight + 2,
            top: menuState.caretTop,
            height: menuState.lineHeight,
            lineHeight: `${menuState.lineHeight}px`,
          }}
        >
          Type to search
        </div>
      )}

      {/* Unified Notion-style Floating Inline Command / Mention / WikiLink Menu */}
      {menuState.open && (
        <div className="notion-slash-menu-shell">
          <div
            ref={menuCardRef}
            className="notion-slash-menu"
            style={{
              left: menuState.left,
              top: menuState.top,
            }}
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="notion-slash-scroll">
              {sections.length === 0 ? (
                <div className="notion-slash-empty">{emptyMessage}</div>
              ) : (
                sections.map((section, sIdx) => (
                  <div
                    key={section.title}
                    className={sIdx > 0 ? 'notion-slash-section notion-slash-section-sep' : 'notion-slash-section'}
                  >
                    <div className="notion-slash-section-title">{section.title}</div>
                    {section.items.map(({ item, flatIndex }) => {
                      const isActive = flatIndex === selectedIndexRef.current;
                      const iconClass =
                        menuState.mode === 'mention'
                          ? 'notion-slash-icon notion-mention-avatar'
                          : menuState.mode === 'wikilink'
                          ? 'notion-slash-icon notion-wiki-badge'
                          : 'notion-slash-icon';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-slash-index={flatIndex}
                          className={isActive ? 'notion-slash-item active' : 'notion-slash-item'}
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            execMenuActionRef.current(item);
                          }}
                        >
                          <span className="notion-slash-item-left">
                            <span className={iconClass}>{item.iconText}</span>
                            <span className="notion-slash-label">{item.label}</span>
                          </span>
                          {item.shortcut ? (
                            <span className="notion-slash-shortcut">{item.shortcut}</span>
                          ) : item.meta ? (
                            <span className="notion-slash-meta">{item.meta}</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              className="notion-slash-footer"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                closeInlineMenu(true);
              }}
            >
              <span>Close menu</span>
              <span className="notion-slash-esc">esc</span>
            </button>
          </div>

          {/* Floating description tooltip beside the active row */}
          {showTooltip && activeItem && tooltipTop !== null && (
            <div
              className="notion-slash-tooltip"
              style={{
                left: tooltipLeft,
                top: tooltipTop,
              }}
            >
              {activeItem.description}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default AdvancedEditor;
