import { getLanguageSelectOptionsHtml, resolveLanguageId } from './syntaxHighlighter';
/**
 * High-performance, zero-dependency HTML <-> Markdown serializer for rn-lekha
 */

export function htmlToMarkdown(html: string): string {
  if (!html) return '';

  let md = html;

  // Clean empty tags or unneeded spaces
  md = md.replace(/&nbsp;/g, ' ');

  // Horizontal Rule
  md = md.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');

  // Headings
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n');
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n');
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n');
  md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n\n#### $1\n\n');
  md = md.replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, '\n\n##### $1\n\n');
  md = md.replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, '\n\n###### $1\n\n');

  // Task lists
  md = md.replace(/<li[^>]*class="[^"]*task-item[^"]*"[^>]*>[\s\S]*?<input[^>]*checked[^>]*>[\s\S]*?<span[^>]*class="task-text"[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/li>/gi, '- [x] $1\n');
  md = md.replace(/<li[^>]*class="[^"]*task-item[^"]*"[^>]*>[\s\S]*?<input[^>]*>[\s\S]*?<span[^>]*class="task-text"[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/li>/gi, '- [ ] $1\n');
  md = md.replace(/<ul[^>]*class="task-list"[^>]*>([\s\S]*?)<\/ul>/gi, '\n\n$1\n\n');

  // Blockquotes
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_match, content) => {
    const cleanContent = content.replace(/<p[^>]*>/gi, '').replace(/<\/p>/gi, '\n');
    const lines = cleanContent.trim().split(/\n|<br\s*\/?>/gi);
    return '\n\n' + lines.map((l: string) => `> ${l.trim()}`).join('\n') + '\n\n';
  });

  // Structured Code blocks with header
  md = md.replace(/<div class="code-block-wrapper"[^>]*data-lang="([^"]*)"[^>]*>[\s\S]*?<pre><code>([\s\S]*?)<\/code><\/pre>[\s\S]*?<\/div>/gi, (_m, lang, code) => {
    return '\n\n```' + (lang || '') + '\n' + code.trim() + '\n```\n\n';
  });

  // Standard Code blocks
  md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, '\n\n```\n$1\n```\n\n');
  md = md.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, '\n\n```\n$1\n```\n\n');
  md = md.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');

  // Unordered Lists
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_match, list) => {
    return (
      '\n\n' +
      list
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
        .replace(/<[^>]+>/g, '')
        .trim() +
      '\n\n'
    );
  });

  // Ordered Lists
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_match, list) => {
    let index = 1;
    const items: string[] = [];
    const regex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    let m;
    while ((m = regex.exec(list)) !== null) {
      items.push(`${index++}. ${m[1].trim()}`);
    }
    return '\n\n' + items.join('\n') + '\n\n';
  });

  // Images: ![alt](url)
  md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '![$2]($1)');
  md = md.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']+)["'][^>]*>/gi, '![$1]($2)');
  md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*>/gi, '![]($1)');

  // Links: [text](url)
  md = md.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');

  // Bold & Italic & Strikethrough
  md = md.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  md = md.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  md = md.replace(/<(strike|s|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~');
  md = md.replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, '<u>$1</u>');

  // Paragraphs, divs & line breaks
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n');
  md = md.replace(/<div[^>]*>([\s\S]*?)<\/div>/gi, '\n$1');
  md = md.replace(/<br\s*\/?>/gi, '\n');

  // Strip remaining HTML tags
  md = md.replace(/<[^>]+>/g, '');

  // HTML entity decode
  md = md
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // Normalize excessive newlines
  md = md.replace(/\n{3,}/g, '\n\n').trim();

  return md;
}

