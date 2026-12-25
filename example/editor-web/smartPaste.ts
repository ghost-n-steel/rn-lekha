import MarkdownIt from 'markdown-it';
import frontMatter from 'front-matter';
import {
  parse as parseHtml,
  HTMLElement as ParsedHtmlElement,
  Node as HtmlDomNode,
  NodeType,
} from 'node-html-parser';

const HTML_PARSE_OPTIONS = {
  blockTextElements: {
    script: true,
    noscript: true,
    style: true,
  },
};

const SUPPORTED_CODE_LANGUAGES = [
  'typescript',
  'javascript',
  'python',
  'html',
  'css',
  'sql',
  'json',
  'bash',
  'rust',
  'go',
  'cpp',
  'markdown',
] as const;

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  javascript: 'javascript',
  py: 'python',
  python: 'python',
  html: 'html',
  htm: 'html',
  xml: 'html',
  svg: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  sql: 'sql',
  pgsql: 'sql',
  sqlite: 'sql',
  json: 'json',
  jsonc: 'json',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  shell: 'bash',
  rs: 'rust',
  rust: 'rust',
  go: 'go',
  golang: 'go',
  cpp: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  c: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  md: 'markdown',
  markdown: 'markdown',
  plaintext: 'plaintext',
  text: 'plaintext',
  txt: 'plaintext',
};

export function normalizeCodeLanguage(lang?: string): string {
  const key = (lang || '').trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || 'plaintext';
}

const ALLOWED_TIPTAP_NODES = new Set([
  'doc',
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'hardBreak',
  'image',
  'codeBlock',
  'youtubeCard',
  'callout',
  'bookmark',
  'toggle',
  'wikiLink',
  'mention',
]);

const ALLOWED_TIPTAP_MARKS = new Set([
  'bold',
  'italic',
  'strike',
  'underline',
  'code',
  'link',
  'textStyle',
  'highlight',
]);

const ALLOWED_TIPTAP_NODE_KEYS = new Set(['type', 'content', 'attrs', 'text', 'marks']);
const ALLOWED_CALLOUT_TYPES = new Set(['info', 'tip', 'warning', 'caution']);

function isPlainObject(val: unknown): val is Record<string, any> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isValidTipTapNode(node: unknown, depth: number = 0): boolean {
  if (depth > 64 || !isPlainObject(node)) return false;
  if (typeof node.type !== 'string' || !ALLOWED_TIPTAP_NODES.has(node.type)) {
    return false;
  }
  for (const key of Object.keys(node)) {
    if (!ALLOWED_TIPTAP_NODE_KEYS.has(key)) return false;
  }
  if (node.attrs !== undefined && !isPlainObject(node.attrs)) {
    return false;
  }
  if (node.type === 'text') {
    if (typeof node.text !== 'string') return false;
  } else if (node.text !== undefined && typeof node.text !== 'string') {
    return false;
  }
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) return false;
    for (const mark of node.marks) {
      if (!isPlainObject(mark) || typeof mark.type !== 'string') return false;
      if (!ALLOWED_TIPTAP_MARKS.has(mark.type)) return false;
      if (mark.attrs !== undefined && !isPlainObject(mark.attrs)) return false;
    }
  }
  if (node.content !== undefined) {
    if (!Array.isArray(node.content)) return false;
    for (const child of node.content) {
      if (!isValidTipTapNode(child, depth + 1)) return false;
    }
  }
  return true;
}

export function isValidTipTapDoc(parsed: unknown): parsed is Record<string, any> {
  if (!isPlainObject(parsed)) return false;
  if (parsed.type !== 'doc' || !Array.isArray(parsed.content)) return false;
  for (const key of Object.keys(parsed)) {
    if (key !== 'type' && key !== 'content') return false;
  }
  for (const child of parsed.content) {
    if (!isValidTipTapNode(child, 1)) return false;
  }
  return true;
}

export function hasValidYamlFrontMatter(input: string): boolean {
  const normalized = (input || '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length < 3 || lines[0].trimEnd() !== '---') return false;

  let closeIdx = -1;
  const maxLine = Math.min(lines.length - 1, 41);
  for (let i = 1; i <= maxLine; i++) {
    if (lines[i] === '---' || lines[i] === '...') {
      closeIdx = i;
      break;
    }
  }
  if (closeIdx <= 1) return false;

  const isYamlKeyLine = (line: string) =>
    /^[A-Za-z_][A-Za-z0-9_.-]*\s*:(?:\s.*)?$/.test(line);
  const isYamlComment = (line: string) => /^\s*#/.test(line);

  if (!isYamlKeyLine(lines[1]) && !isYamlComment(lines[1])) {
    return false;
  }

  let seenKey = isYamlKeyLine(lines[1]);
  for (let i = 2; i < closeIdx; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (isYamlComment(line)) continue;
    if (isYamlKeyLine(line)) {
      seenKey = true;
      continue;
    }
    if (
      seenKey &&
      /^(?: {2,}|\t+)(?:-\s.*|[A-Za-z_][A-Za-z0-9_.-]*\s*:(?:\s.*)?|[}\]]\s*,?|[A-Za-z0-9_"'\[{].*)$/.test(
        line
      )
    ) {
      continue;
    }
    return false;
  }

  return seenKey;
}

const mdPasteEngine = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: false,
  breaks: false,
});

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(input: string): string {
  return escapeHtml(input);
}

function decodeHtmlEntitiesMinimal(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);?/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&amp;/gi, '&');
}

function isSafeLinkUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const decoded = decodeHtmlEntitiesMinimal(rawUrl)
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .trim();
  if (!decoded) return false;
  const lower = decoded.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:')
  ) {
    return false;
  }
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(decoded);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    return scheme === 'http' || scheme === 'https' || scheme === 'mailto';
  }
  return decoded.startsWith('/') || decoded.startsWith('#') || decoded.startsWith('./') || decoded.startsWith('../');
}

function isSafeHttpOnlyUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const decoded = decodeHtmlEntitiesMinimal(rawUrl)
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .trim();
  if (!decoded) return false;
  const lower = decoded.toLowerCase();
  return lower.startsWith('https://') || lower.startsWith('http://');
}

function isSafeImageSrc(rawSrc: string): boolean {
  if (!rawSrc) return false;
  const decoded = decodeHtmlEntitiesMinimal(rawSrc)
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .trim();
  if (!decoded) return false;
  const lower = decoded.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:')
  ) {
    return false;
  }
  if (lower.startsWith('data:')) {
    return /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i.test(decoded);
  }
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(decoded);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    return scheme === 'http' || scheme === 'https';
  }
  return true;
}

const DANGEROUS_HTML_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'MATH',
  'LINK',
  'META',
  'BASE',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'TITLE',
  'HEAD',
]);

function unwrapElement(el: ParsedHtmlElement): void {
  const parent = el.parentNode as ParsedHtmlElement | null;
  if (!parent || !Array.isArray(parent.childNodes)) {
    el.remove();
    return;
  }
  const idx = parent.childNodes.indexOf(el);
  if (idx === -1) return;
  const children = [...el.childNodes];
  for (const child of children) {
    (child as any).parentNode = parent;
  }
  parent.childNodes.splice(idx, 1, ...children);
}

