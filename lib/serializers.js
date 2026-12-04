"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPORT_FORMAT_META = void 0;
exports.sanitizeFilenameBase = sanitizeFilenameBase;
exports.getExportFilename = getExportFilename;
exports.detectDocxBinary = detectDocxBinary;
exports.htmlToMarkdown = htmlToMarkdown;
exports.htmlToPlainText = htmlToPlainText;
exports.plainTextToHtml = plainTextToHtml;
exports.markdownToHtml = markdownToHtml;
exports.docxToHtml = docxToHtml;
exports.htmlToPdfBytes = htmlToPdfBytes;
exports.wrapHtmlDocument = wrapHtmlDocument;
exports.extractHtmlBody = extractHtmlBody;
exports.suggestExportFormat = suggestExportFormat;
exports.createExportPackage = createExportPackage;
exports.buildExportPayload = buildExportPayload;
exports.buildExportPayloadAsync = buildExportPayloadAsync;
exports.detectDocumentFormat = detectDocumentFormat;
exports.parseImportedDocument = parseImportedDocument;
exports.parseImportedDocumentAsync = parseImportedDocumentAsync;
const markdown_it_1 = __importDefault(require("markdown-it"));
const turndown_1 = __importDefault(require("turndown"));
const turndown_plugin_gfm_1 = require("turndown-plugin-gfm");
const node_html_parser_1 = require("node-html-parser");
const html_to_text_1 = require("html-to-text");
const front_matter_1 = __importDefault(require("front-matter"));
const mammoth_1 = __importDefault(require("mammoth"));
// Load CommonJS build directly to avoid tslib@1.14 ESM interop crash in Expo/Metro Web
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib/cjs/index.js');
exports.EXPORT_FORMAT_META = {
    pdf: {
        label: 'PDF Document (.pdf)',
        shortLabel: 'PDF',
        extension: 'pdf',
        mimeType: 'application/pdf',
    },
    markdown: {
        label: 'Markdown (.md)',
        shortLabel: 'Markdown',
        extension: 'md',
        mimeType: 'text/markdown;charset=utf-8',
    },
    html: {
        label: 'HTML (.html)',
        shortLabel: 'HTML',
        extension: 'html',
        mimeType: 'text/html;charset=utf-8',
    },
    json: {
        label: 'TipTap JSON / Package (.json)',
        shortLabel: 'TipTap JSON',
        extension: 'json',
        mimeType: 'application/json;charset=utf-8',
    },
    text: {
        label: 'Plain Text (.txt)',
        shortLabel: 'Text',
        extension: 'txt',
        mimeType: 'text/plain;charset=utf-8',
    },
};
function sanitizeFilenameBase(title) {
    const cleaned = (title || 'lekha-document')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return cleaned || 'lekha-document';
}
function getExportFilename(format, title) {
    return `${sanitizeFilenameBase(title)}.${exports.EXPORT_FORMAT_META[format].extension}`;
}
function escapeHtml(input) {
    return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function escapeAttr(input) {
    return escapeHtml(input);
}
function hasClass(el, cls) {
    if (!el)
        return false;
    if (el.classList && typeof el.classList.contains === 'function') {
        return el.classList.contains(cls);
    }
    const attr = typeof el.getAttribute === 'function' ? el.getAttribute('class') || '' : el.className || '';
    return String(attr).split(/\s+/).includes(cls);
}
function uint8ToBase64(bytes) {
    if (typeof Buffer !== 'undefined') {
        return Buffer.from(bytes).toString('base64');
    }
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return typeof btoa === 'function' ? btoa(binary) : '';
}
function base64ToUint8(rawBase64) {
    const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') {
        return new Uint8Array(Buffer.from(cleaned, 'base64'));
    }
    if (typeof atob === 'function') {
        const bin = atob(cleaned);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            out[i] = bin.charCodeAt(i);
        }
        return out;
    }
    throw new Error('Base64 decoder unavailable in this runtime.');
}
function uint8ToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(bytes);
    }
    if (typeof Buffer !== 'undefined') {
        return Buffer.from(bytes).toString('utf8');
    }
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}
function toExactArrayBuffer(input) {
    if (input instanceof ArrayBuffer)
        return input;
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    return copy.buffer;
}
function detectDocxBinary(input) {
    const view = input instanceof Uint8Array ? input : new Uint8Array(input);
    return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}