export function markdownToHtml(markdown: string): string {
  if (!markdown) return '';

  const lines = markdown.split(/\r?\n/);
  let html = '';
  let inCodeBlock = false;
  let codeLang = '';
  let codeBuffer: string[] = [];
  let inUl = false;
  let inOl = false;
  let inTaskList = false;

  const closeLists = () => {
    if (inUl) {
      html += '</ul>';
      inUl = false;
    }
    if (inOl) {
      html += '</ol>';
      inOl = false;
    }
    if (inTaskList) {
      html += '</ul>';
      inTaskList = false;
    }
  };

  const parseInline = (text: string): string => {
    let t = text;
    // Images: ![alt](url)
    t = t.replace(/!\[(.*?)\]\((.*?)\)/g, '<img src="$2" alt="$1" style="max-width:100%; border-radius:8px; margin:8px 0;" />');
    // Links: [text](url)
    t = t.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // Bold: **text**
    t = t.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    // Italic: *text*
    t = t.replace(/\*(.*?)\*/g, '<em>$1</em>');
    // Strikethrough: ~~text~~
    t = t.replace(/~~(.*?)~~/g, '<s>$1</s>');
    // Underline: <u>text</u>
    t = t.replace(/<u>(.*?)<\/u>/g, '<u>$1</u>');
    // Inline code: `text`
    t = t.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
    return t;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Code block toggle
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        closeLists();
        const displayLang = (codeLang || 'CODE').toUpperCase();
        html += `<div class="code-block-wrapper" data-lang="${codeLang}"><div class="code-block-header"><span class="code-lang">${displayLang}</span><button class="copy-btn" onclick="copyCode(this)" type="button">Copy</button></div><pre><code>${codeBuffer.join('\n')}</code></pre></div>`;
        codeBuffer = [];
        codeLang = '';
        inCodeBlock = false;
      } else {
        closeLists();
        codeLang = trimmed.substring(3).trim();
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(rawLine);
      continue;
    }

    // Empty line
    if (!trimmed) {
      closeLists();
      continue;
    }

    // Horizontal Rule (---, ***, ___)
    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      closeLists();
      html += '<hr/>';
      continue;
    }

    // Task List item: - [ ] or - [x]
    const taskMatch = trimmed.match(/^-\s*\[([ xX])\]\s+(.*)/);
    if (taskMatch) {
      if (inUl || inOl) {
        closeLists();
      }
      if (!inTaskList) {
        html += '<ul class="task-list">';
        inTaskList = true;
      }
      const isChecked = taskMatch[1].toLowerCase() === 'x';
      html += `<li class="task-item${isChecked ? ' checked' : ''}"><input type="checkbox" class="task-checkbox"${isChecked ? ' checked' : ''} contenteditable="false" /><span class="task-text">${parseInline(taskMatch[2])}</span></li>`;
      continue;
    }

    // Headings
    if (trimmed.startsWith('###### ')) {
      closeLists();
      html += `<h6>${parseInline(trimmed.substring(7))}</h6>`;
      continue;
    }
    if (trimmed.startsWith('##### ')) {
      closeLists();
      html += `<h5>${parseInline(trimmed.substring(6))}</h5>`;
      continue;
    }
    if (trimmed.startsWith('#### ')) {
      closeLists();
      html += `<h4>${parseInline(trimmed.substring(5))}</h4>`;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      closeLists();
      html += `<h3>${parseInline(trimmed.substring(4))}</h3>`;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      closeLists();
      html += `<h2>${parseInline(trimmed.substring(3))}</h2>`;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      closeLists();
      html += `<h1>${parseInline(trimmed.substring(2))}</h1>`;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      closeLists();
      html += `<blockquote>${parseInline(trimmed.substring(2))}</blockquote>`;
      continue;
    }

    // Unordered list
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      if (inOl || inTaskList) {
        closeLists();
      }
      if (!inUl) {
        html += '<ul>';
        inUl = true;
      }
      html += `<li>${parseInline(trimmed.substring(2))}</li>`;
      continue;
    }

    // Ordered list
    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (olMatch) {
      if (inUl || inTaskList) {
        closeLists();
      }
      if (!inOl) {
        html += '<ol>';
        inOl = true;
      }
      html += `<li>${parseInline(olMatch[2])}</li>`;
      continue;
    }

    // Normal paragraph
    closeLists();
    html += `<p>${parseInline(trimmed)}</p>`;
  }

  if (inCodeBlock) {
    const displayLang = (codeLang || 'CODE').toUpperCase();
    html += `<div class="code-block-wrapper" data-lang="${codeLang}"><div class="code-block-header"><span class="code-lang">${displayLang}</span><button class="copy-btn" onclick="copyCode(this)" type="button">Copy</button></div><pre><code>${codeBuffer.join('\n')}</code></pre></div>`;
  }
  closeLists();

  return html;
}
