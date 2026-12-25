import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EditorContent,
  Selection,
  TenTapStartKit,
  TextSelection,
  sendMessage,
  useTenTap,
} from '@10play/tentap-editor';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { CharacterCount } from '@tiptap/extension-character-count';
import Mention from '@tiptap/extension-mention';
import { all, createLowlight } from 'lowlight';
import { Node, createDocument, mergeAttributes } from '@tiptap/core';
import { detectSmartClipboardContent } from './smartPaste';

// 1. Initialize lowlight with all syntax languages
const lowlight = createLowlight(all);

// Helper: Detect mobile WebView runtime (iOS / Android) vs Web
const getIsMobileRuntime = (): boolean => {
  try {
    const p = (window as any).__TENTAP__?.platform ?? (window as any).platform;
    if (p === 'ios' || p === 'android') return true;
    if (p === 'web' || p === 'windows' || p === 'macos') return false;
    if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      return true;
    }
  } catch (_) {}
  return false;
};

// Helper: Post message strictly through TenTap's bridge channel (automatically scoped to editorId)
const sendBridgeEvent = (type: string, payload?: Record<string, any>) => {
  try {
    sendMessage({ type, ...(payload !== undefined ? { payload } : {}) } as any);
  } catch (_) {}
};

// Strict Security Helpers: YouTube 11-char ID & http/https URL validation
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export const sanitizeYoutubeVideoId = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return YOUTUBE_VIDEO_ID_RE.test(trimmed) ? trimmed : '';
};

export const sanitizeHttpUrl = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
};

export const extractYoutubeVideoId = (rawUrl: unknown): string => {
  const safeUrl = sanitizeHttpUrl(rawUrl);
  if (!safeUrl) return '';
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return sanitizeYoutubeVideoId(seg);
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        return sanitizeYoutubeVideoId(parsed.searchParams.get('v'));
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        return sanitizeYoutubeVideoId(parts[1]);
      }
    }
    return '';
  } catch {
    return '';
  }
};

const syncEditableButton = (btn: HTMLButtonElement, editable: boolean) => {
  btn.disabled = !editable;
  btn.style.display = editable ? '' : 'none';
  btn.setAttribute('aria-hidden', editable ? 'false' : 'true');
};

const insertBlocksOutsideContainers = (
  editor: any,
  nodes: any[],
  options: { containers?: string[]; focusBlock?: 'codeBlock' | 'callout' | 'toggle' } = {}
): boolean => {
  if (!editor || !editor.isEditable) return false;
  const containerNames = options.containers ?? ['codeBlock'];
  const { state } = editor;
  const { $from } = state.selection;
  let containerDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if (containerNames.includes($from.node(d).type.name)) {
      containerDepth = d;
      break;
    }
  }
  if (containerDepth === -1) {
    return false;
  }

  const insertPos = $from.after(containerDepth);
  return editor
    .chain()
    .focus()
    .command(({ tr, state: curState, dispatch }: any) => {
      const created = nodes
        .map((json) => curState.schema.nodeFromJSON(json))
        .filter(Boolean);
      if (created.length === 0) return false;

      if (dispatch) {
        tr.insert(insertPos, created);
        const first = created[0];
        let targetPos = insertPos + 1;
        if (options.focusBlock === 'codeBlock' && first?.type?.name === 'codeBlock') {
          targetPos = insertPos + 1;
        } else if (first && (first.type.name === 'callout' || first.type.name === 'toggle')) {
          targetPos = insertPos + 2;
        } else if (first) {
          targetPos = insertPos + first.nodeSize + 1;
        }
        const clamped = Math.max(0, Math.min(targetPos, tr.doc.content.size));
        tr.setSelection(TextSelection.near(tr.doc.resolve(clamped)));
        tr.scrollIntoView();
      }
      return true;
    })
    .run();
};

const computeDocStats = (doc: any): { words: number; chars: number } => {
  if (!doc) return { words: 0, chars: 0 };
  const raw = doc.textBetween(0, doc.content.size, '\n', (node: any) => {
    const name = node?.type?.name;
    if (name === 'mention') {
      const label = String(node.attrs?.label || node.attrs?.id || '').trim();
      return label ? `@${label}` : '';
    }
    if (name === 'wikiLink') {
      const title = String(node.attrs?.title || '').trim();
      return title ? `#${title}` : '';
    }
    if (name === 'youtubeCard' || name === 'bookmark' || name === 'horizontalRule') {
      return '';
    }
    return '';
  });
  const cleaned = raw.replace(/\u200B/g, '');
  const chars = cleaned.replace(/\n+/g, '').length;
  const trimmed = cleaned.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  return { words, chars };
};

