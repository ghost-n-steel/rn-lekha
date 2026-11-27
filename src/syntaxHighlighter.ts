export interface SupportedLanguage {
  id: string;
  label: string;
  aliases: string[];
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { id: 'javascript', label: 'JavaScript', aliases: ['js'] },
  { id: 'typescript', label: 'TypeScript', aliases: ['ts'] },
  { id: 'python', label: 'Python', aliases: ['py'] },
  { id: 'html', label: 'HTML / XML', aliases: ['xml', 'markup'] },
  { id: 'css', label: 'CSS', aliases: [] },
  { id: 'json', label: 'JSON', aliases: [] },
  { id: 'java', label: 'Java', aliases: [] },
  { id: 'c', label: 'C', aliases: [] },
  { id: 'cpp', label: 'C++', aliases: ['c++'] },
  { id: 'csharp', label: 'C#', aliases: ['cs', 'c#'] },
  { id: 'sql', label: 'SQL', aliases: [] },
  { id: 'bash', label: 'Bash / Shell', aliases: ['sh', 'shell', 'zsh'] },
  { id: 'markdown', label: 'Markdown', aliases: ['md'] },
  { id: 'go', label: 'Go', aliases: ['golang'] },
  { id: 'rust', label: 'Rust', aliases: ['rs'] },
  { id: 'php', label: 'PHP', aliases: [] },
];

export function resolveLanguageId(lang?: string): string {
  if (!lang) return 'javascript';
  const clean = lang.toLowerCase().trim();
  for (const item of SUPPORTED_LANGUAGES) {
    if (item.id === clean || item.aliases.includes(clean)) {
      return item.id;
    }
  }
  return clean || 'javascript';
}

export function getLanguageSelectOptionsHtml(selectedLang?: string): string {
  const active = resolveLanguageId(selectedLang);
  return SUPPORTED_LANGUAGES.map((l) => {
    const isSel = l.id === active ? ' selected' : '';
    return '<option value="' + l.id + '"' + isSel + '>' + l.label + '</option>';
  }).join('');
}

export function generateSyntaxHighlighterCss(isDark: boolean): string {
  const commentColor = isDark ? '#71717a' : '#94a3b8';
  const punctColor = isDark ? '#a1a1aa' : '#64748b';
  const propColor = isDark ? '#fbbf24' : '#d97706';
  const strColor = isDark ? '#34d399' : '#059669';
  const opColor = isDark ? '#22d3ee' : '#0891b2';
  const kwColor = isDark ? '#c084fc' : '#7c3aed';
  const fnColor = isDark ? '#60a5fa' : '#2563eb';
  const tagColor = isDark ? '#f43f5e' : '#e11d48';

  return [
    '/* Syntax Highlighting Tokens */',
    '.token.comment { color: ' + commentColor + '; font-style: italic; }',
    '.token.punctuation { color: ' + punctColor + '; }',
    '.token.property, .token.boolean, .token.number { color: ' + propColor + '; }',
    '.token.string { color: ' + strColor + '; }',
    '.token.operator { color: ' + opColor + '; }',
    '.token.keyword { color: ' + kwColor + '; font-weight: 600; }',
    '.token.function { color: ' + fnColor + '; }',
    '.token.tag { color: ' + tagColor + '; font-weight: 600; }',
    '.token.attr-name { color: ' + propColor + '; }',
    '.token.attr-value { color: ' + strColor + '; }',
    '.token.type { color: ' + fnColor + '; font-weight: 600; }',
  ].join('\n');
}

