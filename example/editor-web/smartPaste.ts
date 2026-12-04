import MarkdownIt from 'markdown-it';
import frontMatter from 'front-matter';
import {
  parse as parseHtml,
  HTMLElement as ParsedHtmlElement,
  Node as HtmlDomNode,
  NodeType,
} from 'node-html-parser';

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
};

export function normalizeCodeLanguage(lang?: string): string {
  const key = (lang || '').trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || 'typescript';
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
  if (!url) return '';
  if (url.includes('youtu.be/')) {
    return url.split('youtu.be/')[1]?.split(/[?&#]/)[0] || '';
  }
  if (url.includes('youtube.com/watch')) {
    const match = url.match(/[?&]v=([^&#]+)/);
    return match ? match[1] : '';
  }
  if (url.includes('youtube.com/shorts/')) {
    return url.split('youtube.com/shorts/')[1]?.split(/[?&#]/)[0] || '';
  }
  if (url.includes('youtube.com/embed/')) {
    return url.split('youtube.com/embed/')[1]?.split(/[?&#]/)[0] || '';
  }
  return '';
}

function renderYoutubeCardHtml(url: string, rawTitle?: string): string {
  const videoId = extractYoutubeVideoId(url);
  const title = (rawTitle || (videoId ? `YouTube Video • ${videoId}` : 'YouTube Video')).trim();
  const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
  return (
    `<div class="youtube-preview-card" data-src="${escapeAttr(url)}" data-video-id="${escapeAttr(videoId)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
    `<div class="youtube-card-header"><span class="youtube-logo-badge">▶ YouTube Video</span></div>` +
    `<div class="youtube-thumb-wrapper"><img class="youtube-thumb-img" src="${escapeAttr(thumbUrl)}" alt="${escapeAttr(title)}" loading="lazy" /></div>` +
    `<div class="youtube-card-info"><div class="youtube-card-title">${escapeHtml(title)}</div><div class="youtube-card-url">${escapeHtml(url)}</div></div>` +
    `</div>`
  );
}

function renderBookmarkCardHtml(url: string, rawTitle?: string): string {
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

    working = working.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, rawTitle) => {
      changed = true;
      const title = String(rawTitle).trim();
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
      const esc = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[\\s(])@${esc}(?=$|[\\s.,!?;:)\\u0000])`, 'g');
      working = working.replace(re, (_m, prefix) => {
        changed = true;
        return `${prefix}${stash(
          `<span data-type="mention" class="mention-chip" data-id="${escapeAttr(m.id)}" data-label="${escapeAttr(m.name)}">@${escapeHtml(m.name)}</span>`
        )}`;
      });
    }

    working = working.replace(
      /(^|[\s(])@([A-Za-z][A-Za-z0-9_.-]*)(?=$|[\s.,!?;:)\u0000])/g,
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
          const frag = parseHtml(rep);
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
  let body = (markdown || '').replace(/\r\n?/g, '\n');
  try {
    if (frontMatter.test(body)) {
      body = frontMatter(body).body;
    }
  } catch (_) {}
  if (!body.trim()) return '<p></p>';

  const root = parseHtml(mdPasteEngine.render(body));

  // Normalize fenced code languages inside <pre><code class="language-...">
  for (const codeEl of root.querySelectorAll('pre > code')) {
    const cls = codeEl.getAttribute('class') || '';
    const m = /language-([a-z0-9_+-]+)/i.exec(cls);
    if (m) {
      codeEl.setAttribute('class', `language-${normalizeCodeLanguage(m[1])}`);
    } else {
      codeEl.setAttribute('class', 'language-typescript');
    }
  }

  for (const ul of root.querySelectorAll('ul')) {
    const directLis = ul.childNodes.filter(
      (n): n is ParsedHtmlElement =>
        n.nodeType === NodeType.ELEMENT_NODE &&
        ((n as ParsedHtmlElement).tagName || '').toUpperCase() === 'LI'
    );
    const hasTask = directLis.some((li) => {
      const targetEl = li.querySelector(':scope > p') || li;
      return /^\s*\[([ xX])\]\s+/.test(targetEl.innerHTML);
    });
    if (!hasTask) continue;

    ul.setAttribute('data-type', 'taskList');
    for (const li of directLis) {
      const firstP = li.querySelector(':scope > p');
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
    const firstP = bq.querySelector(':scope > p');
    if (!firstP) continue;
    const rawHtml = firstP.innerHTML.trim();
    const match = /^\[!([A-Z]+)\](?:<br\s*\/?>|\n|\s|$)([\s\S]*)$/i.exec(rawHtml);
    if (!match) continue;
    const rawType = match[1].toLowerCase();
    const calloutType = rawType === 'note' ? 'info' : rawType;
    const rest = match[2].trim();
    if (rest) firstP.set_content(rest);
    else firstP.remove();
    const innerHtml = bq.innerHTML.trim() || '<p></p>';
    bq.replaceWith(
      `<div class="notion-callout ${escapeAttr(calloutType)}" data-type="${escapeAttr(calloutType)}">${innerHtml}</div>`
    );
  }

  for (const details of root.querySelectorAll('details')) {
    const summaryEl = details.querySelector(':scope > summary');
    const summaryTitle = summaryEl?.textContent.trim() || 'Toggle Section';
    summaryEl?.remove();
    const heading =
      summaryTitle && summaryTitle !== 'Toggle Section'
        ? `<p><strong>${escapeHtml(summaryTitle)}</strong></p>`
        : '';
    const innerHtml = details.innerHTML.trim() || '<p></p>';
    details.setAttribute('class', 'notion-toggle');
    details.setAttribute('open', 'true');
    details.set_content(`${heading}${innerHtml}`);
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

  for (const table of root.querySelectorAll('table')) {
    const headers = table.querySelectorAll('thead th').map((th) => th.textContent.trim());
    const rows = table.querySelectorAll('tbody tr');
    const paras = rows
      .map((tr) => {
        const line = tr
          .querySelectorAll('td')
          .map((td, idx) =>
            headers[idx] ? `<strong>${escapeHtml(headers[idx])}:</strong> ${td.innerHTML}` : td.innerHTML
          )
          .join(' · ');
        return line ? `<p>${line}</p>` : '';
      })
      .filter(Boolean)
      .join('');
    table.replaceWith(paras || '<p></p>');
  }

  transformInlineTokens(root, mentions, wikiLinks);
  return root.innerHTML.trim() || '<p></p>';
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
  const plain = (params.plain || '').replace(/\r\n?/g, '\n');
  const trimmed = plain.trim();
  if (!trimmed) return null;

  const html = (params.html || '').trim();
  const hasRealRichHtml =
    Boolean(html) &&
    /<(h[1-6]|strong|b|em|i|ul|ol|li|blockquote|a|table|details)\b/i.test(html) &&
    !params.vscodeEditorData;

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
        if (parsed.type === 'doc') {
          return { kind: 'json', json: parsed };
        }
        if (parsed.format === 'rn-lekha' && parsed.content) {
          if (parsed.content.tiptapJson?.type === 'doc') {
            return { kind: 'json', json: parsed.content.tiptapJson };
          }
          if (typeof parsed.content.html === 'string') {
            return { kind: 'html', html: parsed.content.html };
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
  const hasWikiLink = /\[\[[^\]]+\]\]/.test(trimmed);
  const hasMdTable = /\|.*\|\s*\n\s*\|[-:| ]+\|/.test(trimmed);
  const hasMdLink = /\[[^\]\n]+\]\((https?:\/\/|mailto:|\/)[^)\s]+\)/.test(trimmed);
  const hasBoldOrStrike = /\*\*[^*\n]+\*\*|~~[^~\n]+~~/.test(trimmed);
  const hasHeading = /^#{1,6}\s+\S/m.test(trimmed);
  const hasListLines = (trimmed.match(/^\s*(?:[-*+]|\d+\.)\s+\S/gm) || []).length;
  const hasBlockquote = /^>\s+\S/m.test(trimmed);
  const hasFrontmatter = /^---\n[\s\S]+?\n---/.test(trimmed);

  // Strong structural code signals (covers TypeScript, JS, Python, Rust, Go, C++, SQL, Bash, HTML, CSS)
  const codePatterns: Array<{ re: RegExp; lang?: string; weight: number }> = [
    { re: /^#!\/(?:usr\/bin\/env\s+|bin\/)(?:ba)?sh/m, lang: 'bash', weight: 5 },
    { re: /^#!\/usr\/bin\/env\s+python/m, lang: 'python', weight: 5 },
    { re: /^\s*(?:def\s+\w+\s*\([^)]*\)\s*(?:->\s*[\w\[\], ]+)?\s*:|async\s+def\s+\w+\s*\()/m, lang: 'python', weight: 4 },
    { re: /^\s*from\s+[\w.]+\s+import\s+[\w*, ]+/m, lang: 'python', weight: 4 },
    { re: /^\s*(?:import\s+(?:type\s+)?(?:\{[^}]+\}|[\w*]+)\s+from\s+['"][^'"]+['"]|export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|interface|type)\s+)/m, lang: 'typescript', weight: 4 },
    { re: /^\s*(?:interface|type)\s+[A-Z]\w*(?:<[^>]+>)?\s*(?:=|\{)/m, lang: 'typescript', weight: 4 },
    { re: /^\s*(?:const|let|var)\s+\w+(?:\s*:\s*[\w<>\[\]| &]+)?\s*=/m, lang: 'typescript', weight: 2 },
    { re: /=>\s*(?:\{|\()/m, lang: 'typescript', weight: 2 },
    { re: /\bconsole\.(?:log|warn|error)\(/m, lang: 'javascript', weight: 3 },
    { re: /^\s*(?:fn|pub\s+fn|impl|struct|enum)\s+\w+/m, lang: 'rust', weight: 4 },
    { re: /^\s*(?:package\s+\w+|func\s+(?:\([^)]+\)\s*)?\w+\s*\()/m, lang: 'go', weight: 4 },
    { re: /^\s*#include\s*<[^>]+>/m, lang: 'cpp', weight: 4 },
    { re: /^\s*(?:SELECT\s+[\s\S]+?\s+FROM\s+|CREATE\s+TABLE\s+|INSERT\s+INTO\s+|ALTER\s+TABLE\s+)/im, lang: 'sql', weight: 4 },
    { re: /^<!DOCTYPE\s+html>|^<(?:html|div|section|main|script|style)[\s>]/im, lang: 'html', weight: 3 },
    { re: /^[.#]?[a-zA-Z0-9_-]+\s*\{\s*\n?\s*[a-z-]+\s*:\s*[^;]+;/m, lang: 'css', weight: 3 },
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

  // If browser/Word already supplied semantic HTML AND clipboard isn't raw markdown text, preserve native rich HTML paste
  if (hasRealRichHtml && mdScore < 3) {
    return null;
  }

  // Prefer Markdown when document-level Markdown syntax clearly wins
  if (mdScore >= 3 && (hasFencedCode || hasTaskList || hasCallout || hasHeading || mdScore >= codeScore)) {
    return {
      kind: 'html',
      html: pasteMarkdownToHtml(plain, params.mentions, params.wikiLinks),
    };
  }

  // Otherwise run lowlight auto-detection for unfenced Source Code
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
  const isCode =
    codeScore >= 3 ||
    (codeScore >= 2 && relevance >= 3) ||
    (relevance >= 6 && hasCodePunctuation && lineCount >= 2);

  if (isCode) {
    const chosenLang = normalizeCodeLanguage(patternLangHint || detectedLang || 'typescript');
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