// Shared Helper: Reliable ✕ delete handler for BOTH Mobile (touch) and Desktop Web (mouse), guarded by editor.isEditable
const attachRemoveHandler = (
  btn: HTMLButtonElement,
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

    if (!editor?.isEditable) return;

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
            if (editor.isEditable) {
              editor.commands.focus();
            }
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
        if (!editor.isEditable) {
          select.value = currentNode.attrs.language || 'typescript';
          return;
        }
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
                  if (!editor.isEditable) return;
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
        if (!editor.isEditable) return;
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
        let copied = false;
        if (getIsMobileRuntime()) {
          sendBridgeEvent('COPY_TEXT', { text });
          copied = true;
        }
        try {
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).catch(() => {});
            copied = true;
          }
        } catch (_) {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', 'true');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch (_) {}
        }
        if (copied) {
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

      const syncEditable = () => {
        const editable = Boolean(editor?.isEditable);
        select.disabled = !editable;
        select.style.pointerEvents = editable ? '' : 'none';
        select.setAttribute('aria-disabled', editable ? 'false' : 'true');
        syncEditableButton(removeBtn, editable);
      };
      syncEditable();
      editor.on('update', syncEditable);
      editor.on('transaction', syncEditable);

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
          syncEditable();
          return true;
        },
        destroy() {
          editor.off('update', syncEditable);
          editor.off('transaction', syncEditable);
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
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const src = sanitizeHttpUrl(el.getAttribute('data-src'));
          const videoId =
            sanitizeYoutubeVideoId(el.getAttribute('data-video-id')) ||
            extractYoutubeVideoId(src);
          return {
            src,
            videoId,
            title: el.getAttribute('data-title') || 'YouTube Video',
          };
        },
      },
    ];
  },
  // Atom node: without renderText, getText()/plain-text export drops the
  // card entirely. Mirror htmlToPlainText: "Title (url)".
  renderText({ node }) {
    const src = sanitizeHttpUrl(node.attrs.src);
    const title = (node.attrs.title || '').trim();
    if (src && title && title !== src) return `${title} (${src})`;
    return src || title || 'YouTube Video';
  },
  renderHTML({ node, HTMLAttributes }) {
    const src = sanitizeHttpUrl(node.attrs.src);
    const videoId =
      sanitizeYoutubeVideoId(node.attrs.videoId) || extractYoutubeVideoId(src);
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
        ['img', { class: 'youtube-thumb-img', ...(thumbUrl ? { src: thumbUrl } : {}), alt: title, loading: 'lazy' }],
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

      const src = sanitizeHttpUrl(node.attrs.src);
      const videoId =
        sanitizeYoutubeVideoId(node.attrs.videoId) || extractYoutubeVideoId(src);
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

      const syncEditable = () => {
        syncEditableButton(closeBtn, Boolean(editor?.isEditable));
      };
      syncEditable();
      editor.on('update', syncEditable);
      editor.on('transaction', syncEditable);

      header.appendChild(badge);
      header.appendChild(closeBtn);

      const thumbWrapper = document.createElement('div');
      thumbWrapper.className = 'youtube-thumb-wrapper';
      if (!videoId) {
        thumbWrapper.style.display = 'none';
      }

      const img = document.createElement('img');
      img.className = 'youtube-thumb-img';
      if (thumbUrl) {
        img.src = thumbUrl;
      } else {
        img.style.display = 'none';
      }
      img.alt = title;

      const playOverlay = document.createElement('div');
      playOverlay.className = 'youtube-play-overlay';
      if (!videoId) {
        playOverlay.style.display = 'none';
      }
      const playIcon = document.createElement('div');
      playIcon.className = 'youtube-play-triangle';
      playOverlay.appendChild(playIcon);

      thumbWrapper.appendChild(img);
      thumbWrapper.appendChild(playOverlay);

      thumbWrapper.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const validId = sanitizeYoutubeVideoId(videoId);
        if (!validId) return;
        thumbWrapper.innerHTML = '';
        const iframe = document.createElement('iframe');
        iframe.src = `https://www.youtube-nocookie.com/embed/${validId}?autoplay=1&playsinline=1&rel=0`;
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
      urlEl.textContent = src ? `🔗 ${src}` : 'Invalid YouTube URL';
      if (!src) {
        urlEl.style.cursor = 'default';
      }
      urlEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const safeSrc = sanitizeHttpUrl(src);
        if (safeSrc) {
          sendBridgeEvent('OPEN_URL', { url: safeSrc });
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
        destroy() {
          editor.off('update', syncEditable);
          editor.off('transaction', syncEditable);
        },
      };
    };
  },
});

// 4. Custom TipTap Node: Callout with Persistent ✕ Close Button
const CALLOUT_TYPES = ['info', 'tip', 'warning', 'caution'] as const;
const CALLOUT_BADGES: Record<string, string> = {
  info: 'ℹ',
  tip: '💡',
  warning: '⚠',
  caution: '⛔',
};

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
    const calloutType = CALLOUT_TYPES.includes(node.attrs.type) ? node.attrs.type : 'info';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: `notion-callout ${calloutType}`,
        'data-type': calloutType,
      }),
      ['span', { class: 'notion-callout-badge', contenteditable: 'false' }, CALLOUT_BADGES[calloutType] || 'ℹ'],
      ['div', { class: 'notion-callout-body' }, 0],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let currentNode = node;

      const dom = document.createElement('div');
      const initialType = CALLOUT_TYPES.includes(currentNode.attrs.type) ? currentNode.attrs.type : 'info';
      dom.className = `notion-callout ${initialType}`;

      const badge = document.createElement('span');
      badge.className = 'notion-callout-badge';
      badge.contentEditable = 'false';
      badge.textContent = CALLOUT_BADGES[initialType] || 'ℹ';

      badge.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      badge.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!editor?.isEditable) return;
        if (typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') {
            const liveNode = editor.state.doc.nodeAt(pos);
            if (liveNode) {
              const curType = CALLOUT_TYPES.includes(liveNode.attrs.type) ? liveNode.attrs.type : 'info';
              const nextType =
                CALLOUT_TYPES[(CALLOUT_TYPES.indexOf(curType as any) + 1) % CALLOUT_TYPES.length];
              const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
                ...liveNode.attrs,
                type: nextType,
              });
              editor.view.dispatch(tr);
            }
          }
        }
      });

      const body = document.createElement('div');
      body.className = 'notion-callout-body';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn callout-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove callout';
      closeBtn.contentEditable = 'false';
      attachRemoveHandler(closeBtn, editor, getPos, currentNode);

      const syncEditable = () => {
        const editable = Boolean(editor?.isEditable);
        syncEditableButton(closeBtn, editable);
        badge.style.pointerEvents = editable ? '' : 'none';
        badge.style.cursor = editable ? 'pointer' : 'default';
        badge.setAttribute('aria-disabled', editable ? 'false' : 'true');
      };
      syncEditable();
      editor.on('update', syncEditable);
      editor.on('transaction', syncEditable);

      dom.appendChild(badge);
      dom.appendChild(body);
      dom.appendChild(closeBtn);

      return {
        dom,
        contentDOM: body,
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(
            target && (target.closest('.block-close-btn') || target.closest('.notion-callout-badge'))
          );
        },
        update(updatedNode) {
          if (updatedNode.type !== currentNode.type) return false;
          currentNode = updatedNode;
          const nextType = CALLOUT_TYPES.includes(updatedNode.attrs.type)
            ? updatedNode.attrs.type
            : 'info';
          dom.className = `notion-callout ${nextType}`;
          badge.textContent = CALLOUT_BADGES[nextType] || 'ℹ';
          syncEditable();
          return true;
        },
        destroy() {
          editor.off('update', syncEditable);
          editor.off('transaction', syncEditable);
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
          url: sanitizeHttpUrl((element as HTMLElement).getAttribute('data-url')),
          title: (element as HTMLElement).getAttribute('data-title') || '',
        }),
      },
    ];
  },
  // Atom node: without renderText, getText()/plain-text export drops the
  // bookmark entirely. Mirror htmlToPlainText: "Title (url)", de-duplicated.
  renderText({ node }) {
    const url = sanitizeHttpUrl(node.attrs.url);
    const title = (node.attrs.title || '').trim();
    if (url && title && title !== url) return `${title} (${url})`;
    return url || title || 'Bookmark';
  },
  renderHTML({ node, HTMLAttributes }) {
    const url = sanitizeHttpUrl(node.attrs.url);
    const title = node.attrs.title || url || 'Bookmark';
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
          ['div', { class: 'notion-bookmark-url' }, url ? `🔗 ${url}` : ''],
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

      const url = sanitizeHttpUrl(node.attrs.url);
      const title = node.attrs.title || url || 'Bookmark';

      const card = document.createElement('div');
      card.className = 'notion-bookmark';
      card.setAttribute('role', 'link');
      if (!url) {
        card.style.cursor = 'default';
      }
      card.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const safeUrl = sanitizeHttpUrl(url);
        if (safeUrl) {
          sendBridgeEvent('OPEN_URL', { url: safeUrl });
        }
      });

      const content = document.createElement('div');
      content.className = 'notion-bookmark-content';

      const titleEl = document.createElement('div');
      titleEl.className = 'notion-bookmark-title';
      titleEl.textContent = title;

      const urlEl = document.createElement('div');
      urlEl.className = 'notion-bookmark-url';
      urlEl.textContent = url ? `🔗 ${url}` : 'Invalid URL';

      content.appendChild(titleEl);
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

      const syncEditable = () => {
        syncEditableButton(closeBtn, Boolean(editor?.isEditable));
      };
      syncEditable();
      editor.on('update', syncEditable);
      editor.on('transaction', syncEditable);

      card.appendChild(content);
      card.appendChild(thumb);
      dom.appendChild(card);
      dom.appendChild(closeBtn);

      return {
        dom,
        stopEvent: () => true,
        ignoreMutation: () => true,
        destroy() {
          editor.off('update', syncEditable);
          editor.off('transaction', syncEditable);
        },
      };
    };
  },
});