export function generateSyntaxHighlighterScript(): string {
  return `
    var LANG_RULES = {
      javascript: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/, /\x60(?:\\x60\\x60|\\\\.|[^\x60\\\\])*\x60/],
        keyword: /\\b(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|null|of|return|set|static|super|switch|this|throw|try|typeof|undefined|var|void|while|with|yield)\\b/,
        boolean: /\\b(?:true|false)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b/i,
        function: /\\b[a-zA-Z_$][\\w$]*(?=\\s*\\()/i,
        operator: /=>|===|!==|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||\\?|:|[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      typescript: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/, /\x60(?:\\x60\\x60|\\\\.|[^\x60\\\\])*\x60/],
        keyword: /\\b(?:any|as|async|await|boolean|break|case|catch|class|const|continue|declare|default|delete|do|else|enum|export|extends|finally|for|from|function|get|if|implements|import|in|infer|instanceof|interface|is|keyof|let|module|namespace|never|new|null|number|of|package|private|protected|public|readonly|return|set|static|string|super|switch|symbol|this|throw|try|type|typeof|undefined|unknown|var|void|while|with|yield)\\b/,
        boolean: /\\b(?:true|false)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b/i,
        function: /\\b[a-zA-Z_$][\\w$]*(?=\\s*\\()/i,
        operator: /=>|===|!==|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||\\?|:|[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      python: {
        comment: [/#.*/, /"""[\\s\\S]*?"""/, /'''[\\s\\S]*?'''/],
        string: [/f?"(?:\\\\.|[^"\\\\])*"/, /f?'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\\b/,
        boolean: /\\b(?:True|False|None)\\b/,
        number: /\\b0[xob][\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /\\/\\/|\\*\\*|==|!=|<=|>=|\\+=|-=|\\*=|\\/=|%=|&=|\\|=|\\^=|>>|<<|[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;():.]/
      },
      html: {
        comment: [/<!--[\\s\\S]*?-->/],
        tag: /<\\/?[a-zA-Z0-9\\-]+(?:\\s|>|\\/)/,
        string: [/"[^"]*"/, /'[^']*'/],
        keyword: /\\b(?:doctype|html|head|body|div|span|p|a|h1|h2|h3|h4|h5|h6|ul|ol|li|table|tr|td|th|button|input|form|select|option|img|script|style)\\b/i,
        punctuation: /[<\\/>=]/
      },
      css: {
        comment: [/\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /@(import|media|keyframes|charset|font-face|supports)\\b/,
        property: /\\b[a-z\\-]+(?=\\s*:)/i,
        number: /\\b\\d+(?:\\.\\d+)?(px|rem|em|%|vh|vw|s|ms|deg|pt)?\\b/i,
        punctuation: /[{}[\\],;:()]/
      },
      json: {
        string: [/"(?:\\\\.|[^"\\\\])*"/],
        number: /\\b-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b/i,
        boolean: /\\b(?:true|false|null)\\b/,
        punctuation: /[{}[\\],:]/
      },
      java: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|final|finally|float|for|goto|if|implements|import|instanceof|int|interface|long|native|new|package|private|protected|public|return|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|try|void|volatile|while)\\b/,
        boolean: /\\b(?:true|false|null)\\b/,
        number: /\\b\\d+(?:\\.\\d+)?[fFdDlL]?\\b/i,
        function: /\\b[a-zA-Z_$][\\w$]*(?=\\s*\\()/i,
        operator: /==|!=|<=|>=|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      c: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|inline|int|long|register|restrict|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?[uUlL]?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /->|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      cpp: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:alignas|alignof|auto|bool|break|case|catch|char|char16_t|char32_t|class|const|constexpr|continue|decltype|default|delete|do|double|else|enum|explicit|export|extern|false|float|for|friend|goto|if|inline|int|long|mutable|namespace|new|noexcept|nullptr|operator|private|protected|public|register|return|short|signed|sizeof|static|struct|switch|template|this|thread_local|throw|true|try|typedef|typename|union|unsigned|using|virtual|void|volatile|while)\\b/,
        boolean: /\\b(?:true|false|nullptr)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?[uUlLfF]?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /::|->|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      csharp: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/@"[^"]*"/, /"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:abstract|as|async|await|base|bool|break|byte|case|catch|char|checked|class|const|continue|decimal|default|delegate|do|double|else|enum|event|explicit|extern|false|finally|fixed|float|for|foreach|goto|if|implicit|in|int|interface|internal|is|lock|long|namespace|new|null|object|operator|out|override|params|private|protected|public|readonly|ref|return|sbyte|sealed|short|sizeof|stackalloc|static|string|struct|switch|this|throw|true|try|typeof|uint|ulong|unchecked|unsafe|ushort|using|virtual|void|volatile|while|yield)\\b/,
        boolean: /\\b(?:true|false|null)\\b/,
        number: /\\b\\d+(?:\\.\\d+)?[fFdDmMlL]?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /=>|\\?\\?|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      sql: {
        comment: [/--.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/'(?:''|[^'])*'/, /"(?:\\\\.|[^"\\\\])*"/],
        keyword: /\\b(?:SELECT|FROM|WHERE|INSERT|INTO|UPDATE|DELETE|JOIN|LEFT|RIGHT|INNER|OUTER|GROUP|BY|ORDER|HAVING|CREATE|TABLE|ALTER|DROP|INDEX|VIEW|UNION|ALL|AS|DISTINCT|LIMIT|OFFSET|SET|VALUES|AND|OR|NOT|IN|BETWEEN|LIKE|IS|NULL|CASE|WHEN|THEN|ELSE|END|EXISTS)\\b/i,
        number: /\\b\\d+(?:\\.\\d+)?\\b/,
        operator: /!=|<>|<=|>=|==|[+\\-*\\/%<>=]/,
        punctuation: /[(),;.]/
      },
      bash: {
        comment: [/#.*/],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'[^']*'/],
        keyword: /\\b(?:case|do|done|elif|else|esac|fi|for|function|if|in|select|then|until|while)\\b/,
        boolean: /\\b(?:true|false)\\b/,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\(\\))/i,
        operator: /&&|\\|\\||;;|>>|<<|>&|[|&;><]/,
        punctuation: /[{}[\\],().]/
      },
      markdown: {
        comment: [/<!--[\\s\\S]*?-->/],
        keyword: /^#{1,6}\\s.*$/m,
        string: [/\\*\\*[^*]+\\*\\*/, /\\*[^*]+\\*/, /~~[^~]+~~/],
        operator: /^>\\s.*$/m,
        punctuation: /[\\[\\]()#*\x60~]/
      },
      go: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /\x60[^\x60]*\x60/],
        keyword: /\\b(?:break|case|chan|const|continue|default|defer|else|fallthrough|for|func|go|goto|if|import|interface|map|package|range|return|select|struct|switch|type|var)\\b/,
        boolean: /\\b(?:true|false|nil|iota)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /:=|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||<-|[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      rust: {
        comment: [/\\/\\/.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /r#"[\\s\\S]*?"#/],
        keyword: /\\b(?:as|async|await|break|const|continue|crate|dyn|else|enum|extern|false|fn|for|if|impl|in|let|loop|match|mod|move|mut|pub|ref|return|self|Self|static|struct|super|trait|true|type|unsafe|use|where|while)\\b/,
        boolean: /\\b(?:true|false)\\b/,
        number: /\\b0x[\\da-f]+\\b|\\b\\d+(?:\\.\\d+)?(?:u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64)?\\b/i,
        function: /\\b[a-zA-Z_]\\w*(?=\\s*\\()/i,
        operator: /->|=>|==|!=|<=|>=|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!]/,
        punctuation: /[{}[\\],;().]/
      },
      php: {
        comment: [/\\/\\/.*/, /#.*/, /\\/\\*[\\s\\S]*?\\*\\//],
        string: [/"(?:\\\\.|[^"\\\\])*"/, /'(?:\\\\.|[^'\\\\])*'/],
        keyword: /\\b(?:abstract|and|array|as|break|callable|case|catch|class|clone|const|continue|declare|default|die|do|echo|else|elseif|empty|enddeclare|endfor|endforeach|endif|endswitch|endwhile|eval|exit|extends|final|finally|for|foreach|function|global|goto|if|implements|include|include_once|instanceof|insteadof|interface|isset|list|namespace|new|or|print|private|protected|public|require|require_once|return|static|switch|throw|trait|try|unset|use|var|while|xor|yield)\\b/i,
        boolean: /\\b(?:true|false|null)\\b/i,
        number: /\\b\\d+(?:\\.\\d+)?\\b/,
        function: /\\b[a-zA-Z_\\x7f-\\xff][a-zA-Z0-9_\\x7f-\\xff]*(?=\\s*\\()/i,
        operator: /===|!==|==|!=|<=|>=|<=>|\\+\\+|--|&&|\\|\\||[+\\-*\\/%&|^~<>=!.]/,
        punctuation: /[{}[\\],;().]/
      }
    };

    var LANG_ALIASES = {
      js: 'javascript',
      ts: 'typescript',
      py: 'python',
      xml: 'html',
      markup: 'html',
      'c++': 'cpp',
      cs: 'csharp',
      'c#': 'csharp',
      sh: 'bash',
      shell: 'bash',
      zsh: 'bash',
      md: 'markdown',
      rs: 'rust',
      golang: 'go'
    };

    function escapeHtmlTokens(str) {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    window.highlightCodeText = function(code, lang) {
      var targetLang = (lang || 'javascript').toLowerCase();
      if (LANG_ALIASES[targetLang]) {
        targetLang = LANG_ALIASES[targetLang];
      }
      var rules = LANG_RULES[targetLang] || LANG_RULES['javascript'];
      if (!code) return '';

      var tokens = [];
      var text = code;
      var cursor = 0;

      while (cursor < text.length) {
        var earliestMatch = null;
        var matchedType = null;
        var earliestIndex = Infinity;

        for (var type in rules) {
          var patterns = Array.isArray(rules[type]) ? rules[type] : [rules[type]];
          for (var p = 0; p < patterns.length; p++) {
            var rx = new RegExp(patterns[p].source, patterns[p].flags.includes('i') ? 'i' : '');
            var subStr = text.slice(cursor);
            var match = rx.exec(subStr);
            if (match && match.index < earliestIndex) {
              earliestIndex = match.index;
              earliestMatch = match[0];
              matchedType = type;
              if (earliestIndex === 0) break;
            }
          }
          if (earliestIndex === 0) break;
        }

        if (earliestMatch && earliestMatch.length > 0) {
          if (earliestIndex > 0) {
            tokens.push(escapeHtmlTokens(text.slice(cursor, cursor + earliestIndex)));
          }
          tokens.push('<span class="token ' + matchedType + '">' + escapeHtmlTokens(earliestMatch) + '</span>');
          cursor += earliestIndex + earliestMatch.length;
        } else {
          tokens.push(escapeHtmlTokens(text.slice(cursor)));
          break;
        }
      }

      return tokens.join('');
    };

    window.highlightCodeBlock = function(wrapper) {
      if (!wrapper) return;
      var lang = (wrapper.getAttribute('data-lang') || 'javascript').toLowerCase();
      var codeEl = wrapper.querySelector('pre code');
      if (!codeEl) return;
      var raw = codeEl.innerText || '';
      codeEl.innerHTML = window.highlightCodeText(raw, lang);
    };

    window.highlightAllCodeBlocks = function() {
      var wrappers = document.querySelectorAll('.code-block-wrapper');
      wrappers.forEach(function(wrap) {
        window.highlightCodeBlock(wrap);
      });
    };

    window.updateCodeBlockLang = function(selectEl) {
      var wrapper = selectEl.closest('.code-block-wrapper');
      if (!wrapper) return;
      var newLang = selectEl.value;
      wrapper.setAttribute('data-lang', newLang);
      var codeEl = wrapper.querySelector('pre code');
      if (codeEl) {
        codeEl.className = 'language-' + newLang;
        window.highlightCodeBlock(wrapper);
      }
      if (typeof notifyChange === 'function') {
        notifyChange();
      }
    };
  `;
}