function sanitizeStyleAttr(style: string): string {
  if (!style) return '';
  const cleaned = decodeHtmlEntitiesMinimal(style);
  if (/(?:expression\s*\(|javascript:|vbscript:|behavior\s*:|@import|url\s*\()/i.test(cleaned)) {
    return '';
  }
  return style;
}

function normalizeTablesInRoot(root: ParsedHtmlElement): void {
  for (const table of root.querySelectorAll('table')) {
    const headers = table.querySelectorAll('thead th').map((th) => th.textContent.trim());
    let rows = table.querySelectorAll('tbody tr');
    if (rows.length === 0) {
      rows = table.querySelectorAll('tr');
    }
    const paras = rows
      .map((tr) => {
        const cells = tr.querySelectorAll('td');
        const effectiveCells = cells.length > 0 ? cells : tr.querySelectorAll('th');
        const line = effectiveCells
          .map((cell, idx) =>
            headers[idx] && cells.length > 0
              ? `<strong>${escapeHtml(headers[idx])}:</strong> ${cell.innerHTML}`
              : cell.innerHTML
          )
          .join(' · ');
        return line ? `<p>${line}</p>` : '';
      })
      .filter(Boolean)
      .join('');
    table.replaceWith(paras || '<p></p>');
  }
}

function sanitizeHtmlTree(
  root: ParsedHtmlElement,
  options: { normalizeRichStyles?: boolean; convertTables?: boolean } = {}
): void {
  const walkSanitize = (node: HtmlDomNode) => {
    if (node.nodeType !== NodeType.ELEMENT_NODE) return;
    const el = node as ParsedHtmlElement;
    const tag = (el.tagName || '').toUpperCase();

    if (DANGEROUS_HTML_TAGS.has(tag)) {
      el.remove();
      return;
    }

    // Recurse children first so unwrapping/rewriting works cleanly bottom-up
    for (const child of [...el.childNodes]) {
      walkSanitize(child);
    }

    // Strip all on* event attributes and dangerous URL/behavior attributes
    const rawAttrs = el.rawAttributes || {};
    for (const attrName of Object.keys(rawAttrs)) {
      const lowerAttr = attrName.toLowerCase();
      if (
        lowerAttr.startsWith('on') ||
        lowerAttr === 'srcdoc' ||
        lowerAttr === 'formaction' ||
        lowerAttr === 'xlink:href' ||
        lowerAttr === 'xmlns'
      ) {
        el.removeAttribute(attrName);
      }
    }

    if (tag === 'A') {
      const href = (el.getAttribute('href') || '').trim();
      if (!isSafeLinkUrl(href)) {
        unwrapElement(el);
        return;
      }
    }

    if (tag === 'IMG') {
      const src = (el.getAttribute('src') || '').trim();
      if (!src || !isSafeImageSrc(src)) {
        el.remove();
        return;
      }
    }

    const styleAttr = el.getAttribute('style');
    if (styleAttr) {
      const safeStyle = sanitizeStyleAttr(styleAttr);
      if (!safeStyle) el.removeAttribute('style');
    }

    if (options.normalizeRichStyles) {
      if (tag === 'HTML' || tag === 'BODY') {
        unwrapElement(el);
        return;
      }

      const idAttr = el.getAttribute('id') || '';
      const style = el.getAttribute('style') || '';

      // Unwrap Google Docs fake <b style="font-weight:normal;" id="docs-internal-guid-...">
      if (
        tag === 'B' &&
        (/font-weight\s*:\s*(?:normal|[1-4]00)\b/i.test(style) ||
          idAttr.startsWith('docs-internal-guid-'))
      ) {
        unwrapElement(el);
        return;
      }

      if (tag === 'SPAN' || tag === 'FONT') {
        const isBold = /font-weight\s*:\s*(?:bold|bolder|[6-9]00)\b/i.test(style);
        const isItalic = /font-style\s*:\s*italic\b/i.test(style);
        const isUnderline = /text-decoration(?:-line)?\s*:[^;]*\bunderline\b/i.test(style);
        const isStrike = /text-decoration(?:-line)?\s*:[^;]*\bline-through\b/i.test(style);

        let inner = el.innerHTML;
        if (isStrike) inner = `<s>${inner}</s>`;
        if (isUnderline) inner = `<u>${inner}</u>`;
        if (isItalic) inner = `<em>${inner}</em>`;
        if (isBold) inner = `<strong>${inner}</strong>`;

        if (isBold || isItalic || isUnderline || isStrike) {
          el.replaceWith(inner);
          return;
        }
        unwrapElement(el);
        return;
      }

      // Clean noisy editor metadata attributes from Google Docs / Apple Notes
      el.removeAttribute('dir');
      el.removeAttribute('id');
      if (tag !== 'PRE' && tag !== 'CODE') {
        el.removeAttribute('style');
      }
    }
  };

  for (const child of [...root.childNodes]) {
    walkSanitize(child);
  }

  if (options.convertTables) {
    normalizeTablesInRoot(root);
  }
}

export function sanitizeAndNormalizeRichHtml(rawHtml: string): string {
  const root = parseHtml(rawHtml || '', HTML_PARSE_OPTIONS);
  sanitizeHtmlTree(root, { normalizeRichStyles: true, convertTables: true });
  return root.innerHTML.trim() || '<p></p>';
}

function hasClass(el: any, cls: string): boolean {
  if (!el) return false;
  if (el.classList && typeof el.classList.contains === 'function') {
    return el.classList.contains(cls);
  }
  const attr =
    typeof el.getAttribute === 'function' ? el.getAttribute('class') || '' : el.className || '';
  return String(attr).split(/\s+/).includes(cls);
}

function extractYoutubeVideoId(url: string): string {
  if (!url || !isSafeHttpOnlyUrl(url)) return '';
  let candidate = '';
  if (url.includes('youtu.be/')) {
    candidate = url.split('youtu.be/')[1]?.split(/[?&#/]/)[0] || '';
  } else if (url.includes('youtube.com/watch')) {
    const match = url.match(/[?&]v=([^&#]+)/);
    candidate = match ? match[1] : '';
  } else if (url.includes('youtube.com/shorts/')) {
    candidate = url.split('youtube.com/shorts/')[1]?.split(/[?&#/]/)[0] || '';
  } else if (url.includes('youtube.com/embed/')) {
    candidate = url.split('youtube.com/embed/')[1]?.split(/[?&#/]/)[0] || '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : '';
}

function renderYoutubeCardHtml(url: string, rawTitle?: string): string {
  if (!isSafeHttpOnlyUrl(url)) {
    return `<p>${escapeHtml(rawTitle || url)}</p>`;
  }
  const videoId = extractYoutubeVideoId(url);
  if (!videoId) {
    return `<p><a href="${escapeAttr(url)}">${escapeHtml(rawTitle || url)}</a></p>`;
  }
  const title = (rawTitle || `YouTube Video • ${videoId}`).trim();
  const thumbUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  return (
    `<div class="youtube-preview-card" data-src="${escapeAttr(url)}" data-video-id="${escapeAttr(videoId)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
    `<div class="youtube-card-header"><span class="youtube-logo-badge">▶ YouTube Video</span></div>` +
    `<div class="youtube-thumb-wrapper"><img class="youtube-thumb-img" src="${escapeAttr(thumbUrl)}" alt="${escapeAttr(title)}" loading="lazy" /></div>` +
    `<div class="youtube-card-info"><div class="youtube-card-title">${escapeHtml(title)}</div><div class="youtube-card-url">${escapeHtml(url)}</div></div>` +
    `</div>`
  );
}

function renderBookmarkCardHtml(url: string, rawTitle?: string): string {
  if (!isSafeHttpOnlyUrl(url)) {
    return `<p>${escapeHtml(rawTitle || '')}</p>`;
  }
  const title = (rawTitle || url || 'Web Bookmark').trim();
  return (
    `<div class="notion-bookmark-container" data-url="${escapeAttr(url)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
    `<div class="notion-bookmark"><div class="notion-bookmark-content">` +
    `<div class="notion-bookmark-title">${escapeHtml(title)}</div>` +
    `<div class="notion-bookmark-url">🔗 ${escapeHtml(url)}</div>` +
    `</div><div class="notion-bookmark-thumb">WEB</div></div></div>`
  );
}

function transformInlineTokens(
  root: ParsedHtmlElement,
  mentions: Array<{ id: string; name: string }>,
  wikiLinks: Array<{ title: string; pageId: string }>
): void {
  const SKIP_TAGS = new Set(['CODE', 'PRE', 'A', 'SCRIPT', 'STYLE']);
  const sortedMentions = [...mentions].sort((a, b) => b.name.length - a.name.length);

  const transformSegment = (text: string): string | null => {
    let changed = false;
    let working = text;

    const stashed: string[] = [];
    const stash = (str: string) => {
      const i = stashed.length;
      stashed.push(str);
      return `\u0000PKS${i}\u0000`;
    };

    working = working.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, rawLeft, rawRight) => {
      changed = true;
      if (rawRight !== undefined) {
        const pageId = String(rawLeft).trim();
        const title = String(rawRight).trim() || pageId;
        return stash(
          `<span class="wikilink-chip" data-wikilink="${escapeAttr(title)}" data-page-id="${escapeAttr(pageId)}" contenteditable="false"><span class="wikilink-icon">#</span>${escapeHtml(title)}</span>`
        );
      }
      const title = String(rawLeft).trim();
      const matched = wikiLinks.find(
        (w) =>
          w.title.toLowerCase() === title.toLowerCase() ||
          w.pageId.toLowerCase() === title.toLowerCase()
      );
      const t = matched ? matched.title : title;
      const pid = matched ? matched.pageId : '';
      return stash(
        `<span class="wikilink-chip" data-wikilink="${escapeAttr(t)}" data-page-id="${escapeAttr(pid)}" contenteditable="false"><span class="wikilink-icon">#</span>${escapeHtml(t)}</span>`
      );
    });

    for (const m of sortedMentions) {
      if (!m?.name) continue;
      const esc = m.name
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\s+/g, '\\s+');
      if (!esc) continue;
      const re = new RegExp(`(^|[\\s(["'])@${esc}(?=$|[\\s.,!?;:)\\]"'\\u0000])`, 'gi');
      working = working.replace(re, (_m, prefix) => {
        changed = true;
        return `${prefix}${stash(
          `<span data-type="mention" class="mention-chip" data-id="${escapeAttr(m.id)}" data-label="${escapeAttr(m.name)}">@${escapeHtml(m.name)}</span>`
        )}`;
      });
    }

    working = working.replace(
      /(^|[\s(["'])@([A-Za-z][A-Za-z0-9_.-]*)(?=$|[\s.,!?;:)\]"'\u0000])/g,
      (_m, prefix, handle) => {
        changed = true;
        const matched = sortedMentions.find(
          (m) =>
            m.id.toLowerCase() === handle.toLowerCase() ||
            m.name.toLowerCase() === handle.toLowerCase()
        );
        const id = matched ? matched.id : handle;
        const name = matched ? matched.name : handle;
        return `${prefix}${stash(
          `<span data-type="mention" class="mention-chip" data-id="${escapeAttr(id)}" data-label="${escapeAttr(name)}">@${escapeHtml(name)}</span>`
        )}`;
      }
    );

    if (!changed) return null;
    return escapeHtml(working).replace(/\u0000PKS(\d+)\u0000/g, (_m, i) => stashed[Number(i)] || '');
  };

  const walk = (node: HtmlDomNode) => {
    if (node.nodeType !== NodeType.ELEMENT_NODE) return;
    const el = node as ParsedHtmlElement;
    const tag = (el.tagName || '').toUpperCase();
    if (SKIP_TAGS.has(tag) || hasClass(el, 'mention-chip') || hasClass(el, 'wikilink-chip')) {
      return;
    }
    const children = [...el.childNodes];
    for (const child of children) {
      if (child.nodeType === NodeType.TEXT_NODE) {
        const rep = transformSegment(child.text);
        if (rep !== null) {
          const frag = parseHtml(rep, HTML_PARSE_OPTIONS);
          for (const ins of frag.childNodes) {
            (ins as any).parentNode = el;
          }
          const idx = el.childNodes.indexOf(child);
          if (idx !== -1) {
            el.childNodes.splice(idx, 1, ...frag.childNodes);
          }
        }
      } else {
        walk(child);
      }
    }
  };

  walk(root);
}

export function pasteMarkdownToHtml(
  markdown: string,
  mentions: Array<{ id: string; name: string }> = [],
  wikiLinks: Array<{ title: string; pageId: string }> = []
): string {
  let body = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  try {
    if (hasValidYamlFrontMatter(body) && frontMatter.test(body)) {
      body = frontMatter(body).body;
    }
  } catch (_) {}
  if (!body.trim()) return '<p></p>';

  const root = parseHtml(mdPasteEngine.render(body), HTML_PARSE_OPTIONS);

  for (const a of root.querySelectorAll('a')) {
    const href = (a.getAttribute('href') || '').trim();
    if (/^mention:/i.test(href)) {
      const rawId = href.slice('mention:'.length);
      let id = rawId;
      try {
        id = decodeURIComponent(rawId);
      } catch (_) {}
      const label = a.textContent.trim().replace(/^@+/, '') || id;
      a.replaceWith(
        `<span data-type="mention" class="mention-chip" data-id="${escapeAttr(id)}" data-label="${escapeAttr(label)}">@${escapeHtml(label)}</span>`
      );
    }
  }

  // Sanitize untrusted raw HTML inside Markdown BEFORE trusted component transforms
  sanitizeHtmlTree(root, { normalizeRichStyles: false, convertTables: false });

  // Normalize fenced code languages inside <pre> -> <code> (avoid node-html-parser@9 'pre > code' bug)
  for (const pre of root.querySelectorAll('pre')) {
    const codeEl = pre.querySelector('code');
    if (!codeEl) continue;
    const cls = codeEl.getAttribute('class') || '';
    const m = /language-([a-z0-9_+-]+)/i.exec(cls);
    if (m) {
      codeEl.setAttribute('class', `language-${normalizeCodeLanguage(m[1])}`);
    } else {
      codeEl.setAttribute('class', 'language-plaintext');
    }
  }

  for (const ul of root.querySelectorAll('ul')) {
    const directLis = ul.childNodes.filter(
      (n): n is ParsedHtmlElement =>
        n.nodeType === NodeType.ELEMENT_NODE &&
        ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'LI'
    );
    const hasTask = directLis.some((li) => {
      const firstP = li.childNodes.find(
        (n): n is ParsedHtmlElement =>
          n.nodeType === NodeType.ELEMENT_NODE &&
          ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'P'
      );
      const targetEl = firstP || li;
      return /^\s*\[([ xX])\]\s+/.test(targetEl.innerHTML);
    });
    if (!hasTask) continue;

    ul.setAttribute('data-type', 'taskList');
    for (const li of directLis) {
      const firstP = li.childNodes.find(
        (n): n is ParsedHtmlElement =>
          n.nodeType === NodeType.ELEMENT_NODE &&
          ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'P'
      );
      const targetEl = firstP || li;
      const match = /^\s*\[([ xX])\]\s+([\s\S]*)$/.exec(targetEl.innerHTML);
      if (!match) continue;
      const checked = match[1].toLowerCase() === 'x';
      targetEl.set_content(match[2]);
      li.setAttribute('data-type', 'taskItem');
      li.setAttribute('data-checked', checked ? 'true' : 'false');
      const innerContent = firstP ? li.innerHTML : `<p>${li.innerHTML}</p>`;
      li.set_content(
        `<label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div>${innerContent}</div>`
      );
    }
  }

  for (const bq of root.querySelectorAll('blockquote')) {
    const firstP = bq.childNodes.find(
      (n): n is ParsedHtmlElement =>
        n.nodeType === NodeType.ELEMENT_NODE &&
        ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'P'
    );
    if (!firstP) continue;
    const rawHtml = firstP.innerHTML.trim();
    const match = /^\[!([A-Z]+)\](?:<br\s*\/?>|\n|\s|$)([\s\S]*)$/i.exec(rawHtml);
    if (!match) continue;
    const rawType = match[1].toLowerCase();
    const mappedType = rawType === 'note' ? 'info' : rawType;
    const calloutType = ALLOWED_CALLOUT_TYPES.has(mappedType) ? mappedType : 'info';
    const rest = match[2].trim();
    if (rest) firstP.set_content(rest);
    else firstP.remove();
    const innerHtml = bq.innerHTML.trim() || '<p></p>';
    bq.replaceWith(
      `<div class="notion-callout ${escapeAttr(calloutType)}" data-type="${escapeAttr(calloutType)}">${innerHtml}</div>`
    );
  }

  for (const details of root.querySelectorAll('details')) {
    const summaryEl = details.childNodes.find(
      (n): n is ParsedHtmlElement =>
        n.nodeType === NodeType.ELEMENT_NODE &&
        ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'SUMMARY'
    );
    const summaryTitle = summaryEl?.textContent.trim() || 'Toggle Section';
    summaryEl?.remove();
    const innerHtml = details.innerHTML.trim() || '<p></p>';
    details.setAttribute('class', 'notion-toggle');
    details.setAttribute('open', 'true');
    details.set_content(
      `<summary class="notion-toggle-summary"><span class="notion-toggle-title">${escapeHtml(summaryTitle)}</span></summary><div class="notion-toggle-content">${innerHtml}</div>`
    );
  }

  for (const p of root.querySelectorAll('p')) {
    const nonWs = p.childNodes.filter(
      (n) => !(n.nodeType === NodeType.TEXT_NODE && !n.rawText.trim())
    );
    if (nonWs.length !== 1 || nonWs[0].nodeType !== NodeType.ELEMENT_NODE) continue;
    const linkEl = nonWs[0] as ParsedHtmlElement;
    if ((linkEl.tagName || '').toUpperCase() !== 'A') continue;
    const href = (linkEl.getAttribute('href') || '').trim();
    const text = linkEl.textContent.trim();
    if (!href) continue;
    if (text.startsWith('▶')) {
      p.replaceWith(renderYoutubeCardHtml(href, text.replace(/^▶\s*/, '')));
    } else if (text.startsWith('🔖')) {
      p.replaceWith(renderBookmarkCardHtml(href, text.replace(/^🔖\s*/, '')));
    }
  }

  normalizeTablesInRoot(root);

  transformInlineTokens(root, mentions, wikiLinks);
  return root.innerHTML.trim() || '<p></p>';
}

function stripStringsAndComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, ' "" ');
}

function looksLikeNaturalProse(text: string): boolean {
  const stripped = stripStringsAndComments(text).trim();
  if (!stripped) return false;
  const lines = stripped.split('\n').map((l) => l.trim()).filter(Boolean);

  // Sentence ending with period on prose words (e.g. "...to continue.", "...VIP guests.")
  const prosePeriodLines = lines.filter(
    (l) => /[A-Za-z]{2,}\.\s*$/.test(l) && !/\breturn\b|console\.|std::/.test(l)
  );
  const stopwordRe =
    /\b(?:the|is|are|was|were|be|been|have|has|had|will|would|could|should|can|may|might|to|for|with|from|into|of|in|on|at|by|if|then|therefore|our|your|their|all|this|that|these|those|and|or|but|please|need)\b/gi;
  const stopwordMatches = stripped.match(stopwordRe) || [];

  if (prosePeriodLines.length > 0 && stopwordMatches.length >= 2) {
    return true;
  }
  if (
    lines.length <= 4 &&
    stopwordMatches.length >= 3 &&
    !/[{}`]|=>|def\s+\w+\s*\(|function\s+\w+\s*\(|#include\b/.test(stripped)
  ) {
    return true;
  }
  if (/^(?:Please|We need|Agenda|Note:|From:|To:|Subject:|Date:|Ingredients:|Step \d+:)/m.test(stripped)) {
    return true;
  }
  return false;
}

function countValidMarkdownListLines(text: string): number {
  const lines = text.split('\n');
  let count = 0;
  let lastOrderedNum: number | null = null;
  for (const line of lines) {
    if (/^\s*[-*+]\s+\S/.test(line)) {
      count++;
      continue;
    }
    const ord = /^\s*(\d+)\.\s+\S/.exec(line);
    if (ord) {
      const n = parseInt(ord[1], 10);
      // Avoid treating 4-digit years ("1984. A classic novel...") as ordered lists
      if (lastOrderedNum === null) {
        if (n >= 0 && n <= 20) {
          lastOrderedNum = n;
          count++;
        }
      } else if (n === lastOrderedNum + 1 || (n >= 1 && n <= 20)) {
        lastOrderedNum = n;
        count++;
      }
    }
  }
  return count;
}

export type SmartPasteResult =
  | { kind: 'html'; html: string }
  | { kind: 'json'; json: Record<string, any> }
  | { kind: 'code'; language: string; code: string };

export function detectSmartClipboardContent(params: {
  plain: string;
  html?: string;
  vscodeEditorData?: string;
  lowlight: any;
  mentions?: Array<{ id: string; name: string }>;
  wikiLinks?: Array<{ title: string; pageId: string }>;
}): SmartPasteResult | null {
  const plain = (params.plain || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const trimmed = plain.trim();
  const html = (params.html || '').trim();
  if (!trimmed && !html) return null;
  const hasRichSemanticTags = /<(h[1-6]|strong|b|em|i|u|s|del|strike|ul|ol|li|blockquote|a|table|details|pre|code)\b/i.test(
    html
  );
  const hasGoogleDocsMarker = /id=["']docs-internal-guid-/i.test(html);
  const hasInlineRichStyles =
    /style\s*=\s*["'][^"']*(?:font-weight\s*:\s*(?:bold|bolder|[6-9]00)|font-style\s*:\s*italic|text-decoration(?:-line)?\s*:\s*[^"']*(?:underline|line-through))/i.test(
      html
    );
  const hasRealRichHtml =
    Boolean(html) &&
    !params.vscodeEditorData &&
    (hasRichSemanticTags || hasGoogleDocsMarker || hasInlineRichStyles);

  if (!trimmed && hasRealRichHtml) {
    return {
      kind: 'html',
      html: sanitizeAndNormalizeRichHtml(html),
    };
  }
  if (!trimmed) return null;

  // 1. Explicit IDE clipboard metadata (e.g. VS Code copy)
  if (params.vscodeEditorData) {
    try {
      const meta = JSON.parse(params.vscodeEditorData);
      const mode = typeof meta?.mode === 'string' ? meta.mode.toLowerCase() : '';
      if (mode === 'markdown') {
        return {
          kind: 'html',
          html: pasteMarkdownToHtml(plain, params.mentions, params.wikiLinks),
        };
      }
      if (mode && mode !== 'plaintext') {
        return {
          kind: 'code',
          language: normalizeCodeLanguage(mode),
          code: plain.replace(/\n+$/, ''),
        };
      }
    } catch (_) {}
  }

  // 2. JSON Document / JSON Object Detection
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (isValidTipTapDoc(parsed)) {
          return { kind: 'json', json: parsed };
        }
        if (parsed.format === 'rn-lekha' && parsed.content) {
          if (isValidTipTapDoc(parsed.content.tiptapJson)) {
            return { kind: 'json', json: parsed.content.tiptapJson };
          }
          if (typeof parsed.content.html === 'string') {
            return { kind: 'html', html: sanitizeAndNormalizeRichHtml(parsed.content.html) };
          }
        }
      }
      if (trimmed.includes('\n') || trimmed.startsWith('{')) {
        return {
          kind: 'code',
          language: 'json',
          code: plain.replace(/\n+$/, ''),
        };
      }
    } catch (_) {}
  }

  // 3. Score Markdown vs Unfenced Source Code
  const hasFencedCode = /^(?:```|~~~)/m.test(trimmed);
  const hasTaskList = /^\s*[-*+]\s+\[[ xX]\]\s+/m.test(trimmed);
  const hasCallout = /^\s*>\s*\[!(INFO|NOTE|WARNING|TIP|CAUTION)\]/im.test(trimmed);
  const hasDetails = /<details[\s>][\s\S]*<\/details>/i.test(trimmed);
  const hasWikiLink = /\[\[[^\]\n]+\]\]/.test(trimmed);
  const hasMdTable = /\|.*\|\s*\n\s*\|[-:| ]+\|/.test(trimmed);
  const hasMdLink = /\[[^\]\n]+\]\((https?:\/\/|mailto:|\/)[^)\s]+\)/.test(trimmed);
  const hasBoldOrStrike = /\*\*[^*\n]+\*\*|~~[^~\n]+~~/.test(trimmed);
  const hasHeading = /^#{1,6}\s+\S/m.test(trimmed);
  const hasListLines = countValidMarkdownListLines(trimmed);
  const hasBlockquote = /^>\s+\S/m.test(trimmed);
  const hasFrontmatter = hasValidYamlFrontMatter(trimmed);
  const hasHrCount = (trimmed.match(/^---\s*$/gm) || []).length;

  // Strong structural code signals (strictly gated against natural-language English prose)
  const codePatterns: Array<{ re: RegExp; lang?: string; weight: number }> = [
    { re: /^#!\/(?:usr\/bin\/env\s+|bin\/)(?:ba)?sh/m, lang: 'bash', weight: 5 },
    { re: /^#!\/usr\/bin\/env\s+python/m, lang: 'python', weight: 5 },
    {
      re: /^\s*(?:async\s+)?def\s+[A-Za-z_]\w*\s*\([^)]*\)\s*(?:->\s*[^:\n]+)?\s*:/m,
      lang: 'python',
      weight: 4,
    },
    {
      re: /^\s*from\s+[A-Za-z_][\w.]*\s+import\s+(?:\*|\([^)]+\)|[A-Za-z_]\w*(?:\s+as\s+[A-Za-z_]\w*)?(?:\s*,\s*[A-Za-z_]\w*(?:\s+as\s+[A-Za-z_]\w*)?)*)\s*(?:#.*)?$/m,
      lang: 'python',
      weight: 4,
    },
    {
      re: /^\s*(?:import\s+(?:type\s+)?(?:\{[^}]+\}|[A-Za-z_*$][\w*$]*(?:\s*,\s*\{[^}]+\})?)\s+from\s+['"][^'"]+['"]|export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|class|interface|type|enum)\s+[A-Za-z_$]\w*)/m,
      lang: 'typescript',
      weight: 4,
    },
    {
      re: /^\s*(?:export\s+)?interface\s+[A-Z]\w*(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/m,
      lang: 'typescript',
      weight: 4,
    },
    {
      re: /^\s*(?:export\s+)?type\s+[A-Z]\w*(?:<[^>]+>)?\s*=\s*(?:\{|\[|\(|['"`]|(?:string|number|boolean|unknown|any|never|void|null|undefined|Record|Partial|Required|Pick|Omit|Readonly|Array)\b|[A-Z]\w*(?:<[^>]+>)?(?:\s*[|&]\s*[A-Za-z0-9_<>{}\[\]"'` ]+)+\s*;?\s*$)/m,
      lang: 'typescript',
      weight: 4,
    },
    {
      re: /^\s*(?:const|let|var)\s+(?:\{[^}]+\}|\[[^\]]+\]|[A-Za-z_$]\w*)(?:\s*:\s*[\w<>[\]| &]+)?\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[\[{'"`0-9]|true\b|false\b|null\b|undefined\b|new\s+[A-Z]\w*|[A-Za-z_$]\w*\s*\()/m,
      lang: 'typescript',
      weight: 2,
    },
    { re: /=>\s*(?:\{|\()/m, lang: 'typescript', weight: 2 },
    { re: /\bconsole\.(?:log|warn|error|info|debug)\s*\(/m, lang: 'javascript', weight: 3 },
    {
      re: /^\s*(?:pub(?:\([^)]+\))?\s+)?(?:async\s+)?fn\s+[A-Za-z_]\w*\s*(?:<[^>]+>)?\s*\([^)]*\)(?:\s*->\s*[^{\n]+)?\s*\{/m,
      lang: 'rust',
      weight: 4,
    },
    {
      re: /^\s*(?:pub(?:\([^)]+\))?\s+)?(?:struct|enum)\s+[A-Z]\w*(?:<[^>]+>)?\s*(?:\{|\([^)]*\)\s*;)/m,
      lang: 'rust',
      weight: 4,
    },
    {
      re: /^\s*impl(?:<[^>]+>)?\s+(?:[A-Z]\w*(?:<[^>]+>)?\s+for\s+)?[A-Z]\w*(?:<[^>]+>)?\s*\{/m,
      lang: 'rust',
      weight: 4,
    },
    {
      re: /^\s*func\s+(?:\([^)]+\)\s*)?[A-Za-z_]\w*\s*\([^)]*\)[^{\n]*\{/m,
      lang: 'go',
      weight: 4,
    },
    { re: /^\s*package\s+[a-z_]\w*\s*(?:\/\/.*)?$/m, lang: 'go', weight: 2 },
    { re: /^\s*#include\s*[<"][^>"]+[>"]/m, lang: 'cpp', weight: 4 },
    { re: /\bstd::[A-Za-z_]\w*/m, lang: 'cpp', weight: 3 },
    {
      re: /^\s*(?:WITH\s+[\s\S]+?\s+)?SELECT\s+(?:DISTINCT\s+)?(?:\*|[A-Za-z_][\w.*]*(?:\s+AS\s+\w+)?(?:\s*,\s*[A-Za-z_][\w.*]*(?:\s+AS\s+\w+)?)*|[A-Za-z_]+\([^)]*\)(?:\s*,\s*[^\n]+)*)\s+FROM\s+[A-Za-z_"`\[]\w*(?:[\s\S]*?\b(?:WHERE|JOIN|INNER\s+JOIN|LEFT\s+JOIN|RIGHT\s+JOIN|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|UNION)\b|\s*;?\s*$)/im,
      lang: 'sql',
      weight: 4,
    },
    {
      re: /^\s*CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"\[]?[A-Za-z_][\w.]*[`"\]]?\s*(?:\(|AS\s+SELECT\b)/im,
      lang: 'sql',
      weight: 4,
    },
    {
      re: /^\s*INSERT\s+INTO\s+[`"\[]?[A-Za-z_][\w.]*[`"\]]?(?:\s*\([^)]+\))?\s+(?:VALUES\s*\(|SELECT\b|DEFAULT\s+VALUES\b)/im,
      lang: 'sql',
      weight: 4,
    },
    {
      re: /^\s*ALTER\s+TABLE\s+[`"\[]?[A-Za-z_][\w.]*[`"\]]?\s+(?:ADD|DROP|ALTER|MODIFY|RENAME|CHANGE)\s+(?:COLUMN|CONSTRAINT|INDEX|PRIMARY|FOREIGN|UNIQUE|TO\b)/im,
      lang: 'sql',
      weight: 4,
    },
    {
      re: /^\s*(?:UPDATE\s+[`"\[]?[A-Za-z_][\w.]*[`"\]]?\s+SET\s+[A-Za-z_]\w*\s*=|DELETE\s+FROM\s+[`"\[]?[A-Za-z_][\w.]*[`"\]]?\s+(?:WHERE\b|;?\s*$))/im,
      lang: 'sql',
      weight: 4,
    },
    {
      re: /^<!DOCTYPE\s+html>|^<(?:html|div|section|main|script|style|head|body)[\s>]/i,
      lang: 'html',
      weight: 3,
    },
    { re: /^[.#]?[a-zA-Z0-9_-]+\s*\{\s*\n?\s*[a-z-]+\s*:\s*[^;\n]+;/m, lang: 'css', weight: 3 },
    { re: /;\s*$/m, weight: 1 },
    { re: /\{\s*$/m, weight: 1 },
    { re: /^\s*\}\s*[;)]?$/m, weight: 1 },
  ];

  let codeScore = 0;
  let patternLangHint: string | undefined;
  for (const p of codePatterns) {
    if (p.re.test(trimmed)) {
      codeScore += p.weight;
      if (p.lang && !patternLangHint) patternLangHint = p.lang;
    }
  }

  let mdScore = 0;
  if (hasFencedCode) mdScore += 5;
  if (hasTaskList) mdScore += 5;
  if (hasCallout) mdScore += 5;
  if (hasDetails) mdScore += 4;
  if (hasFrontmatter) mdScore += 4;
  if (hasWikiLink) mdScore += 3;
  if (hasMdTable) mdScore += 3;
  if (hasMdLink) mdScore += 2;
  if (hasBoldOrStrike) mdScore += 2;
  if (hasHeading && codeScore < 3) mdScore += 3;
  if (hasListLines >= 2) mdScore += 3;
  else if (hasListLines === 1 && mdScore > 0) mdScore += 1;
  if (hasBlockquote) mdScore += 2;
  if (hasHrCount >= 2 && !hasFrontmatter) mdScore += 3;

  // If browser/Google Docs/Word/Apple Notes already supplied rich HTML AND clipboard isn't raw markdown syntax,
  // sanitize & normalize the rich HTML instead of letting plain-text list markers or code heuristics override it!
  const htmlHasListOrQuote = /<(?:ul|ol|blockquote)\b/i.test(html);
  const hasExplicitRawMarkdown =
    hasFencedCode ||
    hasTaskList ||
    hasCallout ||
    hasDetails ||
    hasFrontmatter ||
    hasWikiLink ||
    hasMdTable ||
    hasMdLink ||
    hasBoldOrStrike ||
    hasHeading ||
    (!htmlHasListOrQuote && (hasListLines >= 2 || hasBlockquote));

  if (hasRealRichHtml && !hasExplicitRawMarkdown) {
    return {
      kind: 'html',
      html: sanitizeAndNormalizeRichHtml(html),
    };
  }

  // Prefer Markdown when document-level Markdown syntax clearly wins
  if (mdScore >= 3 && (hasFencedCode || hasTaskList || hasCallout || hasHeading || mdScore >= codeScore)) {
    return {
      kind: 'html',
      html: pasteMarkdownToHtml(plain, params.mentions, params.wikiLinks),
    };
  }

  // Otherwise run lowlight auto-detection for unfenced Source Code (never on natural English prose)
  let detectedLang: string | undefined;
  let relevance = 0;
  try {
    if (params.lowlight?.highlightAuto) {
      const res = params.lowlight.highlightAuto(trimmed, {
        subset: [...SUPPORTED_CODE_LANGUAGES],
      });
      detectedLang = res?.data?.language;
      relevance = res?.data?.relevance || 0;
    }
  } catch (_) {}

  const lineCount = trimmed.split('\n').length;
  const hasCodePunctuation = /[{}();=]/.test(trimmed);
  const proseLike = looksLikeNaturalProse(trimmed);

  const isCode =
    codeScore >= 4 ||
    (codeScore >= 3 && !proseLike) ||
    (codeScore >= 2 && relevance >= 4 && !proseLike) ||
    (relevance >= 8 && hasCodePunctuation && lineCount >= 2 && !proseLike && Boolean(patternLangHint));

  if (isCode) {
    const chosenLang = normalizeCodeLanguage(patternLangHint || detectedLang || 'plaintext');
    return {
      kind: 'code',
      language: chosenLang,
      code: plain.replace(/\n+$/, ''),
    };
  }

  // Single strong inline markdown (e.g. "## Section Title" or "- [ ] Single task")
  if (mdScore >= 2) {
    return {
      kind: 'html',
      html: pasteMarkdownToHtml(plain, params.mentions, params.wikiLinks),
    };
  }

  return null;
}