// 6. Custom TipTap Node: Toggle Accordion with Editable Title & Persistent ✕ Close Button
export const Toggle = Node.create({
  name: 'toggle',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      summary: { default: 'Toggle Section' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'details.notion-toggle',
        contentElement: 'div.notion-toggle-content',
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const titleEl = el.querySelector('.notion-toggle-title');
          const summaryEl = el.querySelector('summary');
          const raw = (titleEl?.textContent || summaryEl?.textContent || 'Toggle Section')
            .replace(/^[▶▼]\s*/, '')
            .replace(/\s*✕$/, '')
            .trim();
          return { summary: raw || 'Toggle Section' };
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const summaryText =
      typeof node.attrs.summary === 'string' && node.attrs.summary.trim()
        ? node.attrs.summary.trim()
        : 'Toggle Section';
    return [
      'details',
      mergeAttributes(HTMLAttributes, { class: 'notion-toggle', open: 'true' }),
      [
        'summary',
        { class: 'notion-toggle-summary', contenteditable: 'false' },
        ['span', { class: 'notion-toggle-chevron' }, '▶'],
        ['span', { class: 'notion-toggle-title' }, summaryText],
      ],
      ['div', { class: 'notion-toggle-content' }, 0],
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let currentNode = node;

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
      summaryLeft.style.flex = '1';
      summaryLeft.style.minWidth = '0';

      const icon = document.createElement('span');
      icon.className = 'notion-toggle-chevron';
      icon.textContent = '▶';

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.className = 'notion-toggle-title-input';
      titleInput.placeholder = 'Toggle title...';
      titleInput.setAttribute('aria-label', 'Toggle section title');
      titleInput.value =
        typeof currentNode.attrs.summary === 'string' && currentNode.attrs.summary
          ? currentNode.attrs.summary
          : 'Toggle Section';

      const persistTitle = () => {
        if (!editor?.isEditable) return;
        if (typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const liveNode = editor.state.doc.nodeAt(pos);
        if (!liveNode) return;
        const nextVal = titleInput.value;
        if (liveNode.attrs.summary === nextVal) return;
        const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
          ...liveNode.attrs,
          summary: nextVal,
        });
        editor.view.dispatch(tr);
      };

      titleInput.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      titleInput.addEventListener('mousedown', (e) => {
        e.stopPropagation();
      });
      titleInput.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Backspace' || e.key === 'Delete') {
          e.stopPropagation();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          dom.open = true;
          titleInput.blur();
          if (typeof getPos === 'function') {
            const pos = getPos();
            if (typeof pos === 'number') {
              const target = Math.min(pos + 2, editor.state.doc.content.size);
              editor.chain().focus().setTextSelection(target).run();
            }
          }
        }
      });
      titleInput.addEventListener('input', persistTitle);
      titleInput.addEventListener('blur', () => {
        if (!titleInput.value.trim()) {
          titleInput.value = 'Toggle Section';
          persistTitle();
        }
      });

      summaryLeft.appendChild(icon);
      summaryLeft.appendChild(titleInput);

      const closeBtn = document.createElement('button');
      closeBtn.className = 'block-close-btn toggle-close-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Remove toggle';
      attachRemoveHandler(closeBtn, editor, getPos, currentNode);

      const syncEditable = () => {
        const editable = Boolean(editor?.isEditable);
        titleInput.disabled = !editable;
        syncEditableButton(closeBtn, editable);
        summary.setAttribute('aria-readonly', editable ? 'false' : 'true');
      };
      syncEditable();
      editor.on('update', syncEditable);
      editor.on('transaction', syncEditable);

      summary.appendChild(summaryLeft);
      summary.appendChild(closeBtn);

      const content = document.createElement('div');
      content.className = 'notion-toggle-content';

      dom.appendChild(summary);
      dom.appendChild(content);

      return {
        dom,
        contentDOM: content,
        update(updatedNode) {
          if (updatedNode.type !== currentNode.type) return false;
          currentNode = updatedNode;
          const nextSummary =
            typeof updatedNode.attrs.summary === 'string'
              ? updatedNode.attrs.summary
              : 'Toggle Section';
          if (document.activeElement !== titleInput && titleInput.value !== nextSummary) {
            titleInput.value = nextSummary;
          }
          syncEditable();
          return true;
        },
        stopEvent: (event) => {
          const target = event.target as HTMLElement | null;
          return Boolean(
            target &&
              (target.closest('.block-close-btn') ||
                target.closest('.notion-toggle-title-input') ||
                target.closest('.notion-toggle-summary'))
          );
        },
        ignoreMutation: (mutation) => {
          const target = mutation.target as HTMLElement | null;
          if (!target) return true;
          if (mutation.type === 'attributes' && target === dom && mutation.attributeName === 'open') {
            return true;
          }
          return !content.contains(target);
        },
        destroy() {
          editor.off('update', syncEditable);
          editor.off('transaction', syncEditable);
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
  // Atom nodes without renderText serialize to '' in getText()/plain-text
  // export, silently dropping the chip title. Match the rendered chip text.
  renderText({ node }) {
    const title = (node.attrs.title || '').trim();
    return title ? `#${title}` : '';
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

interface LekhaBootConfig {
  mentions?: unknown;
  wikiLinks?: unknown;
  isMobile?: boolean;
  useHostInlineMenu?: boolean;
}

function readLekhaBoot(): LekhaBootConfig {
  if (typeof window === 'undefined') return {};
  const raw = (window as any).__LEKHA_BOOT__;
  return raw && typeof raw === 'object' ? (raw as LekhaBootConfig) : {};
}

function deriveInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '@';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function normalizeMentionOptions(raw: unknown): MentionOption[] {
  if (!Array.isArray(raw)) return [];
  const out: MentionOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawId = typeof item.id === 'string' ? item.id.trim() : String(item.id ?? '').trim();
    const rawName = typeof item.name === 'string' ? item.name.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim() : '';
    if (!rawId || !rawName) continue;
    const role = typeof item.role === 'string' ? item.role.trim() : '';
    const rawInitials = typeof item.initials === 'string' ? item.initials.trim() : '';
    out.push({
      id: rawId,
      name: rawName,
      role,
      initials: rawInitials || deriveInitials(rawName),
    });
  }
  return out;
}

function normalizeWikiLinkOptions(raw: unknown): WikiLinkOption[] {
  if (!Array.isArray(raw)) return [];
  const out: WikiLinkOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawId = typeof item.id === 'string' ? item.id.trim() : String(item.id ?? '').trim();
    const rawTitle = typeof item.title === 'string' ? item.title.trim() : '';
    const rawPageId = typeof item.pageId === 'string' ? item.pageId.trim() : rawId;
    if (!rawId || !rawTitle) continue;
    out.push({
      id: rawId,
      title: rawTitle,
      category: typeof item.category === 'string' ? item.category.trim() : '',
      pageId: rawPageId || rawId,
    });
  }
  return out;
}

function normalizeSearchQuery(raw: string): string {
  return raw.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').toLowerCase();
}

function isValidMentionQuery(rawQuery: string, options: MentionOption[]): boolean {
  if (rawQuery.length > 60) return false;
  if (/[\n@/:]/.test(rawQuery)) return false;
  if (!/\s/.test(rawQuery)) return true;
  if (/^\s/.test(rawQuery)) return false;
  if (/\s{2,}/.test(rawQuery)) return false;
  const spaceCount = (rawQuery.match(/\s/g) || []).length;
  if (spaceCount > 4) return false;

  const normQuery = normalizeSearchQuery(rawQuery);
  const trimmedQuery = normQuery.trim();
  if (!trimmedQuery) return false;

  return options.some((m) => {
    const normName = normalizeSearchQuery(m.name);
    if (normName.includes(normQuery)) return true;
    if (!normQuery.endsWith(' ') && m.role) {
      return normalizeSearchQuery(m.role).includes(trimmedQuery);
    }
    return false;
  });
}

const MENTION_BOUNDARY_RE = /[\s(["'{\u00A0]/;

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
  caretLeft: number;
  top: number;
  bottom?: number;
  above: boolean;
  maxListHeight: number;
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
  caretLeft: 24,
  top: 64,
  bottom: undefined,
  above: false,
  maxListHeight: 292,
  caretRight: 24,
  caretTop: 24,
  caretBottom: 48,
  lineHeight: 24,
};

const URL_TOKEN_PREFIX_RE = /^(?:https?:\/\/|ftp:\/\/|mailto:|tel:|file:|www\.)/i;
const EMAIL_TOKEN_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/;

export const AdvancedEditor: React.FC = () => {
  const initialBoot = useMemo(() => readLekhaBoot(), []);
  const [menuState, setMenuState] = useState<InlinePopupState>(INITIAL_MENU_STATE);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [tooltipTop, setTooltipTop] = useState<number | null>(null);
  const [mentionOptions, setMentionOptions] = useState<MentionOption[]>(() =>
    normalizeMentionOptions(initialBoot.mentions)
  );
  const [wikiLinkOptions, setWikiLinkOptions] = useState<WikiLinkOption[]>(() =>
    normalizeWikiLinkOptions(initialBoot.wikiLinks)
  );
  const [isMobileRuntime, setIsMobileRuntime] = useState<boolean>(() =>
    typeof initialBoot.isMobile === 'boolean' ? initialBoot.isMobile : getIsMobileRuntime()
  );
  const [useHostInlineMenu, setUseHostInlineMenu] = useState<boolean>(() =>
    Boolean(initialBoot.useHostInlineMenu)
  );

  const menuStateRef = useRef<InlinePopupState>(INITIAL_MENU_STATE);
  const selectedIndexRef = useRef(0);
  const filteredItemsRef = useRef<InlineMenuItem[]>([]);
  const dismissedTriggerRef = useRef<{ mode: InlineMenuMode; startPos: number } | null>(null);
  const manualMenuLockRef = useRef<{ mode: 'mention' | 'wikilink'; startPos: number } | null>(null);
  const menuPointerActiveRef = useRef(false);
  const blurCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuCardRef = useRef<HTMLDivElement | null>(null);
  const execMenuActionRef = useRef<(item: InlineMenuItem) => void>(() => {});
  const editorRef = useRef<any>(null);
  const mentionOptionsRef = useRef<MentionOption[]>(mentionOptions);
  const wikiLinkOptionsRef = useRef<WikiLinkOption[]>(wikiLinkOptions);
  const useHostInlineMenuRef = useRef<boolean>(useHostInlineMenu);
  const lastHostMenuOpenRef = useRef<boolean>(false);

  const q = normalizeSearchQuery(menuState.query).trim();

  const filteredItems: InlineMenuItem[] =
    menuState.mode === 'mention'
      ? mentionOptions
          .filter(
            (m) =>
              !q ||
              normalizeSearchQuery(m.name).includes(q) ||
              normalizeSearchQuery(m.role).includes(q) ||
              normalizeSearchQuery(m.id).includes(q)
          )
          .map((m) => ({
            id: m.id,
            label: m.name,
            description: m.role ? `Mention @${m.name} (${m.role})` : `Mention @${m.name}`,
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
              normalizeSearchQuery(w.title).includes(q) ||
              normalizeSearchQuery(w.category).includes(q)
          )
          .map((w) => ({
            id: w.id,
            label: w.title,
            description: w.category
              ? `Link note / page: ${w.title} (${w.category})`
              : `Link note / page: ${w.title}`,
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
  useHostInlineMenuRef.current = useHostInlineMenu;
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
          // No renderLabel: it is deprecated in TipTap v3 and logs a
          // deprecation warning on every render. The default renderText /
          // renderHTML already produce `@${label ?? id}`, which is exactly
          // what the old renderLabel returned.
        }),
        CharacterCount.configure(),
      ],
      editorProps: {
        attributes: {
          spellcheck: 'false',
        },
        handlePaste: (_view: any, event: ClipboardEvent) => {
          const activeEditor = editorRef.current;
          if (!activeEditor || !activeEditor.isEditable || !event?.clipboardData) return false;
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
          if (
            (event.ctrlKey || event.metaKey) &&
            event.shiftKey &&
            event.key.toLowerCase() === 'h'
          ) {
            event.preventDefault();
            sendBridgeEvent('TOGGLE_TOOLBAR');
            return true;
          }
          if (!editorRef.current?.isEditable) {
            if (menuStateRef.current.open) {
              closeInlineMenu(false);
            }
            return false;
          }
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

  // Keep documentElement / body dynamic-height class synced reactively with TenTap's wrapper element
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const container = editor.view?.dom?.parentElement;
    if (!container) return;

    const syncDynamicHeightClass = () => {
      const enabled = container.classList.contains('dynamic-height');
      document.documentElement.classList.toggle('dynamic-height', enabled);
      document.body?.classList.toggle('dynamic-height', enabled);
    };

    syncDynamicHeightClass();
    const observer = new MutationObserver(syncDynamicHeightClass);
    observer.observe(container, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
    };
  }, [editor]);

  // Bridge inline menu state to the RN/Web host overlay so it escapes WebView/iframe clipping
  useEffect(() => {
    if (!useHostInlineMenu) {
      if (lastHostMenuOpenRef.current) {
        lastHostMenuOpenRef.current = false;
        sendBridgeEvent('INLINE_MENU_STATE', { open: false });
      }
      return;
    }

    if (!menuState.open) {
      if (lastHostMenuOpenRef.current) {
        lastHostMenuOpenRef.current = false;
        sendBridgeEvent('INLINE_MENU_STATE', { open: false });
      }
      return;
    }

    lastHostMenuOpenRef.current = true;
    sendBridgeEvent('INLINE_MENU_STATE', {
      open: true,
      mode: menuState.mode,
      triggerChar: menuState.triggerChar,
      query: menuState.query,
      selectedIndex: selectedIndexRef.current,
      caretRect: {
        left: menuState.left,
        caretLeft: menuState.caretLeft,
        top: menuState.caretTop,
        bottom: menuState.caretBottom,
        right: menuState.caretRight,
        lineHeight: menuState.lineHeight,
      },
      items: filteredItems.map((it) => ({
        id: it.id,
        label: it.label,
        description: it.description,
        category: it.category,
        iconText: it.iconText,
        shortcut: it.shortcut,
        meta: it.meta,
      })),
    });
  }, [useHostInlineMenu, menuState, filteredItems, selectedIndex]);

  // Keep selected item scrolled into view & align side tooltip vertically (standalone DOM fallback)
  useEffect(() => {
    if (useHostInlineMenu || !menuState.open || !menuCardRef.current) {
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
  }, [useHostInlineMenu, menuState.open, menuState.mode, menuState.query, selectedIndex, filteredItems.length]);

  useEffect(() => {
    if (!editor) return;

    (window as any).tiptapEditor = editor;

    // Helper: Focus inside the newly inserted block immediately preceding the trailing paragraph
    const focusInsertedBlock = (
      chain: any,
      blockType: 'codeBlock' | 'callout' | 'toggle'
    ) =>
      chain.command(({ tr, commands }: any) => {
        const { $from } = tr.selection;
        if ($from.depth > 0) {
          const beforeTrailing = $from.before($from.depth);
          const probePos = beforeTrailing - 1;
          if (probePos > 0) {
            const resolved = tr.doc.resolve(probePos);
            if (blockType === 'codeBlock' && resolved.parent.type.name === 'codeBlock') {
              return commands.setTextSelection(probePos);
            }
            if (
              (blockType === 'callout' || blockType === 'toggle') &&
              resolved.depth >= 1 &&
              resolved.node(resolved.depth - 1).type.name === blockType
            ) {
              return commands.setTextSelection(probePos);
            }
          }
        }
        return true;
      });

    const readBlockSliceBeforeCursor = () => {
      const { state } = editor;
      const { $from, from } = state.selection;
      const blockStart = $from.start();
      const sliceStart = Math.max(blockStart, from - 256);
      const textBefore = state.doc.textBetween(sliceStart, from, '\n', ' ');
      return {
        from,
        textBefore,
        startsAtBlock: sliceStart === blockStart,
      };
    };

    // Helper: Find trigger range via ProseMirror state (block-boundary & URL/email safe)
    const getTriggerRange = (triggerChar: string) => {
      if (editor.isActive('codeBlock') || editor.isActive('code') || editor.isActive('link')) {
        return null;
      }
      const { from, textBefore, startsAtBlock } = readBlockSliceBeforeCursor();
      const lastWsIdx = Math.max(
        textBefore.lastIndexOf(' '),
        textBefore.lastIndexOf('\n'),
        textBefore.lastIndexOf('\t')
      );
      const currentToken = textBefore.slice(lastWsIdx + 1);
      if (URL_TOKEN_PREFIX_RE.test(currentToken) || EMAIL_TOKEN_RE.test(currentToken)) {
        return null;
      }

      const idx = textBefore.lastIndexOf(triggerChar);
      if (idx === -1) return null;
      const hasBoundary =
        (idx === 0 && startsAtBlock) ||
        (idx > 0 &&
          (triggerChar === '[[' || triggerChar === '@'
            ? MENTION_BOUNDARY_RE.test(textBefore[idx - 1])
            : /\s/.test(textBefore[idx - 1])));
      if (!hasBoundary) return null;

      const query = textBefore.slice(idx + triggerChar.length);
      if (triggerChar === '[[') {
        if (query.includes(']]') || query.includes('\n')) return null;
      } else if (triggerChar === '@') {
        if (!isValidMentionQuery(query, mentionOptionsRef.current)) return null;
      } else {
        if (/[\s/:]/.test(query)) return null;
        if (triggerChar === '#' && query.includes('#')) return null;
      }

      return {
        from: from - (textBefore.length - idx),
        to: from,
      };
    };

    const emitEditorStats = () => {
      if (!editor || editor.isDestroyed) return;
      const { words, chars } = computeDocStats(editor.state?.doc);
      const isCodeBlockActive = editor.isActive('codeBlock');
      sendBridgeEvent('EDITOR_STATS', {
        words,
        chars,
        isCodeBlockActive,
      });
    };

    (window as any).tiptapEmitStats = emitEditorStats;

    // Selection-preserving remote content sync (no-op if unchanged, addToHistory: false)
    const applyRemoteContent = (content: string | Record<string, any>) => {
      if (!editor || editor.isDestroyed) return false;
      if (content === undefined || content === null) return false;

      if (typeof content === 'string') {
        if (content === editor.getHTML()) {
          return false;
        }
      } else if (typeof content === 'object') {
        try {
          if (JSON.stringify(content) === JSON.stringify(editor.getJSON())) {
            return false;
          }
        } catch (_) {}
      }

      const { state } = editor;
      const prevFrom = state.selection.from;
      const prevTo = state.selection.to;
      const hadFocus = editor.isFocused || editor.view.hasFocus();

      let nextDoc: any;
      try {
        nextDoc = createDocument(
          content as any,
          editor.schema,
          editor.options.parseOptions,
          { errorOnInvalidContent: editor.options.enableContentCheck }
        );
      } catch (_) {
        return false;
      }

      if (!nextDoc || nextDoc.eq(state.doc)) {
        return false;
      }

      const tr = state.tr
        .replaceWith(0, state.doc.content.size, nextDoc.content)
        .setMeta('addToHistory', false)
        .setMeta('preventUpdate', true)
        .setMeta('lekhaRemoteSync', true);

      const maxPos = tr.doc.content.size;
      const clampedFrom = Math.max(0, Math.min(prevFrom, maxPos));
      const clampedTo = Math.max(0, Math.min(prevTo, maxPos));
      try {
        const sel =
          clampedFrom === clampedTo
            ? Selection.near(tr.doc.resolve(clampedFrom))
            : TextSelection.between(
                tr.doc.resolve(clampedFrom),
                tr.doc.resolve(clampedTo)
              );
        tr.setSelection(sel);
      } catch (_) {
        try {
          tr.setSelection(Selection.near(tr.doc.resolve(Math.min(1, maxPos))));
        } catch (_) {}
      }

      editor.view.dispatch(tr);

      if (hadFocus && !editor.view.hasFocus()) {
        try {
          editor.view.focus();
        } catch (_) {}
      }

      emitEditorStats();
      return true;
    };

    (window as any).tiptapApplyRemoteContent = applyRemoteContent;
    (window as any).applyRemoteContent = applyRemoteContent;

    (window as any).tiptapDeleteTrigger = (triggerChar: string) => {
      if (!editor.isEditable) return false;
      const range = getTriggerRange(triggerChar);
      if (range) {
        editor.chain().focus().deleteRange(range).run();
        return true;
      }
      editor.commands.focus();
      return false;
    };

    // Sync custom mentions, wikiLinks, host overlay mode & platform flag from RN/Web host
    (window as any).tiptapSetSuggestions = (payload: {
      mentions?: MentionOption[];
      wikiLinks?: WikiLinkOption[];
      isMobile?: boolean;
      useHostInlineMenu?: boolean;
    }) => {
      if (Array.isArray(payload?.mentions)) {
        setMentionOptions(normalizeMentionOptions(payload.mentions));
      }
      if (Array.isArray(payload?.wikiLinks)) {
        setWikiLinkOptions(normalizeWikiLinkOptions(payload.wikiLinks));
      }
      if (typeof payload?.isMobile === 'boolean') {
        setIsMobileRuntime(payload.isMobile);
      }
      if (typeof payload?.useHostInlineMenu === 'boolean') {
        setUseHostInlineMenu(payload.useHostInlineMenu);
      }
    };

    const computePopupGeometry = (anchorPos: number, caretPos: number) => {
      let startCoords = { left: 24, top: 24, bottom: 48, right: 24 };
      let caretCoords = { left: 24, top: 24, bottom: 48, right: 24 };
      try {
        startCoords = editor.view.coordsAtPos(anchorPos);
        caretCoords = editor.view.coordsAtPos(caretPos);
      } catch (_) {}
      const isMob = getIsMobileRuntime();
      const viewportW = window.innerWidth || 360;
      const viewportH = window.innerHeight || 600;
      const menuWidth = Math.min(296, Math.max(220, viewportW - 24));
      const chromeOverhead = isMob ? 16 : 52;
      const spaceBelow = Math.max(0, viewportH - caretCoords.bottom - 10);
      const spaceAbove = Math.max(0, startCoords.top - 10);
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const availableHeight = openAbove ? spaceAbove : spaceBelow;
      const maxListHeight = Math.min(292, Math.max(110, availableHeight - chromeOverhead));
      const left = Math.max(
        12,
        Math.min(startCoords.left, viewportW - menuWidth - 12)
      );
      const top = openAbove ? 8 : Math.max(8, caretCoords.bottom + 6);
      const bottom = openAbove ? Math.max(8, viewportH - startCoords.top + 6) : undefined;
      return {
        left,
        caretLeft: startCoords.left,
        top,
        bottom,
        above: openAbove,
        maxListHeight,
        caretRight: caretCoords.right,
        caretTop: caretCoords.top,
        caretBottom: caretCoords.bottom,
        lineHeight: Math.max(18, caretCoords.bottom - caretCoords.top),
      };
    };

    const openManualInlineMenu = (mode: 'mention' | 'wikilink') => {
      if (!editor.isEditable) return;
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
    (window as any).tiptapCloseInlineMenu = () => closeInlineMenu(true);
    (window as any).tiptapSelectInlineMenuItem = (itemId: string) => {
      const found = filteredItemsRef.current.find((it) => it.id === itemId);
      if (found) execMenuActionRef.current(found);
    };
    (window as any).tiptapHoverInlineMenuItem = (idx: number) => {
      if (typeof idx === 'number' && Number.isFinite(idx)) {
        const clamped = Math.max(0, Math.min(idx, Math.max(0, filteredItemsRef.current.length - 1)));
        setSelectedIndex(clamped);
      }
    };

    // Helper: Atomic Menu Action execution (guarantees trigger characters & query NEVER stay behind)
    const runMenuAction = (item: InlineMenuItem) => {
      if (!editor.isEditable) {
        setMenuState(INITIAL_MENU_STATE);
        return;
      }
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
        sendBridgeEvent('OPEN_BOOKMARK_MODAL');
        return;
      }
      if (actionId === 'youtube') {
        if (range) editor.chain().focus().deleteRange(range).run();
        sendBridgeEvent('OPEN_YOUTUBE_MODAL');
        return;
      }

      const chain = editor.chain().focus() as any;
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
        case 'code': {
          if (range) chain.run();
          const codeNodes = [
            { type: 'codeBlock', attrs: { language: 'typescript' } },
            { type: 'paragraph' },
          ];
          if (
            !insertBlocksOutsideContainers(editor, codeNodes, {
              containers: ['codeBlock'],
              focusBlock: 'codeBlock',
            })
          ) {
            focusInsertedBlock(
              editor.chain().focus().insertContent(codeNodes),
              'codeBlock'
            ).run();
          }
          break;
        }
        case 'callout': {
          if (range) chain.run();
          const calloutNodes = [
            { type: 'callout', attrs: { type: 'info' }, content: [{ type: 'paragraph' }] },
            { type: 'paragraph' },
          ];
          if (
            !insertBlocksOutsideContainers(editor, calloutNodes, {
              containers: ['codeBlock', 'callout', 'toggle'],
              focusBlock: 'callout',
            })
          ) {
            focusInsertedBlock(
              editor.chain().focus().insertContent(calloutNodes),
              'callout'
            ).run();
          }
          break;
        }
        case 'toggle': {
          if (range) chain.run();
          const toggleNodes = [
            {
              type: 'toggle',
              attrs: { summary: 'Toggle Section' },
              content: [{ type: 'paragraph' }],
            },
            { type: 'paragraph' },
          ];
          if (
            !insertBlocksOutsideContainers(editor, toggleNodes, {
              containers: ['codeBlock', 'callout', 'toggle'],
              focusBlock: 'toggle',
            })
          ) {
            focusInsertedBlock(
              editor.chain().focus().insertContent(toggleNodes),
              'toggle'
            ).run();
          }
          break;
        }
        default:
          chain.run();
          break;
      }
    };

    execMenuActionRef.current = runMenuAction;
    (window as any).tiptapExecSlashAction = (actionId: string) => {
      if (!editor.isEditable) return;
      const found = SLASH_MENU_ITEMS.find((i) => i.id === actionId);
      if (found) runMenuAction(found);
    };

    // Helper: Insert YouTube preview card (strict YouTube URL/ID validation & container guard)
    (window as any).tiptapInsertYoutube = (url: string, title?: string) => {
      if (!editor.isEditable) return;
      const safeUrl = sanitizeHttpUrl(url);
      if (!safeUrl) return;
      const videoId = extractYoutubeVideoId(safeUrl);
      if (!videoId) return;
      const displayTitle =
        (typeof title === 'string' && title.trim()) ||
        `YouTube Video • ${videoId}`;
      const nodes = [
        {
          type: 'youtubeCard',
          attrs: {
            src: safeUrl,
            videoId,
            title: displayTitle,
          },
        },
        { type: 'paragraph' },
      ];
      if (
        !insertBlocksOutsideContainers(editor, nodes, {
          containers: ['codeBlock', 'callout', 'toggle'],
        })
      ) {
        editor.chain().focus().insertContent(nodes).run();
      }
    };

    // Helper: Insert CodeBlock and place cursor directly inside it (exits active codeBlock if needed)
    (window as any).tiptapInsertCodeBlock = (language: string = 'typescript') => {
      if (!editor.isEditable) return;
      const nodes = [
        {
          type: 'codeBlock',
          attrs: { language },
        },
        { type: 'paragraph' },
      ];
      if (
        !insertBlocksOutsideContainers(editor, nodes, {
          containers: ['codeBlock'],
          focusBlock: 'codeBlock',
        })
      ) {
        focusInsertedBlock(
          editor.chain().focus().insertContent(nodes),
          'codeBlock'
        ).run();
      }
    };

    // Helper: Insert Callout (exits active codeBlock/callout/toggle if needed)
    (window as any).tiptapInsertCallout = (type: string = 'info') => {
      if (!editor.isEditable) return;
      const safeType = CALLOUT_TYPES.includes(type as any) ? type : 'info';
      const nodes = [
        {
          type: 'callout',
          attrs: { type: safeType },
          content: [{ type: 'paragraph' }],
        },
        { type: 'paragraph' },
      ];
      if (
        !insertBlocksOutsideContainers(editor, nodes, {
          containers: ['codeBlock', 'callout', 'toggle'],
          focusBlock: 'callout',
        })
      ) {
        focusInsertedBlock(
          editor.chain().focus().insertContent(nodes),
          'callout'
        ).run();
      }
    };

    // Helper: Insert Bookmark (with http/https validation & container guard)
    (window as any).tiptapInsertBookmark = (url: string, title?: string) => {
      if (!editor.isEditable) return;
      const safeUrl = sanitizeHttpUrl(url);
      if (!safeUrl) return;
      const displayTitle = (typeof title === 'string' && title.trim()) || safeUrl;
      const nodes = [
        {
          type: 'bookmark',
          attrs: {
            url: safeUrl,
            title: displayTitle,
          },
        },
        { type: 'paragraph' },
      ];
      if (
        !insertBlocksOutsideContainers(editor, nodes, {
          containers: ['codeBlock', 'callout', 'toggle'],
        })
      ) {
        editor.chain().focus().insertContent(nodes).run();
      }
    };

    // Helper: Insert Toggle (exits active codeBlock/callout/toggle if needed)
    (window as any).tiptapInsertToggle = () => {
      if (!editor.isEditable) return;
      const nodes = [
        {
          type: 'toggle',
          attrs: { summary: 'Toggle Section' },
          content: [{ type: 'paragraph' }],
        },
        { type: 'paragraph' },
      ];
      if (
        !insertBlocksOutsideContainers(editor, nodes, {
          containers: ['codeBlock', 'callout', 'toggle'],
          focusBlock: 'toggle',
        })
      ) {
        focusInsertedBlock(
          editor.chain().focus().insertContent(nodes),
          'toggle'
        ).run();
      }
    };

    // Helper: Insert Mention
    (window as any).tiptapInsertMention = (item: { id: string; name: string }) => {
      if (!editor.isEditable) return;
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
      if (!editor.isEditable) return;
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

    // Global click & touch listener: internal links, mentions, outside tap for slash menu, and empty-space clicks
    const handleDocumentTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuStateRef.current.open && (!target || !target.closest('.notion-slash-menu'))) {
        closeInlineMenu(true);
      }
    };

    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      if (menuStateRef.current.open && !target.closest('.notion-slash-menu')) {
        closeInlineMenu(true);
      }

      const wikiEl = target.closest('.wikilink-chip');
      if (wikiEl) {
        const title =
          wikiEl.getAttribute('data-wikilink') ||
          (wikiEl.textContent || '').replace(/^#/, '').trim();
        const pageId = wikiEl.getAttribute('data-page-id') || undefined;
        sendBridgeEvent('WIKILINK_CLICK', { title, pageId });
        return;
      }

      const mentionEl = target.closest('.mention-chip');
      if (mentionEl) {
        const id = mentionEl.getAttribute('data-id') || '';
        const rawLabel =
          mentionEl.getAttribute('data-label') || mentionEl.textContent || id;
        const label = rawLabel.replace(/^@+/, '').trim();
        sendBridgeEvent('MENTION_CLICK', { id, label });
        return;
      }

      // Guard empty-space click mutation strictly when editor is read-only
      if (!editor.isEditable) {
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

    const handleViewportResize = () => {
      const cur = menuStateRef.current;
      if (!cur.open || cur.startPos < 0) return;
      try {
        const geo = computePopupGeometry(cur.startPos, editor.state.selection.from);
        setMenuState((prev) => (prev.open ? { ...prev, ...geo } : prev));
      } catch (_) {}
    };

    window.addEventListener('resize', handleViewportResize);
    document.addEventListener('touchstart', handleDocumentTouchStart, { passive: true });
    document.addEventListener('click', handleDocumentClick);

    // Live Metrics & Trigger Detector
    const updateInlineTriggers = () => {
      if (!editor.isEditable) {
        manualMenuLockRef.current = null;
        dismissedTriggerRef.current = null;
        if (menuStateRef.current.open) {
          setMenuState(INITIAL_MENU_STATE);
        }
        return;
      }

      const { from, textBefore, startsAtBlock } = readBlockSliceBeforeCursor();

      // Keep toolbar-opened Mention / WikiLink menu pinned if cursor hasn't moved away
      if (manualMenuLockRef.current && manualMenuLockRef.current.startPos === from) {
        return;
      }
      manualMenuLockRef.current = null;

      // Detect nearest active Notion-style inline trigger: [[, #, @, or /
      // Never trigger inside codeBlock, inline code mark, active link mark, URLs, or email addresses
      const blockedByContext =
        editor.isActive('codeBlock') ||
        editor.isActive('code') ||
        editor.isActive('link');
      const lastWsIdx = Math.max(
        textBefore.lastIndexOf(' '),
        textBefore.lastIndexOf('\n'),
        textBefore.lastIndexOf('\t')
      );
      const currentToken = textBefore.slice(lastWsIdx + 1);
      const insideUrlOrEmail =
        URL_TOKEN_PREFIX_RE.test(currentToken) || EMAIL_TOKEN_RE.test(currentToken);

      const candidates: {
        mode: InlineMenuMode;
        triggerChar: '/' | '@' | '[[' | '#';
        idx: number;
        len: number;
      }[] = [];

      if (!blockedByContext && !insideUrlOrEmail) {
        const wikiIdx = textBefore.lastIndexOf('[[');
        if (
          wikiIdx !== -1 &&
          ((wikiIdx === 0 && startsAtBlock) ||
            (wikiIdx > 0 && /[\s(["']/.test(textBefore[wikiIdx - 1]))) &&
          !textBefore.substring(wikiIdx).includes(']]')
        ) {
          const wq = textBefore.substring(wikiIdx + 2);
          if (!wq.includes('\n')) {
            candidates.push({ mode: 'wikilink', triggerChar: '[[', idx: wikiIdx, len: 2 });
          }
        }

        const hashIdx = textBefore.lastIndexOf('#');
        if (
          hashIdx !== -1 &&
          ((hashIdx === 0 && startsAtBlock) ||
            (hashIdx > 0 && /\s/.test(textBefore[hashIdx - 1])))
        ) {
          const hq = textBefore.substring(hashIdx + 1);
          if (!/[\s#/:]/.test(hq)) {
            candidates.push({ mode: 'wikilink', triggerChar: '#', idx: hashIdx, len: 1 });
          }
        }

        const atIdx = textBefore.lastIndexOf('@');
        if (
          atIdx !== -1 &&
          ((atIdx === 0 && startsAtBlock) ||
            (atIdx > 0 && MENTION_BOUNDARY_RE.test(textBefore[atIdx - 1])))
        ) {
          const mq = textBefore.substring(atIdx + 1);
          if (isValidMentionQuery(mq, mentionOptionsRef.current)) {
            candidates.push({ mode: 'mention', triggerChar: '@', idx: atIdx, len: 1 });
          }
        }

        const slashIdx = textBefore.lastIndexOf('/');
        if (
          slashIdx !== -1 &&
          ((slashIdx === 0 && startsAtBlock) ||
            (slashIdx > 0 && /\s/.test(textBefore[slashIdx - 1])))
        ) {
          const sq = textBefore.substring(slashIdx + 1);
          if (!/[\s/:]/.test(sq)) {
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

    const reportStatsAndTriggers = () => {
      emitEditorStats();
      updateInlineTriggers();
    };

    const handleTransactionStats = ({ transaction }: { transaction: any }) => {
      if (transaction?.docChanged || transaction?.selectionSet) {
        emitEditorStats();
        if (!editor.isEditable && menuStateRef.current.open) {
          setMenuState(INITIAL_MENU_STATE);
        }
      }
    };

    const handleEditorBlur = () => {
      if (!menuStateRef.current.open) return;
      if (useHostInlineMenuRef.current) return;
      if (blurCloseTimerRef.current) clearTimeout(blurCloseTimerRef.current);
      blurCloseTimerRef.current = setTimeout(() => {
        blurCloseTimerRef.current = null;
        if (menuPointerActiveRef.current) return;
        if (document.activeElement?.closest('.notion-slash-menu')) return;
        if (editor.isFocused) return;
        if (menuStateRef.current.open) {
          closeInlineMenu(true);
        }
      }, 120);
    };

    const scrollContainer = editor.view?.dom?.parentElement;
    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleViewportResize, { passive: true });
    }
    editor.on('update', reportStatsAndTriggers);
    editor.on('selectionUpdate', reportStatsAndTriggers);
    editor.on('transaction', handleTransactionStats);
    editor.on('blur', handleEditorBlur);

    sendBridgeEvent('EDITOR_READY');
    setTimeout(reportStatsAndTriggers, 200);

    return () => {
      window.removeEventListener('resize', handleViewportResize);
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleViewportResize);
      }
      document.removeEventListener('touchstart', handleDocumentTouchStart);
      document.removeEventListener('click', handleDocumentClick);
      editor.off('update', reportStatsAndTriggers);
      editor.off('selectionUpdate', reportStatsAndTriggers);
      if (blurCloseTimerRef.current) {
        clearTimeout(blurCloseTimerRef.current);
        blurCloseTimerRef.current = null;
      }
      editor.off('transaction', handleTransactionStats);
      editor.off('blur', handleEditorBlur);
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
  const showTooltip = !isMobileRuntime && (canShowTooltipRight || canShowTooltipLeft);
  const tooltipLeft = canShowTooltipRight ? menuState.left + menuWidth + 8 : menuState.left - tooltipWidth - 8;

  const emptyMessage =
    menuState.mode === 'mention'
      ? 'No matching members'
      : menuState.mode === 'wikilink'
      ? 'No matching pages'
      : 'No matching blocks';

  return (
    <>
      <EditorContent editor={editor} />

      {/* Inline "Type to search" ghost hint immediately after '/', '@', '#', or '[[' */}
      {menuState.open && menuState.triggerChar !== null && menuState.query === '' && (
        <div
          className="notion-slash-type-hint"
          style={{
            left: menuState.caretRight + 2,
            top: menuState.caretTop,
            height: menuState.lineHeight,
            lineHeight: `${menuState.lineHeight}px`,
            maxWidth: Math.max(60, viewportWidth - menuState.caretRight - 10),
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          Type to search
        </div>
      )}

      {/* Unified Notion-style Floating Inline Command / Mention / WikiLink Menu (standalone fallback) */}
      {!useHostInlineMenu && menuState.open && (
        <div className="notion-slash-menu-shell">
          <div
            ref={menuCardRef}
            onTouchStart={() => {
              menuPointerActiveRef.current = true;
            }}
            onTouchEnd={() => {
              setTimeout(() => {
                menuPointerActiveRef.current = false;
              }, 250);
            }}
            onTouchCancel={() => {
              menuPointerActiveRef.current = false;
            }}
            className="notion-slash-menu"
            style={
              menuState.above && menuState.bottom !== undefined
                ? { left: menuState.left, bottom: menuState.bottom }
                : { left: menuState.left, top: menuState.top }
            }
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="notion-slash-scroll" style={{ maxHeight: menuState.maxListHeight }}>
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
                      const isActive = !isMobileRuntime && flatIndex === selectedIndexRef.current;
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
                          onMouseEnter={() => {
                            if (!isMobileRuntime) setSelectedIndex(flatIndex);
                          }}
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

            {!isMobileRuntime && (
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
            )}
          </div>

          {/* Floating description tooltip beside the active row (Web desktop only) */}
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
