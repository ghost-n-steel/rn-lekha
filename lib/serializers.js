"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPORT_FORMAT_META = void 0;
exports.sanitizeFilenameBase = sanitizeFilenameBase;
exports.getExportFilename = getExportFilename;
exports.detectDocxBinary = detectDocxBinary;
exports.sanitizeLekhaHtml = sanitizeLekhaHtml;
exports.htmlToMarkdown = htmlToMarkdown;
exports.htmlToPlainText = htmlToPlainText;
exports.plainTextToHtml = plainTextToHtml;
exports.markdownToHtml = markdownToHtml;
exports.docxToHtml = docxToHtml;
exports.htmlToPdfBytes = htmlToPdfBytes;
exports.htmlToDocxBytes = htmlToDocxBytes;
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
const jszip_1 = __importDefault(require("jszip"));
const node_html_parser_1 = require("node-html-parser");
const html_to_text_1 = require("html-to-text");
const front_matter_1 = __importDefault(require("front-matter"));
const mammoth_1 = __importDefault(require("mammoth"));
// Load CommonJS build directly to avoid tslib@1.14 ESM interop crash in Expo/Metro Web
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib/cjs/index.js');
exports.EXPORT_FORMAT_META = {
    docx: {
        label: 'Word Document (.docx)',
        shortLabel: 'DOCX',
        extension: 'docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    },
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
const WINDOWS_RESERVED_BASENAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function sanitizeFilenameBase(title) {
    const normalized = (title || '').normalize('NFC').trim().toLowerCase();
    if (!normalized)
        return 'lekha-document';
    let cleaned = normalized
        .replace(/\.\.+/g, '-')
        .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')
        .replace(/-+/g, '-')
        .replace(/^[-_.]+|[-_.]+$/gu, '');
    if (!cleaned || !/[\p{L}\p{N}]/u.test(cleaned)) {
        return 'lekha-document';
    }
    // Cap at 120 Unicode code points without splitting surrogate pairs or leaving trailing punctuation
    cleaned = Array.from(cleaned).slice(0, 120).join('').replace(/[-_.]+$/gu, '');
    if (!cleaned || !/[\p{L}\p{N}]/u.test(cleaned)) {
        return 'lekha-document';
    }
    if (WINDOWS_RESERVED_BASENAMES.test(cleaned)) {
        cleaned = `lekha-${cleaned}`;
    }
    return cleaned;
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
    return escapeHtml(input).replace(/\r/g, '&#13;').replace(/\n/g, '&#10;');
}
function decodeBasicEntities(input) {
    return input
        .replace(/&#(\d+);/g, (_m, dec) => {
        const cp = Number.parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
        .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const cp = Number.parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
        .replace(/&apos;/gi, "'")
        .replace(/&quot;/gi, '"')
        .replace(/&gt;/gi, '>')
        .replace(/&lt;/gi, '<')
        .replace(/&amp;/gi, '&');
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
function getDirectChildren(el, tagName) {
    if (!el || !el.childNodes)
        return [];
    const target = tagName ? tagName.toUpperCase() : '';
    const out = [];
    for (const child of el.childNodes) {
        if (child && child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE) {
            const cel = child;
            if (!target || (cel.tagName || '').toUpperCase() === target) {
                out.push(cel);
            }
        }
    }
    return out;
}
function findDirectChild(el, tagName) {
    return getDirectChildren(el, tagName)[0];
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
function toExactUint8Array(input) {
    if (input instanceof ArrayBuffer)
        return new Uint8Array(input);
    if (input.byteOffset === 0 && input.byteLength === input.buffer.byteLength) {
        return input;
    }
    return input.slice();
}
function toExactArrayBuffer(input) {
    if (input instanceof ArrayBuffer)
        return input;
    const exact = toExactUint8Array(input);
    if (exact.buffer instanceof ArrayBuffer && exact.byteOffset === 0 && exact.byteLength === exact.buffer.byteLength) {
        return exact.buffer;
    }
    const copy = new Uint8Array(exact.byteLength);
    copy.set(exact);
    return copy.buffer;
}
function uint8ToUtf8Clean(bytes) {
    return uint8ToUtf8(bytes).replace(/^\uFEFF/, '');
}
function isUnsupportedBinaryContent(bytes) {
    if (bytes.length === 0)
        return false;
    if (bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d) {
        return true;
    }
    if (bytes.length >= 4 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47) {
        return true;
    }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return true;
    }
    const probeLen = Math.min(bytes.length, 512);
    for (let i = 0; i < probeLen; i++) {
        if (bytes[i] === 0x00)
            return true;
    }
    return false;
}
function detectDocxBinary(input) {
    const view = input instanceof Uint8Array ? input : new Uint8Array(input);
    return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}
// ---------------------------------------------------------------------------
// URL & HTML Sanitization (XSS Guard)
// ---------------------------------------------------------------------------
const YOUTUBE_EMBED_SRC_RE = /^https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/embed\/([A-Za-z0-9_-]{11})(?:[?#].*)?$/;
function sanitizeSafeUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string')
        return null;
    const decoded = decodeBasicEntities(rawUrl);
    const stripped = decoded.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!stripped)
        return null;
    const compact = stripped.replace(/\s+/g, '');
    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(compact);
    if (schemeMatch) {
        const scheme = schemeMatch[1].toLowerCase();
        if (scheme === 'http' || scheme === 'https') {
            return /^https?:\/\/[^\s/?#]+/i.test(stripped) ? stripped : null;
        }
        if (scheme === 'mailto' || scheme === 'tel') {
            return stripped;
        }
        if (scheme === 'data' && options.allowDataImage) {
            if (/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i.test(compact)) {
                return stripped;
            }
            return null;
        }
        // Block javascript:, vbscript:, data:text/html, data:image/svg+xml, file:, etc.
        return null;
    }
    if (options.allowRelative) {
        if (stripped.startsWith('//'))
            return null;
        return stripped;
    }
    return null;
}
const STRIPPED_HTML_TAGS = 'script, style, object, embed, form, meta, base, link, title, applet, noscript, foreignobject';
function sanitizeLekhaHtml(html) {
    if (!html || !html.trim())
        return '';
    const root = (0, node_html_parser_1.parse)(html);
    for (const dangerous of root.querySelectorAll(STRIPPED_HTML_TAGS)) {
        dangerous.remove();
    }
    for (const iframe of root.querySelectorAll('iframe')) {
        const src = (iframe.getAttribute('src') || '').trim();
        const safeSrc = sanitizeSafeUrl(src);
        if (!safeSrc || !YOUTUBE_EMBED_SRC_RE.test(safeSrc)) {
            iframe.remove();
            continue;
        }
        iframe.setAttribute('src', safeSrc);
    }
    const allElements = root.querySelectorAll('*');
    for (const el of allElements) {
        const rawAttrs = el.rawAttributes || {};
        for (const attrName of Object.keys(rawAttrs)) {
            const lower = attrName.toLowerCase();
            if (lower.startsWith('on') || lower === 'srcdoc' || lower === 'formaction' || lower === 'action') {
                el.removeAttribute(attrName);
                continue;
            }
            if (lower === 'style') {
                const styleVal = el.getAttribute(attrName) || '';
                if (/expression\s*\(|javascript:|vbscript:|data\s*:|url\s*\(|-moz-binding|behavior\s*:/i.test(styleVal)) {
                    el.removeAttribute(attrName);
                }
                continue;
            }
            if (lower === 'href' ||
                lower === 'src' ||
                lower === 'xlink:href' ||
                lower === 'poster' ||
                lower === 'data-src' ||
                lower === 'data-url') {
                const val = el.getAttribute(attrName) || '';
                const isImgSrc = lower === 'src' && (el.tagName || '').toUpperCase() === 'IMG';
                const safe = sanitizeSafeUrl(val, {
                    allowRelative: lower === 'href' || lower === 'src',
                    allowDataImage: isImgSrc,
                });
                if (!safe) {
                    el.removeAttribute(attrName);
                }
                else {
                    el.setAttribute(attrName, safe);
                }
            }
        }
    }
    return root.innerHTML.trim();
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
    const safeUrl = sanitizeSafeUrl(url);
    if (!safeUrl)
        return '';
    const videoId = extractYoutubeVideoId(safeUrl);
    const title = (rawTitle || (videoId ? `YouTube Video • ${videoId}` : 'YouTube Video')).trim();
    const thumbUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '';
    return (`<div class="youtube-preview-card" data-src="${escapeAttr(safeUrl)}" data-video-id="${escapeAttr(videoId)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
        `<div class="youtube-card-header"><span class="youtube-logo-badge">▶ YouTube Video</span></div>` +
        `<div class="youtube-thumb-wrapper"><img class="youtube-thumb-img" src="${escapeAttr(thumbUrl)}" alt="${escapeAttr(title)}" loading="lazy" /></div>` +
        `<div class="youtube-card-info"><div class="youtube-card-title">${escapeHtml(title)}</div><div class="youtube-card-url">${escapeHtml(safeUrl)}</div></div>` +
        `</div>`);
}
function renderBookmarkCardHtml(url, rawTitle) {
    const safeUrl = sanitizeSafeUrl(url);
    if (!safeUrl)
        return '';
    const title = (rawTitle || safeUrl || 'Web Bookmark').trim();
    return (`<div class="notion-bookmark-container" data-url="${escapeAttr(safeUrl)}" data-title="${escapeAttr(title)}" contenteditable="false">` +
        `<div class="notion-bookmark"><div class="notion-bookmark-content">` +
        `<div class="notion-bookmark-title">${escapeHtml(title)}</div>` +
        `<div class="notion-bookmark-url">🔗 ${escapeHtml(safeUrl)}</div>` +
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
function escapeMdLinkText(text) {
    return text.replace(/\r?\n+/g, ' ').replace(/([\\[\]])/g, '\\$1').trim();
}
function encodeMdLinkUrl(url) {
    return url.trim().replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}
function formatYoutubeCardMd(node) {
    const src = (node.getAttribute('data-src') || '').trim();
    const videoId = (node.getAttribute('data-video-id') || '').trim();
    const resolved = src || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');
    const safe = sanitizeSafeUrl(resolved);
    const title = escapeMdLinkText(node.getAttribute('data-title') || 'YouTube Video') || 'YouTube Video';
    return safe ? `\n\n[▶ ${title}](${encodeMdLinkUrl(safe)})\n\n` : '';
}
function formatBookmarkCardMd(node) {
    const url = (node.getAttribute('data-url') || '').trim();
    const safe = sanitizeSafeUrl(url);
    const title = escapeMdLinkText(node.getAttribute('data-title') || url || 'Web Bookmark') || 'Web Bookmark';
    return safe ? `\n\n[🔖 ${title}](${encodeMdLinkUrl(safe)})\n\n` : '';
}
function getDirectChildElementsDom(node, tagName) {
    const out = [];
    const children = node && node.childNodes ? Array.from(node.childNodes) : [];
    const target = tagName ? tagName.toUpperCase() : '';
    for (const c of children) {
        if (c && c.nodeType === 1 && (!target || c.nodeName === target)) {
            out.push(c);
        }
    }
    return out;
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
            if (node.nodeName === 'DIV' &&
                (hasClass(node, 'lekha-frontmatter') || node.hasAttribute?.('data-frontmatter'))) {
                const fm = (node.getAttribute('data-frontmatter') || '').trim();
                return fm ? `---\n${fm}\n---\n\n` : '';
            }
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
    service.addRule('lekhaFrontmatter', {
        filter: (node) => (node.nodeName === 'DIV' || node.nodeName === 'PRE') &&
            (hasClass(node, 'lekha-frontmatter') || node.hasAttribute('data-frontmatter')),
        replacement: (_content, node) => {
            const fm = (node.getAttribute('data-frontmatter') || node.textContent || '').trim();
            return fm ? `---\n${fm}\n---\n\n` : '';
        },
    });
    const isSafeHeadingRow = (tr) => {
        if (!tr || !tr.parentNode)
            return false;
        const parent = tr.parentNode;
        if (parent.nodeName === 'THEAD')
            return true;
        const elemSiblings = Array.from(parent.childNodes || []).filter((n) => n.nodeType === 1);
        const isFirstElem = elemSiblings[0] === tr;
        const isFirstTbody = parent.nodeName === 'TBODY' &&
            (!parent.previousSibling ||
                (parent.previousSibling.nodeName === 'THEAD' &&
                    /^\s*$/i.test(parent.previousSibling.textContent || '')));
        if (isFirstElem && (parent.nodeName === 'TABLE' || isFirstTbody)) {
            const cells = Array.from(tr.childNodes || []).filter((n) => n.nodeType === 1);
            return cells.length > 0 && cells.every((n) => n.nodeName === 'TH');
        }
        return false;
    };
    service.addRule('lekhaTable', {
        filter: (node) => node.nodeName === 'TABLE',
        replacement: (content, node) => {
            const rows = Array.from(node.rows || []);
            if (rows.length === 0)
                return '';
            if (!isSafeHeadingRow(rows[0])) {
                return `\n\n${node.outerHTML || ''}\n\n`;
            }
            const cleaned = content.replace(/\n\n+/g, '\n');
            return `\n\n${cleaned}\n\n`;
        },
    });
    service.addRule('lekhaTableRow', {
        filter: 'tr',
        replacement: (content, node) => {
            let borderCells = '';
            const alignMap = { left: ':--', right: '--:', center: ':-:' };
            if (isSafeHeadingRow(node)) {
                const cells = Array.from(node.childNodes || []).filter((n) => n.nodeType === 1 && (n.nodeName === 'TH' || n.nodeName === 'TD'));
                for (let i = 0; i < cells.length; i++) {
                    const align = (cells[i].getAttribute?.('align') || '').toLowerCase();
                    const border = (align && alignMap[align]) || '---';
                    borderCells += `${i === 0 ? '| ' : ' '}${border} |`;
                }
            }
            return `\n${content}${borderCells ? `\n${borderCells}` : ''}`;
        },
    });
    service.addRule('lekhaTableCell', {
        filter: ['th', 'td'],
        replacement: (content, node) => {
            const parent = node.parentNode;
            const cells = parent
                ? Array.from(parent.childNodes || []).filter((n) => n.nodeType === 1 && (n.nodeName === 'TH' || n.nodeName === 'TD'))
                : [];
            const index = cells.indexOf(node);
            const prefix = index <= 0 ? '| ' : ' ';
            const safe = content
                .replace(/\r?\n+/g, ' ')
                .replace(/(^|[^\\])\|/g, '$1\\|')
                .trim();
            return `${prefix}${safe} |`;
        },
    });
    service.addRule('lekhaFencedCodeBlock', {
        filter: (node) => {
            if (node.nodeName !== 'PRE')
                return false;
            const children = Array.from(node.childNodes || []);
            const elemChildren = children.filter((c) => c.nodeType === 1);
            if (elemChildren.length === 1 && elemChildren[0].nodeName === 'CODE') {
                const hasNonWsText = children.some((c) => c.nodeType === 3 && (c.nodeValue || '').trim().length > 0);
                return !hasNonWsText;
            }
            return elemChildren.length === 0;
        },
        replacement: (_content, node) => {
            const children = Array.from(node.childNodes || []);
            const codeEl = children.find((c) => c.nodeType === 1 && c.nodeName === 'CODE');
            const target = codeEl || node;
            const className = (target.getAttribute && target.getAttribute('class')) || '';
            const langMatch = /language-([^\s]+)/i.exec(className);
            const language = langMatch
                ? langMatch[1]
                : (node.getAttribute && node.getAttribute('data-language')) || '';
            const code = (target.textContent || '').replace(/\n$/, '');
            let maxTicks = 0;
            for (const m of code.matchAll(/`+/g)) {
                if (m[0].length > maxTicks)
                    maxTicks = m[0].length;
            }
            const fence = '`'.repeat(Math.max(3, maxTicks + 1));
            return `\n\n${fence}${language}\n${code}\n${fence}\n\n`;
        },
    });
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
            const id = (node.getAttribute('data-id') || '').trim();
            const label = (node.getAttribute('data-label') || id || content)
                .trim()
                .replace(/^@+/, '');
            if (!label)
                return '';
            const isSimpleSingleHandle = !/\s/.test(label) && (!id || id.toLowerCase() === label.toLowerCase());
            if (isSimpleSingleHandle) {
                return `@${label}`;
            }
            const resolvedId = id || label;
            return `[@${escapeMdLinkText(label)}](mention:${encodeURIComponent(resolvedId)})`;
        },
    });
    service.addRule('lekhaWikiLink', {
        filter: (node) => node.nodeName === 'SPAN' &&
            (node.hasAttribute('data-wikilink') || hasClass(node, 'wikilink-chip')),
        replacement: (content, node) => {
            const rawTitle = node.getAttribute('data-wikilink') || content.trim().replace(/^#/, '');
            const title = rawTitle.trim();
            const pageId = (node.getAttribute('data-page-id') || '').trim();
            if (!title && !pageId)
                return '';
            if (pageId && title && pageId !== title) {
                return `[[${pageId}|${title}]]`;
            }
            return `[[${title || pageId}]]`;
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
        replacement: (_content, node) => {
            const titleEl = node.querySelector('.notion-toggle-title');
            const summaryEl = getDirectChildElementsDom(node, 'SUMMARY')[0] || node.querySelector('summary');
            const title = (titleEl?.textContent || summaryEl?.textContent || 'Toggle Section')
                .replace(/^[▶▸▾▼\s]+/, '')
                .replace(/[✕\s]+$/, '')
                .trim() || 'Toggle Section';
            const bodyEl = node.querySelector('.notion-toggle-content');
            let bodyMd = '';
            if (bodyEl) {
                bodyMd = service.turndown(bodyEl).trim();
            }
            else {
                const parts = [];
                for (const child of Array.from(node.childNodes || [])) {
                    if (child.nodeType === 1 && child.nodeName === 'SUMMARY')
                        continue;
                    if (child.nodeType === 1) {
                        const md = service.turndown(child).trim();
                        if (md)
                            parts.push(md);
                    }
                    else if (child.nodeType === 3) {
                        const t = (child.nodeValue || '').trim();
                        if (t)
                            parts.push(t);
                    }
                }
                bodyMd = parts.join('\n\n').trim();
            }
            const escapedTitle = escapeHtml(title);
            return bodyMd
                ? `\n\n<details>\n<summary>${escapedTitle}</summary>\n\n${bodyMd}\n\n</details>\n\n`
                : `\n\n<details>\n<summary>${escapedTitle}</summary>\n</details>\n\n`;
        },
    });
    // A task item can appear in three shapes: our markdown->html shape
    // (li[data-type="taskItem"][data-checked]), the TipTap editor shape
    // (li[data-checked] inside ul[data-type="taskList"] with a checkbox in the
    // label, and no checked attribute on the input), and plain HTML with a
    // checkbox input. Detect all of them so the generic list rule cannot
    // swallow editor task items and drop their checked state.
    const isTaskListItemNode = (node) => {
        if (!node || node.nodeName !== 'LI')
            return false;
        if (node.getAttribute?.('data-type') === 'taskItem')
            return true;
        if (node.parentNode?.getAttribute?.('data-type') === 'taskList')
            return true;
        if (node.getAttribute?.('data-checked') != null)
            return true;
        const checkbox = typeof node.querySelector === 'function'
            ? node.querySelector('input[type="checkbox"]')
            : null;
        return !!checkbox;
    };
    service.addRule('lekhaListItem', {
        filter: (node) => node.nodeName === 'LI' && !isTaskListItemNode(node),
        replacement: (content, node) => {
            const parent = node.parentNode;
            let prefix = '- ';
            let indent = '  ';
            if (parent && parent.nodeName === 'OL') {
                const start = parent.getAttribute('start');
                const items = Array.from(parent.children || []).filter((c) => c.nodeName === 'LI');
                const index = items.indexOf(node);
                const num = (start ? Number.parseInt(start, 10) : 1) + Math.max(0, index);
                prefix = `${num}. `;
                indent = ' '.repeat(Math.max(4, prefix.length));
            }
            const cleaned = content
                .replace(/^\n+/, '')
                .replace(/\n+$/, '')
                .replace(/\n/gm, `\n${indent}`);
            const next = node.nextSibling ? '\n' : '';
            return `${prefix}${cleaned}${next}`;
        },
    });
    // Registered last so it takes precedence over the generic list rule and
    // the GFM task rule (which only inspects the input's checked state and
    // would misreport editor items whose state lives in data-checked).
    service.addRule('lekhaTaskListItem', {
        filter: (node) => isTaskListItemNode(node),
        replacement: (content, node) => {
            const checkbox = node.querySelector?.('input[type="checkbox"]');
            const dataChecked = node.getAttribute?.('data-checked');
            const checked = dataChecked != null
                ? dataChecked === 'true'
                : !!(checkbox?.hasAttribute?.('checked') || checkbox?.checked === true);
            // Bare-input shape (<li><input type="checkbox"> text</li>, common in
            // external HTML) has no data-checked, and Turndown/GFM already renders
            // the checkbox as a leading "[x] "/"[ ] " inside content — strip that
            // one generated marker so it is not duplicated by our prefix. Gated on
            // dataChecked == null so real editor/taskItem shapes (where content
            // never starts with a generated marker) are untouched.
            const leadTrimmed = content.replace(/^[\s]+/, '');
            // Strip the generated marker when there is no data-checked at all
            // (bare shape), or when it is followed by a block break (bare shape
            // with a conflicting data-checked, where Turndown still emitted the
            // marker from the input). Editor/serializer shapes never start with
            // a marker followed by a block break, so literal task text such as
            // "[x] note" typed in the editor is preserved.
            const shouldStripMarker = !!checkbox &&
                /^\[(?:x| )\][ \t]/.test(leadTrimmed) &&
                (dataChecked == null || /^\[(?:x| )\][ \t]*\n/.test(leadTrimmed));
            const stripped = shouldStripMarker
                ? leadTrimmed.replace(/^\[(?:x| )\][ \t]*/, '')
                : leadTrimmed;
            const cleaned = stripped
                .replace(/^[\s]+/, '')
                .replace(/\n+$/, '')
                .replace(/\n/gm, '\n  ');
            const next = node.nextSibling ? '\n' : '';
            return `${checked ? '- [x] ' : '- [ ] '}${cleaned}${next}`;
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
function collectDirectOrWrapperNestedLists(li) {
    const out = [];
    for (const child of li.childNodes) {
        if (child.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            continue;
        const cel = child;
        const tag = (cel.tagName || '').toUpperCase();
        if (tag === 'UL' || tag === 'OL') {
            out.push(cel);
        }
        else if (tag === 'DIV') {
            for (const sub of cel.childNodes) {
                if (sub.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
                    continue;
                const sel = sub;
                const stag = (sel.tagName || '').toUpperCase();
                if (stag === 'UL' || stag === 'OL') {
                    out.push(sel);
                }
            }
        }
    }
    return out;
}
function htmlToPlainText(html) {
    if (!html || !html.trim())
        return '';
    const root = (0, node_html_parser_1.parse)(html);
    for (const btn of root.querySelectorAll('.lekha-frontmatter, .block-close-btn, .code-block-header, .notion-callout-badge')) {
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
    // Process deepest task items first so nested task lists preserve separate lines cleanly
    const taskItems = root.querySelectorAll('li[data-type="taskItem"]').reverse();
    for (const li of taskItems) {
        const checked = li.getAttribute('data-checked') === 'true';
        const nested = collectDirectOrWrapperNestedLists(li);
        const nestedHtml = nested.map((n) => n.toString()).join('');
        for (const n of nested)
            n.remove();
        const textBody = li.textContent.replace(/\s+/g, ' ').trim();
        li.replaceWith(`<p>${checked ? '[x]' : '[ ]'} ${escapeHtml(textBody)}</p>${nestedHtml}`);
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
            { selector: 'summary', format: 'block' },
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
function hasValidYamlFrontMatter(md) {
    if (!/^---\r?\n/.test(md))
        return false;
    const lines = md.split(/\r?\n/);
    if (lines.length < 3)
        return false;
    const line2 = lines[1];
    if (!line2 || !line2.trim())
        return false;
    const isYamlKeyVal = /^[ \t]*(?:[A-Za-z_][A-Za-z0-9_.-]*|"[^"]+"|'[^']+')\s*:(?:[ \t].*)?$/.test(line2);
    const isYamlComment = /^[ \t]*#/.test(line2);
    if (!isYamlKeyVal && !isYamlComment)
        return false;
    const maxLine = Math.min(lines.length - 1, 40);
    for (let i = 1; i <= maxLine; i++) {
        const line = lines[i];
        if (/^---\s*$/.test(line)) {
            return i >= 2;
        }
        if (!line.trim())
            continue;
        const validLine = /^[ \t]*#/.test(line) ||
            /^[ \t]*(?:[A-Za-z_][A-Za-z0-9_.-]*|"[^"]+"|'[^']+')\s*:(?:[ \t].*)?$/.test(line) ||
            /^[ \t]*-[ \t]+\S/.test(line) ||
            /^[ \t]*-$/.test(line) ||
            /^[ \t]{2,}\S/.test(line);
        if (!validLine)
            return false;
    }
    return false;
}
function parseFrontmatterMetadata(raw) {
    try {
        if (hasValidYamlFrontMatter(raw) && front_matter_1.default.test(raw)) {
            const parsed = (0, front_matter_1.default)(raw);
            const rawTitle = parsed.attributes?.title;
            const fmRaw = typeof parsed.frontmatter === 'string' && parsed.frontmatter.trim()
                ? parsed.frontmatter.trim()
                : undefined;
            return {
                body: parsed.body,
                title: typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : undefined,
                frontmatter: fmRaw,
            };
        }
    }
    catch (_) { }
    return { body: raw };
}
function normalizeDetailsBlocksInMarkdown(md) {
    const lines = md.split('\n');
    const out = [];
    let fenceChar = null;
    let fenceLen = 0;
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
        if (fenceMatch) {
            const marker = fenceMatch[1];
            if (!fenceChar) {
                fenceChar = marker[0];
                fenceLen = marker.length;
            }
            else if (marker[0] === fenceChar && marker.length >= fenceLen && line.trim() === marker) {
                fenceChar = null;
                fenceLen = 0;
            }
            out.push(line);
            continue;
        }
        if (fenceChar) {
            out.push(line);
            continue;
        }
        if (/^\s*<\/details\s*>/i.test(line)) {
            if (out.length > 0 && out[out.length - 1].trim() !== '') {
                out.push('');
            }
            out.push(line);
            continue;
        }
        if (/<details\b[^>]*>\s*<summary\b/i.test(line)) {
            line = line.replace(/(<details\b[^>]*>)\s*(<summary\b)/i, '$1\n$2');
        }
        const summaryEndMatch = /^([\s\S]*<\/summary\s*>)(.*)$/i.exec(line);
        if (summaryEndMatch) {
            const head = summaryEndMatch[1];
            const tail = summaryEndMatch[2].trim();
            for (const hLine of head.split('\n')) {
                out.push(hLine);
            }
            if (tail) {
                if (/^<\/details\s*>/i.test(tail)) {
                    out.push(tail);
                }
                else {
                    out.push('');
                    out.push(tail);
                }
            }
            else {
                const nextLine = lines[i + 1];
                if (nextLine !== undefined && nextLine.trim() !== '' && !/^\s*<\/details\s*>/i.test(nextLine)) {
                    out.push('');
                }
            }
            continue;
        }
        out.push(line);
    }
    return out.join('\n');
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
        working = working.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, rawLeft, rawRight) => {
            changed = true;
            if (rawRight !== undefined) {
                const pageId = String(rawLeft).trim();
                const title = String(rawRight).trim() || pageId;
                return stashSpan(renderWikiLinkHtml(title, pageId));
            }
            const title = String(rawLeft).trim();
            const matched = knownWikiLinks.find((w) => w.title.toLowerCase() === title.toLowerCase() ||
                w.pageId.toLowerCase() === title.toLowerCase());
            return stashSpan(renderWikiLinkHtml(matched ? matched.title : title, matched ? matched.pageId : ''));
        });
        for (const m of knownMentions) {
            if (!m?.name)
                continue;
            const escapedName = m.name
                .trim()
                .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
                .replace(/\s+/g, '\\s+');
            if (!escapedName)
                continue;
            const re = new RegExp(`(^|[\\s(["'])@${escapedName}(?=$|[\\s.,!?;:)\\]"'\\u0000])`, 'giu');
            working = working.replace(re, (_match, prefix) => {
                changed = true;
                return `${prefix}${stashSpan(renderMentionHtml(m.id, m.name))}`;
            });
        }
        working = working.replace(/(^|[\s(["'])@([\p{L}\p{N}][\p{L}\p{M}\p{N}_.-]*)(?=$|[\s.,!?;:)\]"'\u0000])/gu, (_m, prefix, handle) => {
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
            if (SKIP_TAGS.has(tag) || hasClass(el, 'mention-chip') || hasClass(el, 'wikilink-chip') || hasClass(el, 'youtube-preview-card') || hasClass(el, 'notion-bookmark-container') || hasClass(el, 'lekha-frontmatter')) {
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
const TASK_CHECKBOX_RE = /^\s*\[([ xX])\](?:$|\s+([\s\S]*))$/;
const NESTED_LIST_OR_BLOCK_TAGS = new Set(['UL', 'OL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'DIV']);
function markdownToHtml(markdown, options) {
    const normalized = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const { body, frontmatter } = parseFrontmatterMetadata(normalized);
    const frontmatterHtml = frontmatter
        ? `<div class="lekha-frontmatter" data-frontmatter="${escapeAttr(frontmatter)}" hidden></div>`
        : '';
    if (!body.trim()) {
        return frontmatterHtml ? `${frontmatterHtml}<p></p>` : '<p></p>';
    }
    const preprocessed = normalizeDetailsBlocksInMarkdown(body);
    const rendered = mdEngine.render(preprocessed);
    const root = (0, node_html_parser_1.parse)(rendered);
    // 1. Convert GFM task list items (- [ ] / - [x]) bottom-up so nested task lists are preserved cleanly
    const allUls = root.querySelectorAll('ul').reverse();
    for (const ul of allUls) {
        const directLis = getDirectChildren(ul, 'LI');
        const hasTask = directLis.some((li) => {
            const firstP = findDirectChild(li, 'P');
            if (firstP) {
                return TASK_CHECKBOX_RE.test(firstP.innerHTML);
            }
            const leadHtml = li.childNodes
                .filter((n) => !(n.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE &&
                NESTED_LIST_OR_BLOCK_TAGS.has((n.tagName || '').toUpperCase())))
                .map((n) => n.toString())
                .join('')
                .trim();
            return TASK_CHECKBOX_RE.test(leadHtml);
        });
        if (!hasTask)
            continue;
        ul.setAttribute('data-type', 'taskList');
        for (const li of directLis) {
            const firstP = findDirectChild(li, 'P');
            let checked = false;
            let innerContent = '';
            if (firstP) {
                const match = TASK_CHECKBOX_RE.exec(firstP.innerHTML);
                if (!match)
                    continue;
                checked = match[1].toLowerCase() === 'x';
                firstP.set_content((match[2] || '').trim());
                innerContent = li.innerHTML;
            }
            else {
                const leadingParts = [];
                const trailingBlocks = [];
                let seenBlock = false;
                for (const child of li.childNodes) {
                    if (child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE &&
                        NESTED_LIST_OR_BLOCK_TAGS.has((child.tagName || '').toUpperCase())) {
                        seenBlock = true;
                        trailingBlocks.push(child.toString());
                    }
                    else if (seenBlock) {
                        trailingBlocks.push(child.toString());
                    }
                    else {
                        leadingParts.push(child.toString());
                    }
                }
                const leadHtml = leadingParts.join('').trim();
                const match = TASK_CHECKBOX_RE.exec(leadHtml);
                if (!match)
                    continue;
                checked = match[1].toLowerCase() === 'x';
                const itemBody = (match[2] || '').trim();
                innerContent = `<p>${itemBody}</p>${trailingBlocks.join('')}`;
            }
            li.setAttribute('data-type', 'taskItem');
            li.setAttribute('data-checked', checked ? 'true' : 'false');
            li.set_content(`<label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div>${innerContent}</div>`);
        }
    }
    // 2. Convert > [!INFO] / [!NOTE] / [!WARNING] blockquotes into TipTap Callout nodes
    for (const bq of root.querySelectorAll('blockquote').reverse()) {
        const firstP = findDirectChild(bq, 'P');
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
    // 3. Convert <details> toggle blocks into TipTap Toggle markup while preserving <summary>
    for (const details of root.querySelectorAll('details').reverse()) {
        const summaryEl = findDirectChild(details, 'SUMMARY');
        const summaryTitle = summaryEl?.textContent.trim() || 'Toggle Section';
        summaryEl?.remove();
        const innerHtml = details.innerHTML.trim() || '<p></p>';
        details.setAttribute('class', 'notion-toggle');
        details.setAttribute('open', 'true');
        details.set_content(`<summary class="notion-toggle-summary"><span class="notion-toggle-title">${escapeHtml(summaryTitle)}</span></summary><div class="notion-toggle-content">${innerHtml}</div>`);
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
        const href = sanitizeSafeUrl((linkEl.getAttribute('href') || '').trim());
        const text = linkEl.textContent.trim();
        if (!href)
            continue;
        if (text.startsWith('▶')) {
            const card = renderYoutubeCardHtml(href, text.replace(/^▶\s*/, ''));
            if (card)
                p.replaceWith(card);
        }
        else if (text.startsWith('🔖')) {
            const card = renderBookmarkCardHtml(href, text.replace(/^🔖\s*/, ''));
            if (card)
                p.replaceWith(card);
        }
    }
    // 5. Convert encoded mention links [@Label](mention:id) back into mention chips
    for (const a of root.querySelectorAll('a')) {
        const href = (a.getAttribute('href') || '').trim();
        if (/^mention:/i.test(href)) {
            const rawId = href.slice('mention:'.length);
            let id = rawId;
            try {
                id = decodeURIComponent(rawId);
            }
            catch (_) { }
            const label = a.textContent.trim().replace(/^@+/, '') || id;
            a.replaceWith(renderMentionHtml(id, label));
        }
    }
    // 6. Convert @mentions & [[WikiLinks]] safely inside non-code, non-link text nodes
    replaceInlineTokensInTextNodes(root, options);
    // 7. Sanitize HTML to eliminate XSS vectors
    const sanitized = sanitizeLekhaHtml(root.innerHTML);
    const combined = `${frontmatterHtml}${sanitized}`.trim();
    return combined || '<p></p>';
}
// ---------------------------------------------------------------------------
// DOCX -> HTML (JSZip validation + Buffer-free Hermes XML parser / mammoth)
// ---------------------------------------------------------------------------
function xmlLocalName(el) {
    const tag = String(el?.tagName || el?.rawTagName || '');
    const idx = tag.indexOf(':');
    return (idx >= 0 ? tag.slice(idx + 1) : tag).toLowerCase();
}
function findXmlChildren(el, local) {
    const out = [];
    const target = local.toLowerCase();
    for (const child of el?.childNodes || []) {
        if (child && child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE && xmlLocalName(child) === target) {
            out.push(child);
        }
    }
    return out;
}
function findXmlChild(el, local) {
    return findXmlChildren(el, local)[0];
}
function xmlAttr(el, localName) {
    if (!el)
        return '';
    const attrs = el.attributes || {};
    const target = localName.toLowerCase();
    for (const key of Object.keys(attrs)) {
        const kLower = key.toLowerCase();
        const colonIdx = kLower.indexOf(':');
        const shortKey = colonIdx >= 0 ? kLower.slice(colonIdx + 1) : kLower;
        if (kLower === target || shortKey === target) {
            return String(attrs[key] ?? '');
        }
    }
    return '';
}
function parseDocxRels(xml) {
    const map = new Map();
    if (!xml)
        return map;
    const cleaned = xml.replace(/<\?[\s\S]*?\?>/g, '');
    const root = (0, node_html_parser_1.parse)(cleaned, { preserveTagNesting: true });
    for (const el of root.querySelectorAll('*')) {
        if (xmlLocalName(el) !== 'relationship')
            continue;
        const id = xmlAttr(el, 'id');
        const target = xmlAttr(el, 'target');
        const type = xmlAttr(el, 'type');
        if (id && target && (!type || type.toLowerCase().includes('hyperlink'))) {
            map.set(id, decodeBasicEntities(target));
        }
    }
    return map;
}
function parseDocxNumbering(xml) {
    const map = new Map();
    if (!xml)
        return map;
    const cleaned = xml.replace(/<\?[\s\S]*?\?>/g, '');
    const root = (0, node_html_parser_1.parse)(cleaned, { preserveTagNesting: true });
    const abstractMap = new Map();
    for (const el of root.querySelectorAll('*')) {
        const lname = xmlLocalName(el);
        if (lname === 'abstractnum') {
            const absId = xmlAttr(el, 'abstractnumid');
            if (!absId)
                continue;
            const lvlMap = new Map();
            for (const lvl of findXmlChildren(el, 'lvl')) {
                const ilvl = xmlAttr(lvl, 'ilvl') || '0';
                const numFmtEl = findXmlChild(lvl, 'numfmt');
                const fmt = xmlAttr(numFmtEl, 'val').toLowerCase();
                lvlMap.set(ilvl, fmt === 'bullet' ? 'ul' : 'ol');
            }
            abstractMap.set(absId, lvlMap);
        }
        else if (lname === 'num') {
            const numId = xmlAttr(el, 'numid');
            const absRef = findXmlChild(el, 'abstractnumid');
            const absId = xmlAttr(absRef, 'val');
            if (numId && absId) {
                const lvlMap = abstractMap.get(absId);
                if (lvlMap) {
                    for (const [ilvl, kind] of lvlMap.entries()) {
                        map.set(`${numId}:${ilvl}`, kind);
                    }
                }
            }
        }
    }
    return map;
}
function parseDocxStyles(xml) {
    const map = new Map();
    if (!xml)
        return map;
    const cleaned = xml.replace(/<\?[\s\S]*?\?>/g, '');
    const root = (0, node_html_parser_1.parse)(cleaned, { preserveTagNesting: true });
    for (const el of root.querySelectorAll('*')) {
        if (xmlLocalName(el) !== 'style')
            continue;
        const styleId = xmlAttr(el, 'styleid');
        const nameEl = findXmlChild(el, 'name');
        const nameVal = xmlAttr(nameEl, 'val');
        if (styleId && nameVal) {
            map.set(styleId.toLowerCase(), nameVal);
        }
    }
    return map;
}
function isDocxFlagOn(propEl) {
    if (!propEl)
        return false;
    const val = xmlAttr(propEl, 'val').toLowerCase();
    return val !== '0' && val !== 'false' && val !== 'off';
}
function renderDocxRun(runEl) {
    const rPr = findXmlChild(runEl, 'rpr');
    let html = '';
    for (const child of runEl.childNodes) {
        if (child.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            continue;
        const cel = child;
        const lname = xmlLocalName(cel);
        if (lname === 'rpr')
            continue;
        if (lname === 't' || lname === 'deltext') {
            html += escapeHtml(decodeBasicEntities(cel.rawText));
        }
        else if (lname === 'br' || lname === 'cr') {
            html += '<br>';
        }
        else if (lname === 'tab') {
            html += '  ';
        }
    }
    if (!html)
        return '';
    if (rPr) {
        const rStyle = xmlAttr(findXmlChild(rPr, 'rstyle'), 'val');
        const rFonts = findXmlChild(rPr, 'rfonts');
        const fontName = `${xmlAttr(rFonts, 'ascii')} ${xmlAttr(rFonts, 'hansi')}`.toLowerCase();
        const isCode = /code|mono/i.test(rStyle) ||
            /courier|consolas|menlo|monaco|monospace/.test(fontName);
        if (isCode)
            html = `<code>${html}</code>`;
        const uEl = findXmlChild(rPr, 'u');
        if (uEl && xmlAttr(uEl, 'val').toLowerCase() !== 'none') {
            html = `<u>${html}</u>`;
        }
        if (isDocxFlagOn(findXmlChild(rPr, 'strike')) || isDocxFlagOn(findXmlChild(rPr, 'dstrike'))) {
            html = `<s>${html}</s>`;
        }
        if (isDocxFlagOn(findXmlChild(rPr, 'i'))) {
            html = `<em>${html}</em>`;
        }
        if (isDocxFlagOn(findXmlChild(rPr, 'b'))) {
            html = `<strong>${html}</strong>`;
        }
    }
    return html;
}
function renderDocxParagraphInline(pEl, rels) {
    const renderNode = (node) => {
        if (node.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            return '';
        const el = node;
        const lname = xmlLocalName(el);
        if (lname === 'ppr')
            return '';
        if (lname === 'r')
            return renderDocxRun(el);
        if (lname === 'hyperlink') {
            const rId = xmlAttr(el, 'id');
            const anchor = xmlAttr(el, 'anchor');
            const rawTarget = (rId && rels.get(rId)) || (anchor ? `#${anchor}` : '');
            const inner = el.childNodes.map(renderNode).join('');
            if (!inner)
                return '';
            const safe = sanitizeSafeUrl(rawTarget, { allowRelative: rawTarget.startsWith('#') });
            return safe ? `<a href="${escapeAttr(safe)}">${inner}</a>` : inner;
        }
        if (lname === 'fldsimple' ||
            lname === 'sdt' ||
            lname === 'sdtcontent' ||
            lname === 'ins' ||
            lname === 'smarttag') {
            return el.childNodes.map(renderNode).join('');
        }
        return '';
    };
    return pEl.childNodes.map(renderNode).join('');
}
function resolveDocxParagraphStyleTag(pPr, styles) {
    if (!pPr)
        return 'p';
    const pStyle = xmlAttr(findXmlChild(pPr, 'pstyle'), 'val');
    const styleName = (pStyle && styles.get(pStyle.toLowerCase())) || pStyle || '';
    const combined = `${pStyle} ${styleName}`.toLowerCase();
    if (/(?:heading\s*1|\bh1\b|\btitle\b)/.test(combined))
        return 'h1';
    if (/(?:heading\s*2|\bh2\b|\bsubtitle\b)/.test(combined))
        return 'h2';
    if (/(?:heading\s*3|\bh3\b)/.test(combined))
        return 'h3';
    if (/(?:heading\s*4|\bh4\b)/.test(combined))
        return 'h4';
    if (/(?:heading\s*5|\bh5\b)/.test(combined))
        return 'h5';
    if (/(?:heading\s*6|\bh6\b)/.test(combined))
        return 'h6';
    if (/(?:quote|blockquote)/.test(combined))
        return 'blockquote';
    return 'p';
}
async function parseDocxWithJsZip(zip) {
    const docFile = zip.file('word/document.xml');
    if (!docFile) {
        throw new Error('Invalid DOCX archive: missing word/document.xml.');
    }
    const [docXml, relsXml, numberingXml, stylesXml] = await Promise.all([
        docFile.async('string'),
        zip.file('word/_rels/document.xml.rels')?.async('string') ?? Promise.resolve(null),
        zip.file('word/numbering.xml')?.async('string') ?? Promise.resolve(null),
        zip.file('word/styles.xml')?.async('string') ?? Promise.resolve(null),
    ]);
    const rels = parseDocxRels(relsXml);
    const numbering = parseDocxNumbering(numberingXml);
    const styles = parseDocxStyles(stylesXml);
    const cleanedDoc = docXml.replace(/<\?[\s\S]*?\?>/g, '');
    const root = (0, node_html_parser_1.parse)(cleanedDoc, { preserveTagNesting: true });
    let bodyEl;
    for (const el of root.querySelectorAll('*')) {
        if (xmlLocalName(el) === 'body') {
            bodyEl = el;
            break;
        }
    }
    const container = bodyEl || root;
    const htmlParts = [];
    const listStack = [];
    const closeListsTo = (targetDepth) => {
        while (listStack.length > targetDepth) {
            const tag = listStack.pop();
            htmlParts.push(`</${tag}>`);
        }
    };
    for (const child of container.childNodes) {
        if (child.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            continue;
        const el = child;
        const lname = xmlLocalName(el);
        if (lname === 'p') {
            const pPr = findXmlChild(el, 'ppr');
            const numPr = findXmlChild(pPr, 'numpr');
            const numId = xmlAttr(findXmlChild(numPr, 'numid'), 'val');
            const ilvlRaw = xmlAttr(findXmlChild(numPr, 'ilvl'), 'val');
            const inline = renderDocxParagraphInline(el, rels);
            if (numPr && numId && numId !== '0') {
                const depth = Math.max(0, Math.min(8, Number.parseInt(ilvlRaw || '0', 10) || 0));
                const kind = numbering.get(`${numId}:${depth}`) || 'ul';
                if (listStack.length > depth + 1) {
                    closeListsTo(depth + 1);
                }
                if (listStack.length === depth + 1 && listStack[depth] !== kind) {
                    closeListsTo(depth);
                }
                while (listStack.length <= depth) {
                    const openKind = listStack.length === depth ? kind : 'ul';
                    listStack.push(openKind);
                    htmlParts.push(`<${openKind}>`);
                }
                htmlParts.push(`<li>${inline}</li>`);
            }
            else {
                closeListsTo(0);
                const tag = resolveDocxParagraphStyleTag(pPr, styles);
                if (!inline.trim())
                    continue;
                if (tag === 'blockquote') {
                    htmlParts.push(`<blockquote><p>${inline}</p></blockquote>`);
                }
                else {
                    htmlParts.push(`<${tag}>${inline}</${tag}>`);
                }
            }
        }
        else if (lname === 'tbl') {
            closeListsTo(0);
            const trs = findXmlChildren(el, 'tr');
            const headRows = [];
            const bodyRows = [];
            for (const tr of trs) {
                const trPr = findXmlChild(tr, 'trpr');
                const isHeader = Boolean(findXmlChild(trPr, 'tblheader'));
                const cellTag = isHeader ? 'th' : 'td';
                const cells = findXmlChildren(tr, 'tc').map((tc) => {
                    const pHtmls = findXmlChildren(tc, 'p')
                        .map((p) => renderDocxParagraphInline(p, rels).trim())
                        .filter(Boolean);
                    return `<${cellTag}>${pHtmls.join('<br>')}</${cellTag}>`;
                });
                if (cells.length > 0) {
                    const rowHtml = `<tr>${cells.join('')}</tr>`;
                    if (isHeader)
                        headRows.push(rowHtml);
                    else
                        bodyRows.push(rowHtml);
                }
            }
            if (headRows.length > 0 || bodyRows.length > 0) {
                const thead = headRows.length > 0 ? `<thead>${headRows.join('')}</thead>` : '';
                const tbody = bodyRows.length > 0 ? `<tbody>${bodyRows.join('')}</tbody>` : '';
                htmlParts.push(`<table>${thead}${tbody}</table>`);
            }
        }
    }
    closeListsTo(0);
    return htmlParts.join('') || '<p></p>';
}
async function docxToHtml(input, options) {
    const exactBytes = typeof input === 'string'
        ? toExactUint8Array(base64ToUint8(input))
        : toExactUint8Array(input);
    if (!detectDocxBinary(exactBytes)) {
        throw new Error('Invalid DOCX file: archive does not start with a PK ZIP header.');
    }
    // Keep JSZip safe if global.Buffer was removed at runtime (e.g. Hermes or simulated tests)
    if (jszip_1.default.support) {
        jszip_1.default.support.nodebuffer = typeof Buffer !== 'undefined';
    }
    let zip;
    try {
        zip = await jszip_1.default.loadAsync(exactBytes);
    }
    catch (err) {
        throw new Error(`Invalid DOCX archive: ${err?.message || 'failed to read ZIP structure.'}`);
    }
    if (zip.file('word/document.xml') === null) {
        throw new Error('Archive is a ZIP file but not a valid DOCX document (missing word/document.xml).');
    }
    let rawHtml;
    let messages = [];
    if (typeof Buffer === 'undefined') {
        rawHtml = await parseDocxWithJsZip(zip);
    }
    else {
        const arrayBuffer = toExactArrayBuffer(exactBytes);
        const mammothOptions = {
            arrayBuffer,
            buffer: Buffer.from(arrayBuffer),
        };
        const result = await mammoth_1.default.convertToHtml(mammothOptions, {
            styleMap: [
                'u => u',
                "r[style-name='Inline Code'] => code:fresh",
                "r[style-name='InlineCode'] => code:fresh",
                "p[style-name='Code Block'] => pre:fresh",
            ],
        });
        rawHtml = (result.value || '').trim() || '<p></p>';
        messages = (result.messages || []).map((m) => m.message);
    }
    const root = (0, node_html_parser_1.parse)(rawHtml);
    replaceInlineTokensInTextNodes(root, options);
    const sanitized = sanitizeLekhaHtml(root.innerHTML);
    return {
        html: sanitized || '<p></p>',
        messages,
    };
}
// ---------------------------------------------------------------------------
// PDF Generator (Powered by pdf-lib + node-html-parser)
// ---------------------------------------------------------------------------
const WINANSI_EXTRA_CODEPOINTS = new Set([
    0x20ac, // €
    0x201a, // ‚
    0x0192, // ƒ
    0x201e, // „
    0x2026, // …
    0x2020, // †
    0x2021, // ‡
    0x02c6, // ˆ
    0x2030, // ‰
    0x0160, // Š
    0x2039, // ‹
    0x0152, // Œ
    0x017d, // Ž
    0x2018, // ‘
    0x2019, // ’
    0x201c, // “
    0x201d, // ”
    0x2022, // •
    0x2013, // –
    0x2014, // —
    0x02dc, // ˜
    0x2122, // ™
    0x0161, // š
    0x203a, // ›
    0x0153, // œ
    0x017e, // ž
    0x0178, // Ÿ
]);
const PDF_TRANSLITERATION_MAP = {
    '₹': 'Rs.',
    '💡': '[Tip]',
    '⚠': '[!]',
    '✅': '[x]',
    '✓': '[x]',
    '✔': '[x]',
    '☑': '[x]',
    '☐': '[ ]',
    '🚀': '[*]',
    '🔥': '*',
    '📌': '[Pin]',
    '📝': '[Note]',
    '🔖': '[Link]',
    '🔗': '[Link]',
    '🎥': '[Video]',
    '🎬': '[Video]',
    '▶': '>',
    '▸': '>',
    '►': '>',
    '●': '*',
    '◦': '*',
    '▪': '*',
    '▫': '*',
    'ℹ': '(i)',
    '✕': 'x',
    '→': '->',
    '⇒': '=>',
    '←': '<-',
    '↔': '<->',
    '≤': '<=',
    '≥': '>=',
    '≠': '!=',
    '≈': '~=',
};
function isWinAnsiCodePoint(cp) {
    return (cp === 0x0a ||
        (cp >= 0x20 && cp <= 0x7e) ||
        (cp >= 0xa0 && cp <= 0xff && cp !== 0xad) ||
        WINANSI_EXTRA_CODEPOINTS.has(cp));
}
function toPdfSafeText(input) {
    const normalized = (input || '')
        .replace(/\r\n?/g, '\n')
        .replace(/\t/g, '  ')
        .normalize('NFC');
    let out = '';
    for (const ch of normalized) {
        const cp = ch.codePointAt(0);
        if (cp === undefined)
            continue;
        // Strip zero-width, BOM, soft hyphen, and variation selectors
        if ((cp >= 0x200b && cp <= 0x200d) ||
            cp === 0xfeff ||
            cp === 0x00ad ||
            cp === 0xfe0e ||
            cp === 0xfe0f ||
            cp === 0x2060) {
            continue;
        }
        const mapped = PDF_TRANSLITERATION_MAP[ch];
        if (mapped !== undefined) {
            out += mapped;
            continue;
        }
        if (cp === 0x00a0) {
            out += ' ';
            continue;
        }
        if (isWinAnsiCodePoint(cp)) {
            out += ch;
            continue;
        }
        // Strip control characters and unpaired surrogates
        if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || (cp >= 0xd800 && cp <= 0xdfff)) {
            continue;
        }
        // Try stripping diacritics from extended Latin characters (e.g. ā -> a)
        const strippedAccents = ch.normalize('NFD').replace(/\p{M}/gu, '');
        if (strippedAccents && Array.from(strippedAccents).every((c) => isWinAnsiCodePoint(c.codePointAt(0) || 0))) {
            out += strippedAccents;
            continue;
        }
        // Skip isolated combining marks
        if (/^\p{M}$/u.test(ch)) {
            continue;
        }
        out += '?';
    }
    return out;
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
const PDF_BLOCK_BREAK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TR', 'BLOCKQUOTE', 'SUMMARY']);
function extractElementTextWithBreaks(el) {
    if (el.nodeType === node_html_parser_1.NodeType.TEXT_NODE) {
        return el.text;
    }
    if (el.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
        return '';
    const elem = el;
    const tag = (elem.tagName || '').toUpperCase();
    if (tag === 'BR')
        return '\n';
    if (tag === 'HR')
        return '\n---\n';
    const parts = [];
    for (const child of elem.childNodes) {
        const childText = extractElementTextWithBreaks(child);
        if (!childText)
            continue;
        const isChildBlock = child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE &&
            PDF_BLOCK_BREAK_TAGS.has((child.tagName || '').toUpperCase());
        if (isChildBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
            parts.push('\n');
        }
        parts.push(childText);
        if (isChildBlock && !childText.endsWith('\n')) {
            parts.push('\n');
        }
    }
    return parts.join('').replace(/\n{3,}/g, '\n\n');
}
function extractPdfBlocks(html) {
    const root = (0, node_html_parser_1.parse)(html || '<p></p>');
    for (const btn of root.querySelectorAll('.lekha-frontmatter, .block-close-btn, .notion-callout-badge')) {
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
            const txt = node.text.trim();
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
            const body = extractElementTextWithBreaks(el).trim();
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
        if (tag === 'DETAILS') {
            const summaryEl = findDirectChild(el, 'SUMMARY') || el.querySelector('summary');
            const summaryText = summaryEl?.textContent.trim();
            if (summaryText) {
                blocks.push({ kind: 'h3', text: summaryText });
            }
            for (const child of el.childNodes) {
                if (child === summaryEl)
                    continue;
                collect(child, listDepth);
            }
            return;
        }
        if (tag === 'TABLE') {
            const trs = el.querySelectorAll('tr');
            for (const tr of trs) {
                const cellLines = [];
                for (const cell of getDirectChildren(tr)) {
                    const ctag = (cell.tagName || '').toUpperCase();
                    if (ctag !== 'TH' && ctag !== 'TD')
                        continue;
                    const cellText = extractElementTextWithBreaks(cell).replace(/\s+/g, ' ').trim();
                    cellLines.push(cellText);
                }
                const rowLine = cellLines.join(' | ').trim();
                if (rowLine) {
                    blocks.push({ kind: 'paragraph', text: rowLine });
                }
            }
            return;
        }
        if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
            const t = extractElementTextWithBreaks(el).trim();
            if (t)
                blocks.push({ kind: tag.toLowerCase(), text: t });
            return;
        }
        if (tag === 'BLOCKQUOTE') {
            const t = extractElementTextWithBreaks(el).trim();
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
                const nestedLists = collectDirectOrWrapperNestedLists(li);
                const indent = '  '.repeat(listDepth);
                const nestedSet = new Set(nestedLists);
                const collectItemText = (nodeItem) => {
                    if (nestedSet.has(nodeItem))
                        return '';
                    if (nodeItem.nodeType === node_html_parser_1.NodeType.TEXT_NODE)
                        return nodeItem.text;
                    if (nodeItem.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
                        return '';
                    const cel = nodeItem;
                    const ctag = (cel.tagName || '').toUpperCase();
                    if (ctag === 'LABEL' || ctag === 'INPUT' || ctag === 'UL' || ctag === 'OL')
                        return '';
                    if (ctag === 'BR')
                        return ' ';
                    return cel.childNodes.map(collectItemText).join(' ');
                };
                const itemText = li.childNodes.map(collectItemText).join(' ').replace(/\s+/g, ' ').trim();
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
            const t = extractElementTextWithBreaks(el).trim();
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
    // Standard print-ready light palette (PDF always exports in light mode regardless of editor theme)
    const palette = {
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
                if (line) {
                    page.drawText(line, {
                        x: MARGIN_X,
                        y: y - size,
                        size,
                        font: fontBold,
                        color: palette.heading,
                    });
                }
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
            let cursorIdx = 0;
            while (cursorIdx < lines.length) {
                const available = y - MARGIN_BOTTOM - pad * 2;
                const maxLinesHere = Math.max(1, Math.floor(available / lineH));
                if (y - (pad * 2 + lineH) < MARGIN_BOTTOM) {
                    newPage();
                    continue;
                }
                const chunk = lines.slice(cursorIdx, cursorIdx + maxLinesHere);
                const boxHeight = pad * 2 + chunk.length * lineH;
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
                for (const line of chunk) {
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
                cursorIdx += chunk.length;
            }
        }
        else if (blk.kind === 'quote') {
            const fontSize = 10.5;
            const lineH = 15;
            const lines = wrapTextToWidth(blk.text, fontItalic, fontSize, CONTENT_W - 18);
            let cursorIdx = 0;
            while (cursorIdx < lines.length) {
                const available = y - MARGIN_BOTTOM;
                const maxLinesHere = Math.max(1, Math.floor(available / lineH));
                if (y - lineH < MARGIN_BOTTOM) {
                    newPage();
                    continue;
                }
                const chunk = lines.slice(cursorIdx, cursorIdx + maxLinesHere);
                const chunkH = chunk.length * lineH + 2;
                page.drawRectangle({
                    x: MARGIN_X + 2,
                    y: y - chunkH,
                    width: 2.5,
                    height: chunkH,
                    color: palette.accent,
                });
                for (const line of chunk) {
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
                cursorIdx += chunk.length;
                if (cursorIdx < lines.length) {
                    newPage();
                }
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
function escapeXmlText(input) {
    const clean = (input || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
    return clean
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
function buildDocxRunPropsXml(marks) {
    const parts = [];
    if (marks.code) {
        parts.push('<w:rStyle w:val="InlineCode"/>');
        parts.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>');
    }
    else if (marks.hyperlinkStyle) {
        parts.push('<w:rStyle w:val="Hyperlink"/>');
    }
    if (marks.bold)
        parts.push('<w:b/>');
    if (marks.italic)
        parts.push('<w:i/>');
    if (marks.strike)
        parts.push('<w:strike/>');
    if (marks.code) {
        parts.push('<w:color w:val="B91C1C"/>');
    }
    else if (marks.color && !marks.hyperlinkStyle) {
        parts.push(`<w:color w:val="${escapeXmlText(marks.color)}"/>`);
    }
    if (marks.highlight && !marks.code) {
        parts.push('<w:highlight w:val="yellow"/>');
    }
    if (marks.underline && !marks.hyperlinkStyle)
        parts.push('<w:u w:val="single"/>');
    if (marks.code) {
        parts.push('<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>');
    }
    return parts.length > 0 ? `<w:rPr>${parts.join('')}</w:rPr>` : '';
}
function buildDocxTextRun(text, marks) {
    if (!text)
        return '';
    const rPr = buildDocxRunPropsXml(marks);
    return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXmlText(text)}</w:t></w:r>`;
}
async function htmlToDocxBytes(html, options) {
    const root = (0, node_html_parser_1.parse)(html || '<p></p>');
    for (const noise of root.querySelectorAll('.lekha-frontmatter, .block-close-btn, .notion-callout-badge, script, style')) {
        noise.remove();
    }
    let nextRelIndex = 3; // rId1 = styles.xml, rId2 = numbering.xml
    const externalRels = [];
    const registerExternalLink = (rawHref) => {
        const safe = sanitizeSafeUrl(rawHref, { allowRelative: false });
        if (!safe)
            return null;
        const id = `rId${nextRelIndex++}`;
        externalRels.push({ id, target: safe });
        return id;
    };
    let nextNumId = 1;
    const listDefinitions = [];
    const allocateListNumId = (kind) => {
        const numId = nextNumId++;
        listDefinitions.push({ numId, kind });
        return numId;
    };
    const renderInlineNodes = (nodes, marks, insideLink, skipSet) => {
        let xml = '';
        for (const node of nodes) {
            if (skipSet?.has(node))
                continue;
            if (node.nodeType === node_html_parser_1.NodeType.TEXT_NODE) {
                const raw = decodeBasicEntities(node.rawText
                    .replace(/&nbsp;/gi, ' ')
                    .replace(/[\r\n\t]+/g, ' ')
                    .replace(/ {2,}/g, ' '));
                xml += buildDocxTextRun(raw, marks);
                continue;
            }
            if (node.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
                continue;
            const el = node;
            const tag = (el.tagName || '').toUpperCase();
            if (tag === 'BR') {
                xml += '<w:r><w:br/></w:r>';
                continue;
            }
            if (tag === 'LABEL' || tag === 'INPUT' || tag === 'UL' || tag === 'OL') {
                continue;
            }
            if (tag === 'SPAN' &&
                (el.getAttribute('data-type') === 'mention' || hasClass(el, 'mention-chip'))) {
                const label = (el.getAttribute('data-label') ||
                    el.getAttribute('data-id') ||
                    el.textContent ||
                    '')
                    .trim()
                    .replace(/^@+/, '');
                if (label) {
                    xml += buildDocxTextRun(`@${label}`, {
                        ...marks,
                        bold: true,
                        color: 'E11D48',
                    });
                }
                continue;
            }
            if (tag === 'SPAN' &&
                (el.hasAttribute('data-wikilink') || hasClass(el, 'wikilink-chip'))) {
                const title = (el.getAttribute('data-wikilink') ||
                    el.textContent.replace(/^#/, '')).trim();
                if (title) {
                    xml += buildDocxTextRun(`#${title}`, {
                        ...marks,
                        bold: true,
                        color: '4F46E5',
                    });
                }
                continue;
            }
            if (tag === 'A' && !insideLink) {
                const href = (el.getAttribute('href') || '').trim();
                const inner = renderInlineNodes(el.childNodes, { ...marks, hyperlinkStyle: true }, true, skipSet);
                if (!inner)
                    continue;
                if (href.startsWith('#') && href.length > 1) {
                    xml += `<w:hyperlink w:anchor="${escapeXmlText(href.slice(1))}" w:history="1">${inner}</w:hyperlink>`;
                }
                else {
                    const rId = registerExternalLink(href);
                    xml += rId
                        ? `<w:hyperlink r:id="${rId}" w:history="1">${inner}</w:hyperlink>`
                        : inner;
                }
                continue;
            }
            const nextMarks = { ...marks };
            if (tag === 'STRONG' || tag === 'B')
                nextMarks.bold = true;
            else if (tag === 'EM' || tag === 'I')
                nextMarks.italic = true;
            else if (tag === 'U' || tag === 'INS')
                nextMarks.underline = true;
            else if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE')
                nextMarks.strike = true;
            else if (tag === 'CODE')
                nextMarks.code = true;
            else if (tag === 'MARK')
                nextMarks.highlight = true;
            if ((tag === 'P' || tag === 'DIV') && xml) {
                xml += '<w:r><w:br/></w:r>';
            }
            xml += renderInlineNodes(el.childNodes, nextMarks, insideLink, skipSet);
        }
        return xml;
    };
    const makeParagraph = (innerRunsXml, pPrInner = '') => {
        const pPr = pPrInner ? `<w:pPr>${pPrInner}</w:pPr>` : '';
        return `<w:p>${pPr}${innerRunsXml}</w:p>`;
    };
    const renderCodeParagraph = (rawCode, language) => {
        const cleanCode = rawCode.replace(/^\n+|\n+$/g, '');
        const lines = cleanCode ? cleanCode.split('\n') : [''];
        const runs = [];
        if (language &&
            language.toLowerCase() !== 'plaintext' &&
            language.toLowerCase() !== 'text') {
            runs.push(`<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:b/><w:color w:val="64748B"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(language.toUpperCase())}</w:t></w:r>`);
            runs.push('<w:r><w:br/></w:r>');
        }
        lines.forEach((line, idx) => {
            if (idx > 0)
                runs.push('<w:r><w:br/></w:r>');
            runs.push(`<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:color w:val="1E293B"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${escapeXmlText(line)}</w:t></w:r>`);
        });
        return makeParagraph(runs.join(''), '<w:pStyle w:val="CodeBlock"/>');
    };
    const collectBlockXml = (node, listDepth = 0, activeNumId) => {
        if (node.nodeType === node_html_parser_1.NodeType.TEXT_NODE) {
            const txt = decodeBasicEntities(node.rawText
                .replace(/&nbsp;/gi, ' ')
                .replace(/[\r\n\t]+/g, ' ')
                .replace(/ {2,}/g, ' ')).trim();
            return txt ? [makeParagraph(buildDocxTextRun(txt, {}))] : [];
        }
        if (node.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
            return [];
        const el = node;
        const tag = (el.tagName || '').toUpperCase();
        if (tag === 'HR') {
            return [
                makeParagraph('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr>'),
            ];
        }
        if (tag === 'DIV' && hasClass(el, 'code-block-wrapper')) {
            const header = el.querySelector('.code-block-header');
            header?.remove();
            const pre = el.querySelector('pre') || el;
            const code = el.querySelector('code');
            const cls = code?.getAttribute('class') || '';
            const langMatch = /language-([a-z0-9_-]+)/i.exec(cls);
            return [renderCodeParagraph(decodeBasicEntities(pre.textContent || ''), langMatch?.[1])];
        }
        if (tag === 'PRE') {
            const code = el.querySelector('code');
            const cls = code?.getAttribute('class') || '';
            const langMatch = /language-([a-z0-9_-]+)/i.exec(cls);
            return [renderCodeParagraph(decodeBasicEntities(el.textContent || ''), langMatch?.[1])];
        }
        if (tag === 'DIV' && hasClass(el, 'notion-callout')) {
            const cType = (el.getAttribute('data-type') || 'info').toLowerCase();
            const paletteMap = {
                info: { border: '2563EB', fill: 'EFF6FF' },
                warning: { border: 'D97706', fill: 'FEF3C7' },
                success: { border: '16A34A', fill: 'F0FDF4' },
                tip: { border: 'DC2626', fill: 'FEF2F2' },
                danger: { border: 'DC2626', fill: 'FEF2F2' },
            };
            const colors = paletteMap[cType] || paletteMap.info;
            const innerBlocks = [];
            for (const child of el.childNodes) {
                innerBlocks.push(...collectBlockXml(child, listDepth));
            }
            if (innerBlocks.length === 0 || !innerBlocks[innerBlocks.length - 1].startsWith('<w:p')) {
                innerBlocks.push('<w:p/>');
            }
            return [
                `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="single" w:sz="24" w:space="0" w:color="${colors.border}"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tblBorders><w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${colors.fill}"/></w:tcPr>${innerBlocks.join('')}</w:tc></w:tr></w:tbl>`,
                '<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>',
            ];
        }
        if (tag === 'DIV' && hasClass(el, 'youtube-preview-card')) {
            const title = (el.getAttribute('data-title') || 'YouTube Video').trim();
            const src = (el.getAttribute('data-src') || '').trim();
            const rId = src ? registerExternalLink(src) : null;
            const labelRuns = buildDocxTextRun(`${title}${src && !rId ? ` (${src})` : ''}`, { bold: true });
            const linkRun = rId
                ? `<w:hyperlink r:id="${rId}" w:history="1">${buildDocxTextRun(src, { hyperlinkStyle: true })}</w:hyperlink>`
                : '';
            return [
                makeParagraph(linkRun ? `${labelRuns}<w:r><w:br/></w:r>${linkRun}` : labelRuns, '<w:pBdr><w:left w:val="single" w:sz="16" w:space="8" w:color="EF4444"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>'),
            ];
        }
        if (tag === 'DIV' && hasClass(el, 'notion-bookmark-container')) {
            const title = (el.getAttribute('data-title') || 'Web Bookmark').trim();
            const url = (el.getAttribute('data-url') || '').trim();
            const rId = url ? registerExternalLink(url) : null;
            const labelRuns = buildDocxTextRun(title, { bold: true });
            const linkRun = rId
                ? `<w:hyperlink r:id="${rId}" w:history="1">${buildDocxTextRun(url, { hyperlinkStyle: true })}</w:hyperlink>`
                : url
                    ? buildDocxTextRun(url, { color: '64748B' })
                    : '';
            return [
                makeParagraph(linkRun ? `${labelRuns}<w:r><w:br/></w:r>${linkRun}` : labelRuns, '<w:pBdr><w:left w:val="single" w:sz="16" w:space="8" w:color="6366F1"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>'),
            ];
        }
        if (tag === 'DETAILS') {
            const out = [];
            const summaryEl = findDirectChild(el, 'SUMMARY') || el.querySelector('summary');
            const summaryRuns = summaryEl
                ? renderInlineNodes(summaryEl.childNodes, { bold: true }, false)
                : '';
            if (summaryRuns) {
                out.push(makeParagraph(summaryRuns, '<w:pStyle w:val="Heading4"/>'));
            }
            for (const child of el.childNodes) {
                if (child === summaryEl)
                    continue;
                out.push(...collectBlockXml(child, listDepth));
            }
            return out;
        }
        if (/^H[1-6]$/.test(tag)) {
            const level = tag.slice(1);
            const runs = renderInlineNodes(el.childNodes, {}, false);
            return runs ? [makeParagraph(runs, `<w:pStyle w:val="Heading${level}"/>`)] : [];
        }
        if (tag === 'BLOCKQUOTE') {
            const out = [];
            let pendingInline = [];
            const flushInline = () => {
                if (pendingInline.length === 0)
                    return;
                const runs = renderInlineNodes(pendingInline, { italic: true, color: '475569' }, false);
                if (runs)
                    out.push(makeParagraph(runs, '<w:pStyle w:val="Quote"/>'));
                pendingInline = [];
            };
            for (const child of el.childNodes) {
                if (child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE) {
                    const ctag = (child.tagName || '').toUpperCase();
                    if (ctag === 'P' || ctag === 'DIV') {
                        flushInline();
                        const runs = renderInlineNodes(child.childNodes, { italic: true, color: '475569' }, false);
                        if (runs)
                            out.push(makeParagraph(runs, '<w:pStyle w:val="Quote"/>'));
                        continue;
                    }
                }
                pendingInline.push(child);
            }
            flushInline();
            return out;
        }
        if (tag === 'UL' || tag === 'OL') {
            const kind = tag === 'OL' ? 'ol' : 'ul';
            const numId = activeNumId ?? allocateListNumId(kind);
            const out = [];
            for (const child of el.childNodes) {
                if (child.nodeType !== node_html_parser_1.NodeType.ELEMENT_NODE)
                    continue;
                const li = child;
                if ((li.tagName || '').toUpperCase() !== 'LI')
                    continue;
                const nestedLists = collectDirectOrWrapperNestedLists(li);
                const skipSet = new Set(nestedLists);
                const isTask = li.getAttribute('data-type') === 'taskItem';
                const isChecked = li.getAttribute('data-checked') === 'true';
                const itemRuns = renderInlineNodes(li.childNodes, {}, false, skipSet);
                const clampedDepth = Math.max(0, Math.min(8, listDepth));
                if (isTask) {
                    const prefix = buildDocxTextRun(isChecked ? '[x] ' : '[ ] ', {
                        bold: true,
                        color: isChecked ? '16A34A' : '64748B',
                    });
                    const leftIndent = (clampedDepth + 1) * 360;
                    out.push(makeParagraph(`${prefix}${itemRuns}`, `<w:spacing w:after="60"/><w:ind w:left="${leftIndent}" w:hanging="300"/>`));
                }
                else if (itemRuns) {
                    out.push(makeParagraph(itemRuns, `<w:numPr><w:ilvl w:val="${clampedDepth}"/><w:numId w:val="${numId}"/></w:numPr><w:spacing w:after="60"/>`));
                }
                for (const sub of nestedLists) {
                    const subTag = (sub.tagName || '').toUpperCase();
                    const subKind = subTag === 'OL' ? 'ol' : 'ul';
                    const subNumId = subKind === kind ? numId : allocateListNumId(subKind);
                    out.push(...collectBlockXml(sub, clampedDepth + 1, subNumId));
                }
            }
            return out;
        }
        if (tag === 'TABLE') {
            const trs = el.querySelectorAll('tr');
            const parsedRows = [];
            let maxCols = 0;
            for (const tr of trs) {
                const cells = [];
                let allTh = true;
                for (const cell of getDirectChildren(tr)) {
                    const ctag = (cell.tagName || '').toUpperCase();
                    if (ctag !== 'TH' && ctag !== 'TD')
                        continue;
                    const isTh = ctag === 'TH';
                    if (!isTh)
                        allTh = false;
                    const cellBlocks = [];
                    let looseInline = [];
                    const flushLoose = () => {
                        if (looseInline.length === 0)
                            return;
                        const runs = renderInlineNodes(looseInline, isTh ? { bold: true } : {}, false);
                        if (runs)
                            cellBlocks.push(makeParagraph(runs, '<w:spacing w:after="40"/>'));
                        looseInline = [];
                    };
                    for (const child of cell.childNodes) {
                        if (child.nodeType === node_html_parser_1.NodeType.ELEMENT_NODE) {
                            const childTag = (child.tagName || '').toUpperCase();
                            if (childTag === 'P') {
                                flushLoose();
                                const runs = renderInlineNodes(child.childNodes, isTh ? { bold: true } : {}, false);
                                if (runs)
                                    cellBlocks.push(makeParagraph(runs, '<w:spacing w:after="40"/>'));
                                continue;
                            }
                        }
                        looseInline.push(child);
                    }
                    flushLoose();
                    if (cellBlocks.length === 0) {
                        cellBlocks.push('<w:p/>');
                    }
                    cells.push({ isTh, xmlBlocks: cellBlocks });
                }
                if (cells.length > 0) {
                    maxCols = Math.max(maxCols, cells.length);
                    parsedRows.push({ isHeader: allTh, cells });
                }
            }
            if (parsedRows.length === 0 || maxCols === 0)
                return [];
            const colWidth = Math.max(720, Math.floor(9360 / maxCols));
            const gridXml = Array.from({ length: maxCols }, () => `<w:gridCol w:w="${colWidth}"/>`).join('');
            const rowsXml = parsedRows
                .map((row) => {
                const trPr = row.isHeader ? '<w:trPr><w:tblHeader/></w:trPr>' : '';
                const tcs = [];
                for (let i = 0; i < maxCols; i++) {
                    const c = row.cells[i];
                    const shd = c?.isTh ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' : '';
                    const contentXml = c ? c.xmlBlocks.join('') : '<w:p/>';
                    tcs.push(`<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${shd}</w:tcPr>${contentXml}</w:tc>`);
                }
                return `<w:tr>${trPr}${tcs.join('')}</w:tr>`;
            })
                .join('');
            return [
                `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${gridXml}</w:tblGrid>${rowsXml}</w:tbl>`,
                '<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>',
            ];
        }
        if (tag === 'P') {
            const runs = renderInlineNodes(el.childNodes, {}, false);
            return runs ? [makeParagraph(runs)] : [];
        }
        if (tag === 'IMG') {
            const alt = (el.getAttribute('alt') || 'Image').trim();
            const src = sanitizeSafeUrl(el.getAttribute('src'), { allowRelative: false });
            const rId = src ? registerExternalLink(src) : null;
            return [
                makeParagraph(rId
                    ? `<w:hyperlink r:id="${rId}" w:history="1">${buildDocxTextRun(`[Image: ${alt}]`, { hyperlinkStyle: true })}</w:hyperlink>`
                    : buildDocxTextRun(`[Image: ${alt}]`, { italic: true, color: '64748B' })),
            ];
        }
        const out = [];
        for (const child of el.childNodes) {
            out.push(...collectBlockXml(child, listDepth, activeNumId));
        }
        return out;
    };
    const bodyBlocks = [];
    for (const child of root.childNodes) {
        bodyBlocks.push(...collectBlockXml(child, 0));
    }
    if (bodyBlocks.length === 0) {
        bodyBlocks.push('<w:p/>');
    }
    const docTitle = escapeXmlText(options?.title?.trim() || 'Lekha Document');
    const nowIso = new Date().toISOString();
    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;
    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${docTitle}</dc:title>
  <dc:creator>rn-lekha</dc:creator>
  <cp:lastModifiedBy>rn-lekha</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;
    const extRelsXml = externalRels
        .map((r) => `  <Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXmlText(r.target)}" TargetMode="External"/>`)
        .join('\n');
    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${extRelsXml ? `\n${extRelsXml}` : ''}
</Relationships>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="1E293B"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="120" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="280" w:after="120"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="34"/><w:szCs w:val="34"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading4">
    <w:name w:val="heading 4"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="1E293B"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading5">
    <w:name w:val="heading 5"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="140" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="334155"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading6">
    <w:name w:val="heading 6"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="120" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="475569"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Quote">
    <w:name w:val="Quote"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:pBdr><w:left w:val="single" w:sz="18" w:space="12" w:color="CBD5E1"/></w:pBdr>
      <w:spacing w:before="80" w:after="100"/>
      <w:ind w:left="360"/>
    </w:pPr>
    <w:rPr><w:i/><w:color w:val="475569"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="CodeBlock">
    <w:name w:val="Code Block"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:pBdr>
        <w:top w:val="single" w:sz="4" w:space="6" w:color="E2E8F0"/>
        <w:left w:val="single" w:sz="4" w:space="8" w:color="E2E8F0"/>
        <w:bottom w:val="single" w:sz="4" w:space="6" w:color="E2E8F0"/>
        <w:right w:val="single" w:sz="4" w:space="8" w:color="E2E8F0"/>
      </w:pBdr>
      <w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>
      <w:spacing w:before="80" w:after="120" w:line="240" w:lineRule="auto"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>
      <w:color w:val="1E293B"/>
      <w:sz w:val="19"/>
    </w:rPr>
  </w:style>
  <w:style w:type="character" w:styleId="Hyperlink">
    <w:name w:val="Hyperlink"/>
    <w:rPr>
      <w:color w:val="2563EB"/>
      <w:u w:val="single"/>
    </w:rPr>
  </w:style>
  <w:style w:type="character" w:styleId="InlineCode">
    <w:name w:val="Inline Code"/>
    <w:rPr>
      <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>
      <w:color w:val="B91C1C"/>
      <w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>
    </w:rPr>
  </w:style>
</w:styles>`;
    const bulletChars = ['•', 'o', '▪'];
    const bulletLvls = Array.from({ length: 9 }, (_, lvl) => {
        const left = (lvl + 1) * 540;
        const glyph = bulletChars[lvl % bulletChars.length];
        const font = lvl % 3 === 0 ? 'Symbol' : lvl % 3 === 1 ? 'Courier New' : 'Wingdings';
        return `    <w:lvl w:ilvl="${lvl}">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="${escapeXmlText(glyph)}"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="${left}" w:hanging="300"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:hint="default"/></w:rPr>
    </w:lvl>`;
    }).join('\n');
    const orderedLvls = Array.from({ length: 9 }, (_, lvl) => {
        const left = (lvl + 1) * 540;
        const fmt = lvl % 3 === 0 ? 'decimal' : lvl % 3 === 1 ? 'lowerLetter' : 'lowerRoman';
        return `    <w:lvl w:ilvl="${lvl}">
      <w:start w:val="1"/>
      <w:numFmt w:val="${fmt}"/>
      <w:lvlText w:val="%${lvl + 1}."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="${left}" w:hanging="300"/></w:pPr>
    </w:lvl>`;
    }).join('\n');
    const numXmlEntries = listDefinitions
        .map((def) => `  <w:num w:numId="${def.numId}">
    <w:abstractNumId w:val="${def.kind === 'ul' ? 1 : 2}"/>
    <w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>
  </w:num>`)
        .join('\n');
    const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:multiLevelType w:val="hybridMultilevel"/>
${bulletLvls}
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:multiLevelType w:val="hybridMultilevel"/>
${orderedLvls}
  </w:abstractNum>${numXmlEntries ? `\n${numXmlEntries}` : ''}
</w:numbering>`;
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyBlocks.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
    // Ensure Hermes compatibility where global Node Buffer is absent
    jszip_1.default.support.nodebuffer = typeof Buffer !== 'undefined';
    const zip = new jszip_1.default();
    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', rootRelsXml);
    zip.file('docProps/core.xml', coreXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    zip.file('word/styles.xml', stylesXml);
    zip.file('word/numbering.xml', numberingXml);
    zip.file('word/document.xml', documentXml);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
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
    .lekha-frontmatter { display: none; }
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
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 12px 0;
    }
    th, td {
      border: 1px solid ${border};
      padding: 8px 10px;
      text-align: left;
    }
    th { background: ${cardBg}; font-weight: 700; }
    .notion-callout {
      display: flex;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 10px;
      background: ${cardBg};
      border: 1px solid ${border};
      margin: 12px 0;
    }
    .notion-callout.info {
      background: ${dark ? '#1e1b4b' : '#eff6ff'};
      border-color: ${dark ? '#3730a3' : '#bfdbfe'};
      color: ${dark ? '#e0e7ff' : '#1e3a8a'};
    }
    .notion-callout.tip {
      background: ${dark ? '#052e16' : '#ecfdf5'};
      border-color: ${dark ? '#166534' : '#a7f3d0'};
      color: ${dark ? '#bbf7d0' : '#065f46'};
    }
    .notion-callout.warning {
      background: ${dark ? '#422006' : '#fffbeb'};
      border-color: ${dark ? '#854d0e' : '#fde68a'};
      color: ${dark ? '#fef08a' : '#92400e'};
    }
    .notion-callout.caution {
      background: ${dark ? '#450a0a' : '#fef2f2'};
      border-color: ${dark ? '#991b1b' : '#fecaca'};
      color: ${dark ? '#fecaca' : '#991b1b'};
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
    for (const unwanted of container.querySelectorAll('.notion-callout-badge, .block-close-btn, .code-block-header')) {
        unwanted.remove();
    }
    const inner = sanitizeLekhaHtml(container.innerHTML);
    return {
        html: inner || '<p></p>',
        title,
    };
}
// ---------------------------------------------------------------------------
// Document Package Creation, Smart Format Recommendation & Importers
// ---------------------------------------------------------------------------
function isValidTipTapDoc(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj))
        return false;
    const doc = obj;
    if (doc.type !== 'doc' || !Array.isArray(doc.content))
        return false;
    return doc.content.every((node) => node && typeof node === 'object' && !Array.isArray(node) && typeof node.type === 'string');
}
function isRecognizedJsonDocument(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj))
        return false;
    const rec = obj;
    if (isValidTipTapDoc(rec))
        return true;
    if (rec.format === 'rn-lekha' && rec.content && typeof rec.content === 'object')
        return true;
    if (typeof rec.html === 'string')
        return true;
    if (typeof rec.markdown === 'string')
        return true;
    if (typeof rec.text === 'string')
        return true;
    return false;
}
function renderTipTapMarks(textHtml, marks) {
    let out = textHtml;
    for (const mark of marks) {
        if (!mark || typeof mark !== 'object')
            continue;
        switch (mark.type) {
            case 'bold':
                out = `<strong>${out}</strong>`;
                break;
            case 'italic':
                out = `<em>${out}</em>`;
                break;
            case 'underline':
                out = `<u>${out}</u>`;
                break;
            case 'strike':
                out = `<s>${out}</s>`;
                break;
            case 'code':
                out = `<code>${out}</code>`;
                break;
            case 'highlight':
                out = `<mark>${out}</mark>`;
                break;
            case 'link': {
                const href = sanitizeSafeUrl(mark.attrs?.href, { allowRelative: true });
                if (href) {
                    out = `<a href="${escapeAttr(href)}">${out}</a>`;
                }
                break;
            }
            default:
                break;
        }
    }
    return out;
}
function tiptapNodeToHtml(node) {
    if (!node || typeof node !== 'object')
        return '';
    const type = String(node.type || '');
    const attrs = node.attrs && typeof node.attrs === 'object' ? node.attrs : {};
    const children = Array.isArray(node.content) ? node.content.map(tiptapNodeToHtml).join('') : '';
    switch (type) {
        case 'doc':
            return children || '<p></p>';
        case 'text': {
            const rawText = typeof node.text === 'string' ? escapeHtml(node.text) : '';
            return Array.isArray(node.marks) ? renderTipTapMarks(rawText, node.marks) : rawText;
        }
        case 'hardBreak':
            return '<br>';
        case 'horizontalRule':
            return '<hr>';
        case 'paragraph':
            return `<p>${children}</p>`;
        case 'heading': {
            const lvl = Math.max(1, Math.min(6, Number(attrs.level) || 1));
            return `<h${lvl}>${children}</h${lvl}>`;
        }
        case 'bulletList':
            return `<ul>${children}</ul>`;
        case 'orderedList': {
            const start = Number(attrs.start);
            const startAttr = Number.isFinite(start) && start > 1 ? ` start="${Math.floor(start)}"` : '';
            return `<ol${startAttr}>${children}</ol>`;
        }
        case 'listItem':
            return `<li>${children}</li>`;
        case 'taskList':
            return `<ul data-type="taskList">${children}</ul>`;
        case 'taskItem': {
            const checked = Boolean(attrs.checked);
            return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div>${children || '<p></p>'}</div></li>`;
        }
        case 'blockquote':
            return `<blockquote>${children || '<p></p>'}</blockquote>`;
        case 'codeBlock': {
            const lang = typeof attrs.language === 'string' ? attrs.language.trim() : '';
            const rawCode = Array.isArray(node.content)
                ? node.content.map((c) => (typeof c?.text === 'string' ? c.text : '')).join('')
                : '';
            return `<pre><code${lang ? ` class="language-${escapeAttr(lang)}"` : ''}>${escapeHtml(rawCode)}</code></pre>`;
        }
        case 'table':
            return `<table><tbody>${children}</tbody></table>`;
        case 'tableRow':
            return `<tr>${children}</tr>`;
        case 'tableHeader':
            return `<th>${children}</th>`;
        case 'tableCell':
            return `<td>${children}</td>`;
        case 'callout': {
            const cType = typeof attrs.type === 'string' ? attrs.type : 'info';
            return `<div class="notion-callout ${escapeAttr(cType)}" data-type="${escapeAttr(cType)}">${children || '<p></p>'}</div>`;
        }
        case 'details':
        case 'toggle': {
            const summary = typeof attrs.summary === 'string' ? attrs.summary : 'Toggle Section';
            return `<details class="notion-toggle" open="true"><summary class="notion-toggle-summary"><span class="notion-toggle-title">${escapeHtml(summary)}</span></summary><div class="notion-toggle-content">${children || '<p></p>'}</div></details>`;
        }
        case 'mention': {
            const id = String(attrs.id || attrs.label || '').trim();
            const label = String(attrs.label || attrs.id || '').trim();
            return label ? renderMentionHtml(id || label, label) : '';
        }
        case 'wikiLink':
        case 'wikilink': {
            const title = String(attrs.title || attrs.label || '').trim();
            const pageId = String(attrs.pageId || '').trim();
            return title || pageId ? renderWikiLinkHtml(title || pageId, pageId) : '';
        }
        case 'youtube': {
            const src = String(attrs.src || '').trim();
            return renderYoutubeCardHtml(src, attrs.title);
        }
        case 'bookmark': {
            const url = String(attrs.url || '').trim();
            return renderBookmarkCardHtml(url, attrs.title);
        }
        case 'image': {
            const src = sanitizeSafeUrl(attrs.src, { allowRelative: true, allowDataImage: true });
            if (!src)
                return '';
            const alt = typeof attrs.alt === 'string' ? attrs.alt : '';
            return `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" />`;
        }
        default:
            return children;
    }
}
function tiptapJsonToHtml(doc) {
    const raw = tiptapNodeToHtml(doc);
    return sanitizeLekhaHtml(raw) || '<p></p>';
}
function suggestExportFormat(html, tiptapJson) {
    const raw = (html || '').trim();
    if (!raw || raw === '<p></p>')
        return 'markdown';
    if (/<(h[1-6]|pre|blockquote|details|table|ul|ol|strong|em|u|del|s|a)[\s>]/i.test(raw) ||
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
    if (params.format === 'pdf' || params.format === 'docx') {
        throw new Error('Use buildExportPayloadAsync for PDF and DOCX export.');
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
    if (params.format !== 'pdf' && params.format !== 'docx') {
        return buildExportPayload(params);
    }
    const html = params.html || '<p></p>';
    const markdown = htmlToMarkdown(html);
    const text = params.text !== undefined ? params.text : htmlToPlainText(html);
    const title = params.title?.trim() || undefined;
    const meta = exports.EXPORT_FORMAT_META[params.format];
    const binaryContent = await (params.format === 'docx' ? htmlToDocxBytes : htmlToPdfBytes)(html, {
        title,
    });
    const base64 = uint8ToBase64(binaryContent);
    return {
        format: params.format,
        filename: getExportFilename(params.format, title),
        mimeType: meta.mimeType,
        content: `data:${meta.mimeType};base64,${base64}`,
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
    const trimmed = (raw || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed)
        return 'text';
    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (isRecognizedJsonDocument(parsed)) {
                return 'json';
            }
        }
        catch (_) { }
    }
    if (/^<!doctype\s+html/i.test(trimmed) ||
        /<(html|body|p|div|h[1-6]|ul|ol|li|blockquote|pre|details|table|span)[\s>]/i.test(trimmed)) {
        return 'html';
    }
    if (hasValidYamlFrontMatter(trimmed) ||
        /^---\s*$/m.test(trimmed) ||
        /^#{1,6}\s+\S/m.test(trimmed) ||
        /^(?:[-*+]\s+\[[ xX]\](?:\s|$)|[-*+]\s+\S|\d+\.\s+\S|>\s)/m.test(trimmed) ||
        /^(?:```|~~~)/m.test(trimmed) ||
        /\*\*[^*]+\*\*|~~[^~]+~~|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\)/.test(trimmed)) {
        return 'markdown';
    }
    return 'text';
}
function parseImportedDocument(input, format = 'auto', options) {
    if (input && typeof input === 'object' && !(input instanceof ArrayBuffer) && !(input instanceof Uint8Array)) {
        if (isValidTipTapDoc(input)) {
            return {
                format: 'json',
                html: tiptapJsonToHtml(input),
                tiptapJson: input,
            };
        }
        if (input.format === 'rn-lekha' && input.content && typeof input.content === 'object') {
            const validTipTap = isValidTipTapDoc(input.content.tiptapJson)
                ? input.content.tiptapJson
                : undefined;
            const html = typeof input.content.html === 'string' && input.content.html.trim()
                ? extractHtmlBody(input.content.html).html
                : typeof input.content.markdown === 'string'
                    ? markdownToHtml(input.content.markdown, options)
                    : typeof input.content.text === 'string'
                        ? plainTextToHtml(input.content.text)
                        : validTipTap
                            ? tiptapJsonToHtml(validTipTap)
                            : '<p></p>';
            return {
                format: 'json',
                html,
                tiptapJson: validTipTap,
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
        if (format === 'auto') {
            return {
                format: 'text',
                html: plainTextToHtml(JSON.stringify(input)),
            };
        }
        throw new Error('Unsupported JSON document structure.');
    }
    if (format === 'docx') {
        throw new Error('Use parseImportedDocumentAsync for DOCX binary import.');
    }
    const raw = typeof input === 'string' ? input.replace(/^\uFEFF/, '') : '';
    const resolvedFormat = format === 'auto' ? detectDocumentFormat(raw) : format;
    switch (resolvedFormat) {
        case 'json': {
            try {
                const parsed = JSON.parse(raw);
                return parseImportedDocument(parsed, format === 'auto' ? 'auto' : 'json', options);
            }
            catch (err) {
                if (format === 'auto') {
                    return {
                        format: 'text',
                        html: plainTextToHtml(raw),
                    };
                }
                throw err;
            }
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
        if (isUnsupportedBinaryContent(bytes)) {
            throw new Error('Unsupported binary file. Please select a .docx, .md, .html, .json, or .txt file.');
        }
        const decodedText = uint8ToUtf8Clean(bytes);
        return parseImportedDocument(decodedText, format === 'auto' ? 'auto' : format, options);
    }
    return parseImportedDocument(input, format, options);
}