function extractYoutubeVideoId(url) {
    if (!url)
        return '';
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
function renderYoutubeCardHtml(url, rawTitle) {
    const videoId = extractYoutubeVideoId(url);
    const title = (rawTitle || (videoId ? `YouTube Video • ${videoId}` : 'YouTube Video')).trim();
    const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
    return (`<div class="youtube-preview-card" data-src="${escapeAttr(url)}" data-video-id="${escapeAttr(videoId)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
        `<div class="youtube-card-header"><span class="youtube-logo-badge">▶ YouTube Video</span></div>` +
        `<div class="youtube-thumb-wrapper"><img class="youtube-thumb-img" src="${escapeAttr(thumbUrl)}" alt="${escapeAttr(title)}" loading="lazy" /></div>` +
        `<div class="youtube-card-info"><div class="youtube-card-title">${escapeHtml(title)}</div><div class="youtube-card-url">${escapeHtml(url)}</div></div>` +
        `</div>`);
}
function renderBookmarkCardHtml(url, rawTitle) {
    const title = (rawTitle || url || 'Web Bookmark').trim();
    return (`<div class="notion-bookmark-container" data-url="${escapeAttr(url)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
        `<div class="notion-bookmark"><div class="notion-bookmark-content">` +
        `<div class="notion-bookmark-title">${escapeHtml(title)}</div>` +
        `<div class="notion-bookmark-url">🔗 ${escapeHtml(url)}</div>` +
        `</div><div class="notion-bookmark-thumb">WEB</div></div></div>`);
}
function renderMentionHtml(id, label) {
    return `<span data-type="mention" class="mention-chip" data-id="${escapeAttr(id)}" data-label="${escapeAttr(label)}">@${escapeHtml(label)}</span>`;
}
function renderWikiLinkHtml(title, pageId) {
    return `<span class="wikilink-chip" data-wikilink="${escapeAttr(title)}" data-page-id="${escapeAttr(pageId)}" contenteditable="false"><span class="wikilink-icon">#</span>${escapeHtml(title)}</span>`;
}
// ---------------------------------------------------------------------------
// HTML -> Markdown (Powered by turndown + turndown-plugin-gfm)
// ---------------------------------------------------------------------------
function formatYoutubeCardMd(node) {
    const src = (node.getAttribute('data-src') || '').trim();
    const videoId = (node.getAttribute('data-video-id') || '').trim();
    const resolved = src || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');
    const title = (node.getAttribute('data-title') || 'YouTube Video').trim();
    return resolved ? `\n\n[▶ ${title}](${resolved})\n\n` : '';
}
function formatBookmarkCardMd(node) {
    const url = (node.getAttribute('data-url') || '').trim();
    const title = (node.getAttribute('data-title') || url || 'Web Bookmark').trim();
    return url ? `\n\n[🔖 ${title}](${url})\n\n` : '';
}
function createTurndownService() {
    const service = new turndown_1.default({
        headingStyle: 'atx',
        hr: '---',
        bulletListMarker: '-',
        codeBlockStyle: 'fenced',
        fence: '```',
        emDelimiter: '*',
        strongDelimiter: '**',
        linkStyle: 'inlined',
        blankReplacement: (_content, node) => {
            if (node.nodeName === 'DIV' && hasClass(node, 'youtube-preview-card')) {
                return formatYoutubeCardMd(node);
            }
            if (node.nodeName === 'DIV' && hasClass(node, 'notion-bookmark-container')) {
                return formatBookmarkCardMd(node);
            }
            return node.isBlock ? '\n\n' : '';
        },
    });
    service.use(turndown_plugin_gfm_1.gfm);
    service.addRule('lekhaStrikethrough', {
        filter: (node) => node.nodeName === 'DEL' || node.nodeName === 'S' || node.nodeName === 'STRIKE',
        replacement: (content) => {
            const trimmed = content.trim();
            return trimmed ? `~~${trimmed}~~` : '';
        },
    });
    service.addRule('lekhaUnderline', {
        filter: ['u'],
        replacement: (content) => {
            const trimmed = content.trim();
            return trimmed ? `<u>${trimmed}</u>` : '';
        },
    });
    service.addRule('lekhaSkipChrome', {
        filter: (node) => hasClass(node, 'block-close-btn') ||
            hasClass(node, 'code-block-header') ||
            hasClass(node, 'notion-callout-badge'),
        replacement: () => '',
    });
    service.addRule('lekhaCodeWrapper', {
        filter: (node) => node.nodeName === 'DIV' && hasClass(node, 'code-block-wrapper'),
        replacement: (content) => `\n\n${content.trim()}\n\n`,
    });
    service.addRule('lekhaMention', {
        filter: (node) => node.nodeName === 'SPAN' &&
            (node.getAttribute('data-type') === 'mention' || hasClass(node, 'mention-chip')),
        replacement: (content, node) => {
            const raw = (node.getAttribute('data-label') ||
                node.getAttribute('data-id') ||
                content)
                .trim()
                .replace(/^@+/, '');
            return raw ? `@${raw}` : '';
        },
    });
    service.addRule('lekhaWikiLink', {
        filter: (node) => node.nodeName === 'SPAN' &&
            (node.hasAttribute('data-wikilink') || hasClass(node, 'wikilink-chip')),
        replacement: (content, node) => {
            const rawTitle = node.getAttribute('data-wikilink') || content.trim().replace(/^#/, '');
            const title = rawTitle.trim();
            return title ? `[[${title}]]` : '';
        },
    });
    service.addRule('lekhaYoutube', {
        filter: (node) => node.nodeName === 'DIV' && hasClass(node, 'youtube-preview-card'),
        replacement: (_content, node) => formatYoutubeCardMd(node),
    });
    service.addRule('lekhaBookmark', {
        filter: (node) => node.nodeName === 'DIV' && hasClass(node, 'notion-bookmark-container'),
        replacement: (_content, node) => formatBookmarkCardMd(node),
    });
    service.addRule('lekhaCallout', {
        filter: (node) => node.nodeName === 'DIV' && hasClass(node, 'notion-callout'),
        replacement: (content, node) => {
            const calloutType = (node.getAttribute('data-type') || 'info').toUpperCase();
            const body = content.trim();
            const quoted = body
                ? body
                    .split('\n')
                    .map((line) => (line ? `> ${line}` : '>'))
                    .join('\n')
                : '>';
            return `\n\n> [!${calloutType}]\n${quoted}\n\n`;
        },
    });
    service.addRule('lekhaToggle', {
        filter: (node) => node.nodeName === 'DETAILS',
        replacement: (content, node) => {
            const titleEl = node.querySelector('.notion-toggle-title');
            const summaryEl = node.querySelector('summary');
            const title = (titleEl?.textContent || summaryEl?.textContent || 'Toggle Section')
                .replace(/^[▶▸▾▼\s]+|[✕\s]+$/g, '')
                .trim() || 'Toggle Section';
            const bodyEl = node.querySelector('.notion-toggle-content');
            let bodyMd = bodyEl ? service.turndown(bodyEl).trim() : content.trim();
            if (!bodyEl && summaryEl?.textContent) {
                const cleanSummary = summaryEl.textContent.trim();
                if (cleanSummary && bodyMd.startsWith(cleanSummary)) {
                    bodyMd = bodyMd.slice(cleanSummary.length).trim();
                }
            }
            return bodyMd
                ? `\n\n<details>\n<summary>${title}</summary>\n\n${bodyMd}\n\n</details>\n\n`
                : `\n\n<details>\n<summary>${title}</summary>\n</details>\n\n`;
        },
    });
    service.addRule('lekhaTaskListItem', {
        filter: (node) => node.nodeName === 'LI' &&
            (node.getAttribute('data-type') === 'taskItem' ||
                Boolean(node.querySelector(':scope > label > input[type="checkbox"], :scope > input[type="checkbox"]'))),
        replacement: (content, node) => {
            const checkbox = node.querySelector('input[type="checkbox"]');
            const checked = node.getAttribute('data-checked') === 'true' ||
                checkbox?.hasAttribute('checked') ||
                checkbox?.checked === true;
            const cleaned = content
                .replace(/^\n+/, '')
                .replace(/\n+$/, '')
                .replace(/\n/gm, '\n  ');
            const next = node.nextSibling ? '\n' : '';
            return `${checked ? '- [x] ' : '- [ ] '}${cleaned}${next}`;
        },
    });
    service.addRule('lekhaListItem', {
        filter: (node) => node.nodeName === 'LI' && node.getAttribute('data-type') !== 'taskItem',
        replacement: (content, node) => {
            const cleaned = content
                .replace(/^\n+/, '')
                .replace(/\n+$/, '')
                .replace(/\n/gm, '\n  ');
            const parent = node.parentNode;
            let prefix = '- ';
            if (parent && parent.nodeName === 'OL') {
                const start = parent.getAttribute('start');
                const items = Array.from(parent.children || []).filter((c) => c.nodeName === 'LI');
                const index = items.indexOf(node);
                const num = (start ? Number.parseInt(start, 10) : 1) + Math.max(0, index);
                prefix = `${num}. `;
            }
            const next = node.nextSibling ? '\n' : '';
            return `${prefix}${cleaned}${next}`;
        },
    });
    return service;
}
const sharedTurndown = createTurndownService();
function htmlToMarkdown(html) {
    if (!html || !html.trim())
        return '';
    return sharedTurndown.turndown(html).trim();
}
// ---------------------------------------------------------------------------
// HTML -> Plain Text (Powered by html-to-text)
// ---------------------------------------------------------------------------
function htmlToPlainText(html) {
    if (!html || !html.trim())
        return '';
    const root = (0, node_html_parser_1.parse)(html);
    for (const btn of root.querySelectorAll('.block-close-btn, .code-block-header, .notion-callout-badge')) {
        btn.remove();
    }
    for (const mention of root.querySelectorAll('span[data-type="mention"], span.mention-chip')) {
        const label = (mention.getAttribute('data-label') ||
            mention.getAttribute('data-id') ||
            mention.textContent ||
            '')
            .trim()
            .replace(/^@+/, '');
        mention.replaceWith(label ? `@${label}` : '');
    }
    for (const wl of root.querySelectorAll('span[data-wikilink], span.wikilink-chip')) {
        const title = (wl.getAttribute('data-wikilink') ||
            wl.textContent.replace(/^#/, '')).trim();
        wl.replaceWith(title ? `#${title}` : '');
    }
    for (const li of root.querySelectorAll('li[data-type="taskItem"]')) {
        const checked = li.getAttribute('data-checked') === 'true';
        const textBody = li.textContent.trim();
        li.replaceWith(`<p>${checked ? '[x]' : '[ ]'} ${escapeHtml(textBody)}</p>`);
    }
    for (const yt of root.querySelectorAll('div.youtube-preview-card')) {
        const title = (yt.getAttribute('data-title') || 'YouTube Video').trim();
        const src = (yt.getAttribute('data-src') || '').trim();
        yt.replaceWith(`<p>${escapeHtml(src ? `${title} (${src})` : title)}</p>`);
    }
    for (const bm of root.querySelectorAll('div.notion-bookmark-container')) {
        const url = (bm.getAttribute('data-url') || '').trim();
        const title = (bm.getAttribute('data-title') || url).trim();
        bm.replaceWith(`<p>${escapeHtml(url && title !== url ? `${title} (${url})` : url || title)}</p>`);
    }
    return (0, html_to_text_1.convert)(root.toString(), {
        wordwrap: false,
        selectors: [
            { selector: 'h1', options: { uppercase: false } },
            { selector: 'h2', options: { uppercase: false } },
            { selector: 'h3', options: { uppercase: false } },
            { selector: 'a', options: { hideLinkHrefIfSameAsText: true } },
            { selector: 'img', format: 'skip' },
            { selector: 'summary', format: 'skip' },
        ],
    }).trim();
}
function plainTextToHtml(text) {
    const normalized = (text || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized)
        return '<p></p>';
    return normalized
        .split(/\n{2,}/)
        .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
        .join('');
}
// ---------------------------------------------------------------------------
// Markdown -> HTML (Powered by markdown-it + front-matter + node-html-parser)
// ---------------------------------------------------------------------------
const mdEngine = new markdown_it_1.default({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
});
function parseFrontmatterMetadata(raw) {
    try {
        if (front_matter_1.default.test(raw)) {
            const parsed = (0, front_matter_1.default)(raw);
            const rawTitle = parsed.attributes?.title;
            return {
                body: parsed.body,
                title: typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : undefined,
            };
        }
    }
    catch (_) { }
    return { body: raw };
}
function replaceInlineTokensInTextNodes(root, options) {
    const knownWikiLinks = options?.wikiLinks || [];
    const knownMentions = [...(options?.mentions || [])].sort((a, b) => b.name.length - a.name.length);
    const SKIP_TAGS = new Set(['CODE', 'PRE', 'A', 'SCRIPT', 'STYLE']);
    const transformTextSegment = (text) => {
        let changed = false;
        let working = text;
        const stashed = [];
        const stashSpan = (html) => {
            const idx = stashed.length;
            stashed.push(html);
            return `\u0000LKS${idx}\u0000`;
        };
        working = working.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, rawTitle) => {
            changed = true;
            const title = String(rawTitle).trim();
            const matched = knownWikiLinks.find((w) => w.title.toLowerCase() === title.toLowerCase() ||
                w.pageId.toLowerCase() === title.toLowerCase());
            return stashSpan(renderWikiLinkHtml(matched ? matched.title : title, matched ? matched.pageId : ''));
        });
        for (const m of knownMentions) {
            const escapedName = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`(^|[\\s(])@${escapedName}(?=$|[\\s.,!?;:)\\u0000])`, 'g');
            working = working.replace(re, (_match, prefix) => {
                changed = true;
                return `${prefix}${stashSpan(renderMentionHtml(m.id, m.name))}`;
            });
        }
        working = working.replace(/(^|[\s(])@([A-Za-z][A-Za-z0-9_.-]*)(?=$|[\s.,!?;:)\u0000])/g, (_m, prefix, handle) => {
            changed = true;
            const matched = knownMentions.find((m) => m.id.toLowerCase() === handle.toLowerCase() ||
                m.name.toLowerCase() === handle.toLowerCase());
            return `${prefix}${stashSpan(renderMentionHtml(matched ? matched.id : handle, matched ? matched.name : handle))}`;
        });
        if (!changed)
            return null;
        return escapeHtml(working).replace(/\u0000LKS(\d+)\u0000/g, (_m, i) => stashed[Number(i)] || '');
    };
    const walk = (node) => {
        if (node.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE) {
            const el = node;
            const tag = (el.tagName || '').toUpperCase();
            if (SKIP_TAGS.has(tag) || hasClass(el, 'mention-chip') || hasClass(el, 'wikilink-chip')) {
                return;
            }
            const children = [...el.childNodes];
            for (const child of children) {
                if (child.nodeType === node_html_parser_1.NodeType.TEXT_NODE) {
                    const replacement = transformTextSegment(child.text);
                    if (replacement !== null) {
                        const frag = (0, node_html_parser_1.parse)(replacement);
                        for (const inserted of frag.childNodes) {
                            inserted.parentNode = el;
                        }
                        const idx = el.childNodes.indexOf(child);
                        if (idx !== -1) {
                            el.childNodes.splice(idx, 1, ...frag.childNodes);
                        }
                    }
                }
                else {
                    walk(child);
                }
            }
        }
    };
    walk(root);
}
function markdownToHtml(markdown, options) {
    const normalized = (markdown || '').replace(/\r\n?/g, '\n');
    const { body } = parseFrontmatterMetadata(normalized);
    if (!body.trim())
        return '<p></p>';
    const rendered = mdEngine.render(body);
    const root = (0, node_html_parser_1.parse)(rendered);
    // 1. Convert GFM task list items (- [ ] / - [x]) into TipTap taskList/taskItem markup
    for (const ul of root.querySelectorAll('ul')) {
        const directLis = ul.childNodes.filter((n) => n.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE &&
            (n.tagName || '').toUpperCase() === 'LI');
        const hasTask = directLis.some((li) => {
            const targetEl = li.querySelector(':scope > p') || li;
            return /^\s*\[([ xX])\]\s+/.test(targetEl.innerHTML);
        });
        if (!hasTask)
            continue;
        ul.setAttribute('data-type', 'taskList');
        for (const li of directLis) {
            const firstP = li.querySelector(':scope > p');
            const targetEl = firstP || li;
            const match = /^\s*\[([ xX])\]\s+([\s\S]*)$/.exec(targetEl.innerHTML);
            if (!match)
                continue;
            const checked = match[1].toLowerCase() === 'x';
            targetEl.set_content(match[2]);
            li.setAttribute('data-type', 'taskItem');
            li.setAttribute('data-checked', checked ? 'true' : 'false');
            const innerContent = firstP ? li.innerHTML : `<p>${li.innerHTML}</p>`;
            li.set_content(`<label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div>${innerContent}</div>`);
        }
    }
    // 2. Convert > [!INFO] / [!NOTE] / [!WARNING] blockquotes into TipTap Callout nodes
    for (const bq of root.querySelectorAll('blockquote')) {
        const firstP = bq.querySelector(':scope > p');
        if (!firstP)
            continue;
        const rawHtml = firstP.innerHTML.trim();
        const match = /^\[!([A-Z]+)\](?:<br\s*\/?>|\n|\s|$)([\s\S]*)$/i.exec(rawHtml);
        if (!match)
            continue;
        const rawType = match[1].toLowerCase();
        const calloutType = rawType === 'note' ? 'info' : rawType;
        const restOfFirstP = match[2].trim();
        if (restOfFirstP) {
            firstP.set_content(restOfFirstP);
        }
        else {
            firstP.remove();
        }
        const innerHtml = bq.innerHTML.trim() || '<p></p>';
        bq.replaceWith(`<div class="notion-callout ${escapeAttr(calloutType)}" data-type="${escapeAttr(calloutType)}">${innerHtml}</div>`);
    }
    // 3. Convert <details> toggle blocks into TipTap Toggle markup
    for (const details of root.querySelectorAll('details')) {
        const summaryEl = details.querySelector(':scope > summary');
        const summaryTitle = summaryEl?.textContent.trim() || 'Toggle Section';
        summaryEl?.remove();
        const customHeading = summaryTitle && summaryTitle !== 'Toggle Section'
            ? `<p><strong>${escapeHtml(summaryTitle)}</strong></p>`
            : '';
        const innerHtml = details.innerHTML.trim() || '<p></p>';
        details.setAttribute('class', 'notion-toggle');
        details.setAttribute('open', 'true');
        details.set_content(`${customHeading}${innerHtml}`);
    }
    // 4. Convert standalone YouTube [▶ Title](url) & Bookmark [🔖 Title](url) paragraphs
    for (const p of root.querySelectorAll('p')) {
        const nonWhitespace = p.childNodes.filter((n) => !(n.nodeType === node_html_parser_1.NodeType.TEXT_NODE && !n.rawText.trim()));
        if (nonWhitespace.length !== 1 || nonWhitespace[0].nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE) {
            continue;
        }
        const linkEl = nonWhitespace[0];
        if ((linkEl.tagName || '').toUpperCase() !== 'A')
            continue;
        const href = (linkEl.getAttribute('href') || '').trim();
        const text = linkEl.textContent.trim();
        if (!href)
            continue;
        if (text.startsWith('▶')) {
            p.replaceWith(renderYoutubeCardHtml(href, text.replace(/^▶\s*/, '')));
        }
        else if (text.startsWith('🔖')) {
            p.replaceWith(renderBookmarkCardHtml(href, text.replace(/^🔖\s*/, '')));
        }
    }
    // 5. Convert GFM tables into readable structured paragraphs
    for (const table of root.querySelectorAll('table')) {
        const headers = table.querySelectorAll('thead th').map((th) => th.textContent.trim());
        const rows = table.querySelectorAll('tbody tr');
        const paras = rows
            .map((tr) => {
            const cells = tr.querySelectorAll('td');
            const line = cells
                .map((td, idx) => {
                const h = headers[idx];
                return h ? `<strong>${escapeHtml(h)}:</strong> ${td.innerHTML}` : td.innerHTML;
            })
                .join(' · ');
            return line ? `<p>${line}</p>` : '';
        })
            .filter(Boolean)
            .join('');
        table.replaceWith(paras || '<p></p>');
    }
    // 6. Convert @mentions & [[WikiLinks]] safely inside non-code, non-link text nodes
    replaceInlineTokensInTextNodes(root, options);
    const finalHtml = root.innerHTML.trim();
    return finalHtml || '<p></p>';
}
// ---------------------------------------------------------------------------
// DOCX -> HTML (Powered by mammoth)
// ---------------------------------------------------------------------------
async function docxToHtml(input, options) {
    let arrayBuffer;
    if (typeof input === 'string') {
        const bytes = base64ToUint8(input);
        arrayBuffer = toExactArrayBuffer(bytes);
    }
    else {
        arrayBuffer = toExactArrayBuffer(input);
    }
    const mammothOptions = { arrayBuffer };
    if (typeof Buffer !== 'undefined') {
        mammothOptions.buffer = Buffer.from(arrayBuffer);
    }
    const result = await mammoth_1.default.convertToHtml(mammothOptions);
    const rawHtml = (result.value || '').trim() || '<p></p>';
    const root = (0, node_html_parser_1.parse)(rawHtml);
    // Convert Word tables cleanly to structured paragraphs compatible with TenTapStartKit
    for (const table of root.querySelectorAll('table')) {
        const rows = table.querySelectorAll('tr');
        const headerRow = rows[0];
        const headerCells = headerRow
            ? headerRow.querySelectorAll('th, td').map((c) => c.textContent.trim())
            : [];
        const hasHeader = Boolean(headerRow && headerRow.querySelectorAll('th').length > 0);
        const bodyRows = hasHeader ? rows.slice(1) : rows;
        const paras = bodyRows
            .map((tr) => {
            const cells = tr.querySelectorAll('th, td');
            const line = cells
                .map((cell, idx) => {
                const h = hasHeader ? headerCells[idx] : '';
                return h ? `<strong>${escapeHtml(h)}:</strong> ${cell.innerHTML}` : cell.innerHTML;
            })
                .filter(Boolean)
                .join(' · ');
            return line ? `<p>${line}</p>` : '';
        })
            .filter(Boolean)
            .join('');
        table.replaceWith(paras || '<p></p>');
    }
    replaceInlineTokensInTextNodes(root, options);
    return {
        html: root.innerHTML.trim() || '<p></p>',
        messages: (result.messages || []).map((m) => m.message),
    };
}
// ---------------------------------------------------------------------------
// PDF Generator (Powered by pdf-lib + node-html-parser)
// ---------------------------------------------------------------------------
function toPdfSafeText(input) {
    return (input || '')
        .replace(/\r\n?/g, '\n')
        .replace(/\t/g, '  ')
        .replace(/[•●◦▪▫]/g, '*')
        .replace(/[▶▸►]/g, '>')
        .replace(/[✓✔☑]/g, '[x]')
        .replace(/[☐]/g, '[ ]')
        .replace(/[🔖🔗]/g, '[Link]')
        .replace(/[ℹ]/g, '(i)')
        .replace(/[✕×]/g, 'x')
        .replace(/[—–]/g, '-')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/…/g, '...')
        // Replace any remaining non-WinAnsi chars cleanly so pdf-lib never throws
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
}
function wrapTextToWidth(text, font, fontSize, maxWidth) {
    const safe = toPdfSafeText(text);
    const paragraphs = safe.split('\n');
    const lines = [];
    for (const para of paragraphs) {
        if (!para.trim()) {
            lines.push('');
            continue;
        }
        const words = para.split(/(\s+)/);
        let current = '';
        for (const token of words) {
            if (!token)
                continue;
            const candidate = current + token;
            if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
                current = candidate;
                continue;
            }
            if (current.trimEnd()) {
                lines.push(current.trimEnd());
                current = token.trimStart();
            }
            else {
                // Hard-break long unbroken token (e.g. URL or identifier)
                let slice = '';
                for (const ch of token) {
                    if (font.widthOfTextAtSize(slice + ch, fontSize) <= maxWidth) {
                        slice += ch;
                    }
                    else {
                        if (slice)
                            lines.push(slice);
                        slice = ch;
                    }
                }
                current = slice;
            }
        }
        if (current.trimEnd()) {
            lines.push(current.trimEnd());
        }
    }
    return lines.length > 0 ? lines : [''];
}
function extractPdfBlocks(html) {
    const root = (0, node_html_parser_1.parse)(html || '<p></p>');
    for (const btn of root.querySelectorAll('.block-close-btn, .notion-callout-badge, summary')) {
        btn.remove();
    }
    for (const mention of root.querySelectorAll('span[data-type="mention"], span.mention-chip')) {
        const label = (mention.getAttribute('data-label') ||
            mention.getAttribute('data-id') ||
            mention.textContent ||
            '')
            .trim()
            .replace(/^@+/, '');
        mention.replaceWith(label ? `@${label}` : '');
    }
    for (const wl of root.querySelectorAll('span[data-wikilink], span.wikilink-chip')) {
        const title = (wl.getAttribute('data-wikilink') ||
            wl.textContent.replace(/^#/, '')).trim();
        wl.replaceWith(title ? `#${title}` : '');
    }
    const blocks = [];
    const collect = (node, listDepth = 0) => {
        if (node.nodeType === node_html_parser_1.NodeType.TEXT_NODE) {
            const txt = node.rawText.trim();
            if (txt)
                blocks.push({ kind: 'paragraph', text: txt });
            return;
        }
        if (node.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            return;
        const el = node;
        const tag = (el.tagName || '').toUpperCase();
        if (tag === 'DIV' && hasClass(el, 'code-block-wrapper')) {
            const header = el.querySelector('.code-block-header');
            header?.remove();
            const pre = el.querySelector('pre') || el;
            const code = el.querySelector('code');
            const cls = code?.getAttribute('class') || '';
            const langMatch = /language-([a-z0-9_-]+)/i.exec(cls);
            blocks.push({
                kind: 'code',
                language: (langMatch?.[1] || 'code').toUpperCase(),
                text: pre.textContent.replace(/^\n+|\n+$/g, ''),
            });
            return;
        }
        if (tag === 'PRE') {
            const code = el.querySelector('code');
            const cls = code?.getAttribute('class') || '';
            const langMatch = /language-([a-z0-9_-]+)/i.exec(cls);
            blocks.push({
                kind: 'code',
                language: (langMatch?.[1] || 'code').toUpperCase(),
                text: el.textContent.replace(/^\n+|\n+$/g, ''),
            });
            return;
        }
        if (tag === 'DIV' && hasClass(el, 'notion-callout')) {
            const cType = (el.getAttribute('data-type') || 'info').toUpperCase();
            const body = el.textContent.trim();
            if (body) {
                blocks.push({ kind: 'callout', calloutType: cType, text: body });
            }
            return;
        }
        if (tag === 'DIV' && hasClass(el, 'youtube-preview-card')) {
            const title = (el.getAttribute('data-title') || 'YouTube Video').trim();
            const src = (el.getAttribute('data-src') || '').trim();
            blocks.push({ kind: 'callout', calloutType: 'YOUTUBE', text: src ? `${title}\n${src}` : title });
            return;
        }
        if (tag === 'DIV' && hasClass(el, 'notion-bookmark-container')) {
            const title = (el.getAttribute('data-title') || 'Bookmark').trim();
            const url = (el.getAttribute('data-url') || '').trim();
            blocks.push({ kind: 'callout', calloutType: 'BOOKMARK', text: url ? `${title}\n${url}` : title });
            return;
        }
        if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
            const t = el.textContent.trim();
            if (t)
                blocks.push({ kind: tag.toLowerCase(), text: t });
            return;
        }
        if (tag === 'BLOCKQUOTE') {
            const t = el.textContent.trim();
            if (t)
                blocks.push({ kind: 'quote', text: t });
            return;
        }
        if (tag === 'UL' || tag === 'OL') {
            let idx = 1;
            for (const child of el.childNodes) {
                if (child.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
                    continue;
                const li = child;
                if ((li.tagName || '').toUpperCase() !== 'LI')
                    continue;
                const nestedLists = li.querySelectorAll(':scope > ul, :scope > ol');
                const indent = '  '.repeat(listDepth);
                // Extract direct text excluding nested sublists
                const cloneTextParts = [];
                for (const c of li.childNodes) {
                    if (c.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE) {
                        const ct = (c.tagName || '').toUpperCase();
                        if (ct === 'UL' || ct === 'OL')
                            continue;
                    }
                    cloneTextParts.push(c.textContent);
                }
                const itemText = cloneTextParts.join(' ').replace(/\s+/g, ' ').trim();
                let bullet = tag === 'OL' ? `${idx}. ` : '* ';
                if (li.getAttribute('data-type') === 'taskItem') {
                    bullet = li.getAttribute('data-checked') === 'true' ? '[x] ' : '[ ] ';
                }
                if (itemText) {
                    blocks.push({ kind: 'listItem', text: `${indent}${bullet}${itemText}` });
                }
                for (const sub of nestedLists) {
                    collect(sub, listDepth + 1);
                }
                idx += 1;
            }
            return;
        }
        if (tag === 'P') {
            const t = el.textContent.trim();
            if (t)
                blocks.push({ kind: 'paragraph', text: t });
            return;
        }
        for (const child of el.childNodes) {
            collect(child, listDepth);
        }
    };
    for (const child of root.childNodes) {
        collect(child, 0);
    }
    return blocks;
}
async function htmlToPdfBytes(html, options) {
    const pdfDoc = await PDFDocument.create();
    const title = (options?.title || 'Lekha Document').trim();
    pdfDoc.setTitle(toPdfSafeText(title));
    pdfDoc.setCreator('rn-lekha (pdf-lib)');
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
    const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
    const PAGE_W = 595.28; // A4 width
    const PAGE_H = 841.89; // A4 height
    const MARGIN_X = 50;
    const MARGIN_TOP = 54;
    const MARGIN_BOTTOM = 52;
    const CONTENT_W = PAGE_W - MARGIN_X * 2;
    const palette = options?.isDark
        ? {
            bg: rgb(0.055, 0.055, 0.07),
            heading: rgb(0.96, 0.96, 0.97),
            text: rgb(0.86, 0.86, 0.9),
            muted: rgb(0.63, 0.63, 0.68),
            accent: rgb(0.51, 0.55, 0.97),
            cardBg: rgb(0.11, 0.11, 0.14),
            border: rgb(0.22, 0.22, 0.27),
        }
        : {
            bg: rgb(1, 1, 1),
            heading: rgb(0.05, 0.07, 0.13),
            text: rgb(0.12, 0.16, 0.23),
            muted: rgb(0.4, 0.45, 0.55),
            accent: rgb(0.39, 0.4, 0.95),
            cardBg: rgb(0.96, 0.97, 0.99),
            border: rgb(0.86, 0.89, 0.94),
        };
    const pages = [];
    let page;
    let y = 0;
    const newPage = () => {
        page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        pages.push(page);
        if (options?.isDark) {
            page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: palette.bg });
        }
        y = PAGE_H - MARGIN_TOP;
    };
    const ensureSpace = (needed) => {
        if (y - needed < MARGIN_BOTTOM) {
            newPage();
        }
    };
    newPage();
    // Document header banner
    const titleLines = wrapTextToWidth(title, fontBold, 20, CONTENT_W);
    for (const line of titleLines) {
        ensureSpace(26);
        page.drawText(line, { x: MARGIN_X, y: y - 18, size: 20, font: fontBold, color: palette.heading });
        y -= 26;
    }
    page.drawLine({
        start: { x: MARGIN_X, y: y - 4 },
        end: { x: PAGE_W - MARGIN_X, y: y - 4 },
        thickness: 1,
        color: palette.border,
    });
    y -= 18;
    const blocks = extractPdfBlocks(html);
    for (const blk of blocks) {
        if (blk.kind === 'h1' || blk.kind === 'h2' || blk.kind === 'h3') {
            const size = blk.kind === 'h1' ? 18 : blk.kind === 'h2' ? 14.5 : 12.5;
            const lineH = size + 6;
            y -= 6;
            const lines = wrapTextToWidth(blk.text, fontBold, size, CONTENT_W);
            for (const line of lines) {
                ensureSpace(lineH);
                page.drawText(line, {
                    x: MARGIN_X,
                    y: y - size,
                    size,
                    font: fontBold,
                    color: palette.heading,
                });
                y -= lineH;
            }
            y -= 4;
        }
        else if (blk.kind === 'code') {
            const fontSize = 9.5;
            const lineH = 13.5;
            const padX = 12;
            const padY = 10;
            const rawCodeLines = toPdfSafeText(blk.text || '').split('\n');
            const wrappedCode = [];
            for (const cl of rawCodeLines) {
                wrappedCode.push(...wrapTextToWidth(cl, fontMono, fontSize, CONTENT_W - padX * 2));
            }
            const headerLabel = toPdfSafeText(blk.language || 'CODE');
            // Paginate long code blocks safely line by line
            let cursorIdx = 0;
            let firstChunk = true;
            while (cursorIdx < wrappedCode.length || firstChunk) {
                const available = y - MARGIN_BOTTOM - padY * 2 - (firstChunk ? 16 : 0);
                const maxLinesHere = Math.max(1, Math.floor(available / lineH));
                if (y - (padY * 2 + lineH + (firstChunk ? 16 : 0)) < MARGIN_BOTTOM) {
                    newPage();
                    continue;
                }
                const chunk = wrappedCode.slice(cursorIdx, cursorIdx + maxLinesHere);
                const boxHeight = padY * 2 + (firstChunk ? 15 : 0) + Math.max(1, chunk.length) * lineH;
                page.drawRectangle({
                    x: MARGIN_X,
                    y: y - boxHeight,
                    width: CONTENT_W,
                    height: boxHeight,
                    color: palette.cardBg,
                    borderColor: palette.border,
                    borderWidth: 0.75,
                });
                let textY = y - padY;
                if (firstChunk) {
                    page.drawText(headerLabel, {
                        x: MARGIN_X + padX,
                        y: textY - 8.5,
                        size: 8,
                        font: fontBold,
                        color: palette.accent,
                    });
                    textY -= 15;
                }
                for (const cl of chunk) {
                    if (cl) {
                        page.drawText(cl, {
                            x: MARGIN_X + padX,
                            y: textY - fontSize,
                            size: fontSize,
                            font: fontMono,
                            color: palette.text,
                        });
                    }
                    textY -= lineH;
                }
                y -= boxHeight + 10;
                cursorIdx += chunk.length;
                firstChunk = false;
                if (cursorIdx >= wrappedCode.length)
                    break;
            }
        }
        else if (blk.kind === 'callout') {
            const fontSize = 10.5;
            const lineH = 15;
            const pad = 11;
            const lines = wrapTextToWidth(`${blk.calloutType || 'INFO'}: ${blk.text}`, fontRegular, fontSize, CONTENT_W - pad * 2 - 4);
            const boxHeight = pad * 2 + lines.length * lineH;
            ensureSpace(boxHeight + 8);
            page.drawRectangle({
                x: MARGIN_X,
                y: y - boxHeight,
                width: CONTENT_W,
                height: boxHeight,
                color: palette.cardBg,
                borderColor: palette.border,
                borderWidth: 0.75,
            });
            page.drawRectangle({
                x: MARGIN_X,
                y: y - boxHeight,
                width: 3.5,
                height: boxHeight,
                color: palette.accent,
            });
            let textY = y - pad;
            for (const line of lines) {
                if (line) {
                    page.drawText(line, {
                        x: MARGIN_X + pad + 4,
                        y: textY - fontSize,
                        size: fontSize,
                        font: fontRegular,
                        color: palette.text,
                    });
                }
                textY -= lineH;
            }
            y -= boxHeight + 10;
        }
        else if (blk.kind === 'quote') {
            const fontSize = 10.5;
            const lineH = 15;
            const lines = wrapTextToWidth(blk.text, fontItalic, fontSize, CONTENT_W - 18);
            const totalH = lines.length * lineH + 4;
            ensureSpace(totalH + 8);
            page.drawRectangle({
                x: MARGIN_X + 2,
                y: y - totalH,
                width: 2.5,
                height: totalH,
                color: palette.accent,
            });
            for (const line of lines) {
                if (line) {
                    page.drawText(line, {
                        x: MARGIN_X + 14,
                        y: y - fontSize,
                        size: fontSize,
                        font: fontItalic,
                        color: palette.muted,
                    });
                }
                y -= lineH;
            }
            y -= 8;
        }
        else if (blk.kind === 'listItem') {
            const fontSize = 10.5;
            const lineH = 15;
            const lines = wrapTextToWidth(blk.text, fontRegular, fontSize, CONTENT_W - 12);
            for (let i = 0; i < lines.length; i++) {
                ensureSpace(lineH);
                const line = lines[i];
                if (line) {
                    page.drawText(line, {
                        x: MARGIN_X + (i === 0 ? 6 : 16),
                        y: y - fontSize,
                        size: fontSize,
                        font: fontRegular,
                        color: palette.text,
                    });
                }
                y -= lineH;
            }
            y -= 3;
        }
        else {
            const fontSize = 11;
            const lineH = 16;
            const lines = wrapTextToWidth(blk.text, fontRegular, fontSize, CONTENT_W);
            for (const line of lines) {
                ensureSpace(lineH);
                if (line) {
                    page.drawText(line, {
                        x: MARGIN_X,
                        y: y - fontSize,
                        size: fontSize,
                        font: fontRegular,
                        color: palette.text,
                    });
                }
                y -= lineH;
            }
            y -= 6;
        }
    }
    // Page numbers footer
    const totalPages = pages.length;
    for (let i = 0; i < totalPages; i++) {
        const label = `Page ${i + 1} of ${totalPages}`;
        pages[i].drawText(label, {
            x: PAGE_W - MARGIN_X - fontRegular.widthOfTextAtSize(label, 8.5),
            y: 26,
            size: 8.5,
            font: fontRegular,
            color: palette.muted,
        });
    }
    return pdfDoc.save();
}
// ---------------------------------------------------------------------------
// Standalone HTML Document Wrapper & Extractor (Powered by node-html-parser)
// ---------------------------------------------------------------------------
function wrapHtmlDocument(bodyHtml, options) {
    const title = options?.title?.trim() || 'Lekha Document';
    const dark = Boolean(options?.isDark);
    const bg = dark ? '#09090b' : '#ffffff';
    const fg = dark ? '#f4f4f5' : '#0f172a';
    const muted = dark ? '#a1a1aa' : '#64748b';
    const cardBg = dark ? '#18181b' : '#f8fafc';
    const border = dark ? '#27272a' : '#e2e8f0';
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      margin: 0 auto;
      max-width: 780px;
      padding: 40px 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 16px;
      line-height: 1.65;
      background: ${bg};
      color: ${fg};
    }
    h1, h2, h3 { line-height: 1.25; margin: 1.2em 0 0.5em; }
    a { color: #6366f1; }
    blockquote {
      margin: 12px 0;
      padding: 6px 14px;
      border-left: 3px solid #6366f1;
      color: ${muted};
    }
    pre {
      background: #0f172a;
      color: #e2e8f0;
      padding: 14px 16px;
      border-radius: 10px;
      overflow-x: auto;
      font-size: 13.5px;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      background: ${cardBg};
      padding: 2px 5px;
      border-radius: 4px;
    }
    pre code { background: transparent; padding: 0; }
    .notion-callout {
      display: flex;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 10px;
      background: ${cardBg};
      border: 1px solid ${border};
      margin: 12px 0;
    }
    .notion-toggle, .notion-bookmark-container, .youtube-preview-card {
      border: 1px solid ${border};
      background: ${cardBg};
      border-radius: 10px;
      padding: 12px 14px;
      margin: 12px 0;
    }
    .mention-chip, .wikilink-chip {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 1px 7px;
      border-radius: 6px;
      font-size: 0.92em;
      font-weight: 600;
      background: rgba(99, 102, 241, 0.14);
      color: #6366f1;
    }
    ul[data-type="taskList"] { list-style: none; padding-left: 4px; }
    ul[data-type="taskList"] li { display: flex; gap: 8px; align-items: flex-start; }
    ul[data-type="taskList"] li > div { flex: 1; }
    ul[data-type="taskList"] li p { margin: 0; }
  </style>
</head>
<body>
${bodyHtml || '<p></p>'}
</body>
</html>`;
}
function extractHtmlBody(rawHtml) {
    const doc = (0, node_html_parser_1.parse)(rawHtml || '');
    const titleEl = doc.querySelector('title');
    const title = titleEl?.textContent.trim() || undefined;
    const container = doc.querySelector('body') || doc;
    for (const unwanted of container.querySelectorAll('script, style, meta, link, title, .notion-callout-badge, .notion-toggle-summary, .block-close-btn, .code-block-header')) {
        unwanted.remove();
    }
    const inner = container.innerHTML.trim();
    return {
        html: inner || '<p></p>',
        title,
    };
}
// ---------------------------------------------------------------------------
// Document Package Creation, Smart Format Recommendation & Importers
// ---------------------------------------------------------------------------
function suggestExportFormat(html, tiptapJson) {
    const raw = (html || '').trim();
    if (!raw || raw === '<p></p>')
        return 'markdown';
    if (/<(h[1-6]|pre|blockquote|details|ul|ol|strong|em|u|del|s|a)[\s>]/i.test(raw) ||
        raw.includes('notion-callout') ||
        raw.includes('youtube-preview-card') ||
        raw.includes('notion-bookmark-container') ||
        raw.includes('mention-chip') ||
        raw.includes('wikilink-chip')) {
        return 'markdown';
    }
    if (tiptapJson?.content && Array.isArray(tiptapJson.content) && tiptapJson.content.length > 3) {
        return 'markdown';
    }
    return 'text';
}
function createExportPackage(params) {
    const markdown = params.markdown ?? htmlToMarkdown(params.html);
    const text = params.text ?? htmlToPlainText(params.html);
    return {
        format: 'rn-lekha',
        version: 1,
        ...(params.title ? { title: params.title } : {}),
        exportedAt: new Date().toISOString(),
        ...(params.stats ? { stats: params.stats } : {}),
        content: {
            html: params.html || '<p></p>',
            markdown,
            text,
            ...(params.tiptapJson ? { tiptapJson: params.tiptapJson } : {}),
        },
    };
}
function buildExportPayload(params) {
    if (params.format === 'pdf') {
        throw new Error('Use buildExportPayloadAsync for PDF export.');
    }
    const html = params.html || '<p></p>';
    const markdown = htmlToMarkdown(html);
    const text = params.text !== undefined ? params.text : htmlToPlainText(html);
    const title = params.title?.trim() || undefined;
    const meta = exports.EXPORT_FORMAT_META[params.format];
    let content = '';
    switch (params.format) {
        case 'markdown':
            content = markdown;
            break;
        case 'html':
            content =
                params.standaloneHtml === false
                    ? html
                    : wrapHtmlDocument(html, { title, isDark: params.isDark });
            break;
        case 'json':
            content = JSON.stringify(createExportPackage({
                html,
                markdown,
                text,
                tiptapJson: params.tiptapJson,
                stats: params.stats,
                title,
            }), null, 2);
            break;
        case 'text':
            content = text;
            break;
    }
    return {
        format: params.format,
        filename: getExportFilename(params.format, title),
        mimeType: meta.mimeType,
        content,
        html,
        markdown,
        text,
        tiptapJson: params.tiptapJson,
        stats: params.stats,
        title,
    };
}
async function buildExportPayloadAsync(params) {
    if (params.format !== 'pdf') {
        return buildExportPayload(params);
    }
    const html = params.html || '<p></p>';
    const markdown = htmlToMarkdown(html);
    const text = params.text !== undefined ? params.text : htmlToPlainText(html);
    const title = params.title?.trim() || undefined;
    const meta = exports.EXPORT_FORMAT_META.pdf;
    const binaryContent = await htmlToPdfBytes(html, {
        title,
        isDark: params.isDark,
    });
    const base64 = uint8ToBase64(binaryContent);
    return {
        format: 'pdf',
        filename: getExportFilename('pdf', title),
        mimeType: meta.mimeType,
        content: `data:application/pdf;base64,${base64}`,
        binaryContent,
        base64,
        html,
        markdown,
        text,
        tiptapJson: params.tiptapJson,
        stats: params.stats,
        title,
    };
}
function detectDocumentFormat(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed)
        return 'text';
    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object') {
                if (parsed.format === 'rn-lekha' ||
                    parsed.type === 'doc' ||
                    parsed.content ||
                    parsed.html ||
                    parsed.markdown) {
                    return 'json';
                }
            }
        }
        catch (_) { }
    }
    if (/^<!doctype\s+html/i.test(trimmed) ||
        /<(html|body|p|div|h[1-6]|ul|ol|li|blockquote|pre|details|span)[\s>]/i.test(trimmed)) {
        return 'html';
    }
    if (front_matter_1.default.test(trimmed) ||
        /^#{1,6}\s+\S/m.test(trimmed) ||
        /^(?:[-*+]\s+\[[ xX]\]\s|[-*+]\s+\S|\d+\.\s+\S|>\s)/m.test(trimmed) ||
        /^(?:```|~~~)/m.test(trimmed) ||
        /\*\*[^*]+\*\*|~~[^~]+~~|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\)/.test(trimmed)) {
        return 'markdown';
    }
    return 'text';
}
function parseImportedDocument(input, format = 'auto', options) {
    if (input && typeof input === 'object' && !(input instanceof ArrayBuffer) && !(input instanceof Uint8Array)) {
        if (input.type === 'doc') {
            return {
                format: 'json',
                html: '',
                tiptapJson: input,
            };
        }
        if (input.format === 'rn-lekha' && input.content && typeof input.content === 'object') {
            const html = typeof input.content.html === 'string' && input.content.html.trim()
                ? extractHtmlBody(input.content.html).html
                : typeof input.content.markdown === 'string'
                    ? markdownToHtml(input.content.markdown, options)
                    : typeof input.content.text === 'string'
                        ? plainTextToHtml(input.content.text)
                        : '<p></p>';
            return {
                format: 'json',
                html,
                tiptapJson: input.content.tiptapJson?.type === 'doc' ? input.content.tiptapJson : undefined,
                title: typeof input.title === 'string' ? input.title : undefined,
            };
        }
        if (typeof input.html === 'string') {
            return { format: 'json', html: extractHtmlBody(input.html).html };
        }
        if (typeof input.markdown === 'string') {
            return { format: 'json', html: markdownToHtml(input.markdown, options) };
        }
        if (typeof input.text === 'string') {
            return { format: 'json', html: plainTextToHtml(input.text) };
        }
        throw new Error('Unsupported JSON document structure.');
    }
    if (format === 'docx') {
        throw new Error('Use parseImportedDocumentAsync for DOCX binary import.');
    }
    const raw = typeof input === 'string' ? input : '';
    const resolvedFormat = format === 'auto' ? detectDocumentFormat(raw) : format;
    switch (resolvedFormat) {
        case 'json': {
            const parsed = JSON.parse(raw);
            return parseImportedDocument(parsed, 'json', options);
        }
        case 'html': {
            const extracted = extractHtmlBody(raw);
            return {
                format: 'html',
                html: extracted.html,
                title: extracted.title,
            };
        }
        case 'markdown': {
            const { title } = parseFrontmatterMetadata(raw.replace(/\r\n?/g, '\n'));
            return {
                format: 'markdown',
                html: markdownToHtml(raw, options),
                title,
            };
        }
        case 'text':
        default:
            return {
                format: 'text',
                html: plainTextToHtml(raw),
            };
    }
}
async function parseImportedDocumentAsync(input, format = 'auto', options) {
    const isBinary = input instanceof ArrayBuffer || input instanceof Uint8Array;
    const looksLikeDocx = format === 'docx' ||
        (isBinary && detectDocxBinary(input)) ||
        (typeof input === 'string' &&
            /^data:application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document;base64,/i.test(input.trim()));
    if (looksLikeDocx) {
        if (typeof input === 'object' && !isBinary) {
            throw new Error('DOCX import requires binary ArrayBuffer, Uint8Array, or base64 string.');
        }
        const res = await docxToHtml(input, options);
        return {
            format: 'docx',
            html: res.html,
        };
    }
    if (isBinary) {
        const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
        const decodedText = uint8ToUtf8(bytes);
        return parseImportedDocument(decodedText, format === 'auto' ? 'auto' : format, options);
    }
    return parseImportedDocument(input, format, options);
}
