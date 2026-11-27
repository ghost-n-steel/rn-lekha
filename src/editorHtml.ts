import {
  generateSyntaxHighlighterCss,
  generateSyntaxHighlighterScript,
  getLanguageSelectOptionsHtml,
  SUPPORTED_LANGUAGES,
} from './syntaxHighlighter';
import { LekhaThemeColors, lightTheme } from './theme';

export function generateEditorHtml(
  content: string = '',
  placeholder: string = 'Start typing...',
  customCss: string = '',
  readOnly: boolean = false,
  themeColors: LekhaThemeColors = lightTheme
): string {
  const isDark = themeColors.background === '#09090b';
  const linkColor = isDark ? '#818cf8' : '#4f46e5';
  const codeHeaderBg = isDark ? '#27272a' : '#e4e4e7';
  const codeWrapperBg = isDark ? '#18181b' : '#f4f4f5';
  const codeBorder = isDark ? '#3f3f46' : '#d4d4d8';
  const copyBtnBg = isDark ? '#27272a' : '#ffffff';
  const copyBtnText = isDark ? '#e4e4e7' : '#334155';

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style id="base-theme">
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      padding: 16px 16px 140px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 16px;
      line-height: 1.6;
      color: ${themeColors.text};
      background-color: ${themeColors.background};
      min-height: 100vh;
    }
    #editor {
      outline: none;
      min-height: 70vh;
      -webkit-user-select: text;
      user-select: text;
    }
    #editor:empty:before {
      content: "${placeholder.replace(/"/g, '\\"')}";
      color: ${themeColors.placeholder};
      pointer-events: none;
    }
    h1 { font-size: 24px; margin: 16px 0 8px; font-weight: 700; color: ${themeColors.text}; }
    h2 { font-size: 19px; margin: 14px 0 6px; font-weight: 600; color: ${themeColors.text}; }
    h3 { font-size: 16px; margin: 10px 0 4px; font-weight: 600; color: ${themeColors.text}; }
    p { margin: 8px 0; min-height: 24px; }
    hr {
      border: 0;
      border-top: 1px solid ${themeColors.border};
      margin: 18px 0;
      cursor: pointer;
    }
    a {
      color: ${linkColor};
      text-decoration: underline;
      word-break: break-word;
    }
    img {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      margin: 8px 0;
      display: block;
    }
    blockquote {
      border-left: 3px solid ${themeColors.blockquoteBorder};
      margin: 12px 0;
      padding: 6px 12px;
      color: ${themeColors.blockquoteText};
      background: ${themeColors.blockquoteBg};
      border-radius: 0 6px 6px 0;
      font-style: italic;
    }
    ul, ol { padding-left: 22px; margin: 8px 0; }
    li { margin-bottom: 4px; }
    
    /* Interactive Task List */
    .task-list {
      list-style: none !important;
      padding-left: 4px !important;
      margin: 8px 0;
    }
    .task-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 6px;
      user-select: text;
    }
    .task-checkbox {
      margin-top: 4px;
      width: 18px;
      height: 18px;
      accent-color: #4f46e5;
      cursor: pointer;
      flex-shrink: 0;
    }
    .task-text {
      flex: 1;
      outline: none;
    }
    .task-item.checked .task-text {
      text-decoration: line-through;
      opacity: 0.55;
    }

    /* Structured Code Block with Header & Language Dropdown (Vicharhub standard) */
    .code-block-wrapper {
      position: relative;
      background: ${codeWrapperBg};
      border-radius: 8px;
      margin: 14px 0;
      border: 1px solid ${codeBorder};
      overflow: hidden;
    }
    .code-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: ${codeHeaderBg};
      padding: 6px 12px;
      font-size: 11px;
      color: ${isDark ? '#a1a1aa' : '#64748b'};
      user-select: none;
      border-bottom: 1px solid ${codeBorder};
    }
    .code-header-left {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .code-icon {
      font-size: 11px;
      font-family: monospace;
      font-weight: 800;
      color: #6366f1;
    }
    .code-lang {
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      font-size: 11px;
    }
    .code-lang-select {
      background: ${copyBtnBg};
      color: ${themeColors.text};
      border: 1px solid ${codeBorder};
      border-radius: 4px;
      padding: 2px 6px;
      font-size: 11px;
      font-weight: 600;
      outline: none;
      cursor: pointer;
      margin-left: 4px;
    }
    .copy-btn {
      background: ${copyBtnBg};
      border: 1px solid ${codeBorder};
      color: ${copyBtnText};
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .copy-btn:active {
      opacity: 0.7;
    }
    .code-block-wrapper pre {
      margin: 0;
      padding: 12px;
      background: transparent;
      border: none;
      color: ${themeColors.text};
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      line-height: 1.5;
    }

    /* Syntax Highlighting */
    ${generateSyntaxHighlighterCss(isDark)}

    /* Standard Pre & Code */
    pre {
      background: ${themeColors.codeBg};
      padding: 10px 12px;
      border-radius: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      overflow-x: auto;
      border: 1px solid ${themeColors.codeBorder};
      color: ${themeColors.text};
    }
    code {
      background: ${themeColors.codeBg};
      padding: 2px 5px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 14px;
      color: ${themeColors.codeText};
    }
    .inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
      color: #e11d48;
      background: rgba(225, 29, 72, 0.08);
      padding: 2px 6px;
      border-radius: 4px;
      border: 1px solid rgba(225, 29, 72, 0.15);
    }

    /* Callout Box (Vicharhub standard) */
    .callout-block {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 8px;
      margin: 14px 0;
      background: ${isDark ? '#1e1b4b' : '#eff6ff'};
      border: 1px solid ${isDark ? '#3730a3' : '#bfdbfe'};
      color: ${isDark ? '#e0e7ff' : '#1e3a8a'};
      font-size: 14px;
      line-height: 1.55;
    }
    .callout-icon {
      font-size: 16px;
      line-height: 20px;
      flex-shrink: 0;
    }
    .callout-content {
      flex: 1;
      outline: none;
    }

    /* YouTube / Video Embed (Vicharhub standard) */
    .video-embed-container {
      position: relative;
      width: 100%;
      border-radius: 8px;
      overflow: hidden;
      margin: 14px 0;
      background: #000;
      border: 1px solid ${themeColors.border};
    }
    .video-embed-aspect {
      position: relative;
      width: 100%;
      padding-bottom: 56.25%; /* 16:9 Aspect Ratio */
      height: 0;
      overflow: hidden;
    }
    .video-embed-aspect iframe {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }

    /* Web Bookmark (Vicharhub standard) */
    .notion-bookmark-container {
      margin: 14px 0;
    }
    .notion-bookmark {
      display: flex;
      border: 1px solid ${themeColors.border};
      border-radius: 8px;
      overflow: hidden;
      text-decoration: none !important;
      background: ${isDark ? '#18181b' : '#ffffff'};
      color: ${themeColors.text} !important;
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
      color: ${themeColors.text};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .notion-bookmark-desc {
      font-size: 12px;
      color: ${isDark ? '#a1a1aa' : '#64748b'};
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .notion-bookmark-url {
      font-size: 11px;
      color: #6366f1;
      margin-top: 4px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .notion-bookmark-thumb {
      width: 64px;
      background: ${isDark ? '#27272a' : '#f1f5f9'};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: ${isDark ? '#a1a1aa' : '#64748b'};
      user-select: none;
      flex-shrink: 0;
    }

    /* In-editor Floating Slash Dropdown (Exact Vicharhub styling) */
    .lekha-slash-dropdown {
      position: absolute;
      z-index: 99999;
      width: 280px;
      max-height: 320px;
      overflow-y: auto;
      background: ${isDark ? '#18181b' : '#ffffff'};
      border: 1px solid ${isDark ? '#27272a' : '#e2e8f0'};
      border-radius: 10px;
      box-shadow: 0 10px 25px rgba(0,0,0,${isDark ? '0.5' : '0.15'});
      padding: 6px;
      display: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .lekha-slash-dropdown.visible {
      display: block;
    }
    .lekha-slash-header {
      padding: 6px 8px 4px 8px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: ${isDark ? '#71717a' : '#94a3b8'};
      text-transform: uppercase;
      border-bottom: 1px solid ${isDark ? '#27272a' : '#f1f5f9'};
      margin-bottom: 4px;
    }
    .lekha-slash-option {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
      user-select: none;
      transition: background 0.1s ease;
    }
    .lekha-slash-option.selected,
    .lekha-slash-option:hover {
      background: ${isDark ? '#27272a' : '#f1f5f9'};
    }
    .lekha-slash-badge {
      width: 28px;
      height: 28px;
      border-radius: 6px;
      border: 1px solid ${isDark ? '#3f3f46' : '#cbd5e1'};
      background: ${isDark ? '#27272a' : '#f8fafc'};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
      color: ${themeColors.text};
      flex-shrink: 0;
    }
    .lekha-slash-info {
      flex: 1;
      min-width: 0;
    }
    .lekha-slash-title {
      font-size: 13px;
      font-weight: 600;
      color: ${themeColors.text};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lekha-slash-desc {
      font-size: 11px;
      color: ${isDark ? '#a1a1aa' : '#64748b'};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    ${customCss}
  </style>
</head>
<body>
  <div id="editor" contenteditable="${!readOnly}">${content}</div>

  <!-- In-editor Floating Slash Command Dropdown (Vicharhub standard) -->
  <div id="lekha-slash-dropdown" class="lekha-slash-dropdown">
    <div class="lekha-slash-header">COMMANDS</div>
    <div id="lekha-slash-options"></div>
  </div>

  <script>
    var editor = document.getElementById('editor');
    var slashDropdownEl = document.getElementById('lekha-slash-dropdown');
    var slashOptionsContainer = document.getElementById('lekha-slash-options');
    var slashSelectedIndex = 0;
    var currentFilteredSlashItems = [];
    var activeSlashQuery = '';

    // Focus & Blur Listeners for Native Toolbar Coordination
    document.addEventListener('focusin', function() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'EDITOR_FOCUS' }));
      }
    });

    document.addEventListener('focusout', function() {
      setTimeout(function() {
        if (!editor.contains(document.activeElement)) {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'EDITOR_BLUR' }));
          }
        }
      }, 100);
    });

    editor.addEventListener('focus', function() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'EDITOR_FOCUS' }));
      }
    }, true);

    editor.addEventListener('blur', function() {
      setTimeout(function() {
        if (slashDropdownEl && !slashDropdownEl.contains(document.activeElement)) {
          hideSlashDropdown();
        }
      }, 200);
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'EDITOR_BLUR' }));
      }
    }, true);

    document.addEventListener('selectionchange', function() {
      if (editor.contains(document.activeElement)) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'EDITOR_FOCUS' }));
        }
      }
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function() {
        var vh = window.visualViewport.height;
        var wh = window.innerHeight;
        var diff = wh - vh;
        var isUp = diff > 80;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'KEYBOARD_CHANGE',
            visible: isUp,
            height: isUp ? diff : 0
          }));
        }
      });
    }

    var savedRange = null;
    var lastCommandsJson = '';

    try {
      var savedDoc = window.localStorage.getItem('rn_lekha_doc');
      if (savedDoc && (!editor.innerHTML || editor.innerHTML === '<p><br></p>' || editor.innerHTML === '<p></p>' || editor.innerHTML === '')) {
        editor.innerHTML = savedDoc;
      }
    } catch (e) {}

    function getActiveCommands() {
      var cmds = [];
      try {
        if (document.queryCommandState('bold')) cmds.push('bold');
        if (document.queryCommandState('italic')) cmds.push('italic');
        if (document.queryCommandState('underline')) cmds.push('underline');
        if (document.queryCommandState('strikeThrough')) cmds.push('strikeThrough');
        if (document.queryCommandState('insertUnorderedList')) cmds.push('ul');
        if (document.queryCommandState('insertOrderedList')) cmds.push('ol');
        if (document.queryCommandState('justifyLeft')) cmds.push('alignLeft');
        if (document.queryCommandState('justifyCenter')) cmds.push('alignCenter');
        if (document.queryCommandState('justifyRight')) cmds.push('alignRight');

        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          var node = sel.getRangeAt(0).commonAncestorContainer;
          while (node && node !== editor && node !== document.body) {
            if (node.nodeType === 1) {
              var tag = node.tagName.toLowerCase();
              if (tag === 'h1' && cmds.indexOf('h1') === -1) cmds.push('h1');
              if (tag === 'h2' && cmds.indexOf('h2') === -1) cmds.push('h2');
              if (tag === 'h3' && cmds.indexOf('h3') === -1) cmds.push('h3');
              if (tag === 'blockquote' && cmds.indexOf('blockquote') === -1) cmds.push('blockquote');
              if ((tag === 'pre' || tag === 'code' || node.classList.contains('code-block-wrapper')) && cmds.indexOf('code') === -1) cmds.push('code');
              if (tag === 'a' && cmds.indexOf('link') === -1) cmds.push('link');
              if (node.classList.contains('task-item') && cmds.indexOf('task') === -1) cmds.push('task');
              if (tag === 'p' && cmds.indexOf('p') === -1 && cmds.indexOf('h1') === -1 && cmds.indexOf('h2') === -1 && cmds.indexOf('h3') === -1) cmds.push('p');
            }
            node = node.parentNode;
          }
        }
      } catch (e) {}
      return cmds;
    }

    function notifyActiveCommands() {
      var cmds = getActiveCommands();
      var json = JSON.stringify(cmds);
      if (json !== lastCommandsJson) {
        lastCommandsJson = json;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'ACTIVE_COMMANDS_CHANGE',
            commands: cmds
          }));
        }
      }
    }

    document.addEventListener('selectionchange', function() {
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        var range = sel.getRangeAt(0);
        if (editor.contains(range.commonAncestorContainer) || editor === range.commonAncestorContainer) {
          savedRange = range.cloneRange();
        }
      }
      notifyActiveCommands();
      checkSlashCommand();
    });

    function restoreSelection() {
      if (savedRange) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
    }

    function notifyChange() {
      var text = editor.innerText || '';
      var words = text.trim() ? text.trim().split(/\\s+/).length : 0;
      var chars = text.length;
      var cmds = getActiveCommands();

      try {
        window.localStorage.setItem('rn_lekha_doc', editor.innerHTML);
      } catch (e) {}

      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'CONTENT_CHANGE',
          html: editor.innerHTML,
          text: text,
          stats: { words: words, chars: chars },
          commands: cmds
        }));
      }
    }

    // Interactive Task Checkbox Handler
    editor.addEventListener('change', function(e) {
      if (e.target && e.target.classList && e.target.classList.contains('task-checkbox')) {
        var parent = e.target.closest('.task-item');
        if (parent) {
          if (e.target.checked) {
            parent.classList.add('checked');
            e.target.setAttribute('checked', 'checked');
          } else {
            parent.classList.remove('checked');
            e.target.removeAttribute('checked');
          }
        }
        notifyChange();
        notifyActiveCommands();
      }
    });

    ${generateSyntaxHighlighterScript()}

    // Language normalization helper
    function resolveLang(lang) {
      if (!lang) return 'javascript';
      var l = lang.toLowerCase().trim();
      var map = {
        js: 'javascript',
        ts: 'typescript',
        py: 'python',
        sh: 'bash',
        shell: 'bash',
        zsh: 'bash',
        'c++': 'cpp',
        'c#': 'csharp',
        cs: 'csharp',
        xml: 'html',
        markup: 'html',
        md: 'markdown',
        rs: 'rust',
        golang: 'go'
      };
      return map[l] || l;
    }

    // Language options generator for code blocks
    function renderLangOptions(selected) {
      var active = resolveLang(selected);
      var langs = [
        { id: 'typescript', label: 'TypeScript' },
        { id: 'javascript', label: 'JavaScript' },
        { id: 'python', label: 'Python' },
        { id: 'html', label: 'HTML / XML' },
        { id: 'css', label: 'CSS' },
        { id: 'json', label: 'JSON' },
        { id: 'java', label: 'Java' },
        { id: 'c', label: 'C' },
        { id: 'cpp', label: 'C++' },
        { id: 'csharp', label: 'C#' },
        { id: 'sql', label: 'SQL' },
        { id: 'bash', label: 'Bash / Shell' },
        { id: 'markdown', label: 'Markdown' },
        { id: 'go', label: 'Go' },
        { id: 'rust', label: 'Rust' },
        { id: 'php', label: 'PHP' }
      ];
      var html = '';
      for (var i = 0; i < langs.length; i++) {
        var isSel = (langs[i].id === active) ? ' selected' : '';
        html += '<option value="' + langs[i].id + '"' + isSel + '>' + langs[i].label + '</option>';
      }
      return html;
    }

    // Default code templates with syntax highlighting ready
    var CODE_TEMPLATES = {
      javascript: '// JavaScript\nfunction calculateTotal(items) {\n  return items.reduce((sum, item) => sum + item.price, 0);\n}',
      typescript: '// TypeScript\ninterface Item {\n  id: string;\n  price: number;\n}\n\nfunction calculateTotal(items: Item[]): number {\n  return items.reduce((sum, item) => sum + item.price, 0);\n}',
      python: '# Python\ndef calculate_total(items):\n    return sum(item["price"] for item in items)\n\nprint(calculate_total([{"price": 10}, {"price": 20}]))',
      html: '<!-- HTML -->\n<div class="container">\n  <h1 class="title">Hello World</h1>\n  <p>Rich text editor</p>\n</div>',
      css: '/* CSS */\n.container {\n  display: flex;\n  justify-content: center;\n  padding: 16px;\n  color: #6366f1;\n}',
      json: '{\n  "name": "rn-lekha",\n  "version": "1.0.0",\n  "features": ["code-blocks", "syntax-highlight", "slash-commands"]\n}',
      sql: '-- SQL\nSELECT id, name, email, created_at\nFROM users\nWHERE status = \'active\'\nORDER BY created_at DESC;',
      bash: '#!/bin/bash\necho "Starting build..."\nnpm run build\necho "Done!"',
      java: '// Java\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}',
      c: '// C\n#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\n");\n    return 0;\n}',
      cpp: '// C++\n#include <iostream>\n\nint main() {\n    std::cout << "Hello, World!" << std::endl;\n    return 0;\n}',
      csharp: '// C#\nusing System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello, World!");\n    }\n}',
      go: '// Go\npackage main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello, World!")\n}',
      rust: '// Rust\nfn main() {\n    println!("Hello, World!");\n}',
      php: '<?php\nfunction greet($name) {\n    return "Hello, " . $name;\n}\necho greet("World");',
      markdown: '# Markdown Title\n\n- [x] Completed task\n- [ ] Pending task\n> Clean blockquote note'
    };

    // Caret position preservation helpers for live code highlighting
    function getCaretCharOffset(element) {
      var caretOffset = 0;
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        var range = sel.getRangeAt(0);
        var preCaretRange = range.cloneRange();
        preCaretRange.selectNodeContents(element);
        preCaretRange.setEnd(range.endContainer, range.endOffset);
        caretOffset = preCaretRange.toString().length;
      }
      return caretOffset;
    }

    function setCaretCharOffset(element, offset) {
      var charIndex = 0;
      var range = document.createRange();
      range.setStart(element, 0);
      range.collapse(true);
      var nodeStack = [element];
      var node, found = false, stop = false;

      while (!stop && (node = nodeStack.pop())) {
        if (node.nodeType === 3) {
          var nextCharIndex = charIndex + node.length;
          if (!found && offset >= charIndex && offset <= nextCharIndex) {
            range.setStart(node, offset - charIndex);
            range.setEnd(node, offset - charIndex);
            stop = true;
          }
          charIndex = nextCharIndex;
        } else {
          var i = node.childNodes.length;
          while (i--) {
            nodeStack.push(node.childNodes[i]);
          }
        }
      }

      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    // Copy Code Block Helper
    window.copyCode = function(button) {
      try {
        var wrapper = button.closest('.code-block-wrapper');
        var pre = wrapper ? (wrapper.querySelector('pre code') || wrapper.querySelector('pre')) : null;
        var codeText = pre ? pre.innerText : '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(codeText);
        }
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'COPY_TO_CLIPBOARD',
            text: codeText
          }));
        }
        var orig = button.innerText;
        button.innerText = 'Copied!';
        setTimeout(function() {
          button.innerText = orig;
        }, 1500);
      } catch (e) {}
    };

    // Update code block language & live re-highlight
    window.updateCodeBlockLang = function(selectEl) {
      var wrapper = selectEl.closest('.code-block-wrapper');
      if (!wrapper) return;
      var newLang = selectEl.value;
      wrapper.setAttribute('data-lang', newLang);
      var codeEl = wrapper.querySelector('pre code');
      if (codeEl) {
        var raw = codeEl.innerText || codeEl.textContent || '';
        if (!raw.trim()) {
          raw = CODE_TEMPLATES[newLang] || '// Write ' + newLang + ' code here...';
        }
        codeEl.innerHTML = window.highlightCodeText(raw, newLang);
      }
      notifyChange();
    };

    // Slash command definitions (Matching Vicharhub)
    var SLASH_COMMAND_DEFS = [
      { id: 'p', label: 'Text', desc: 'Just start typing with plain text', icon: '¶' },
      { id: 'h1', label: 'Heading 1', desc: 'Big section heading', icon: 'H1' },
      { id: 'h2', label: 'Heading 2', desc: 'Medium section heading', icon: 'H2' },
      { id: 'h3', label: 'Heading 3', desc: 'Small section heading', icon: 'H3' },
      { id: 'task', label: 'To-do list', desc: 'Track tasks with checkboxes', icon: '☑' },
      { id: 'ul', label: 'Bullet list', desc: 'Create a simple bulleted list', icon: '•' },
      { id: 'ol', label: 'Numbered list', desc: 'Create a list with numbering', icon: '1.' },
      { id: 'blockquote', label: 'Quote', desc: 'Capture a quote or citation', icon: '”' },
      { id: 'code', label: 'Code block', desc: 'Code snippet with language dropdown', icon: '</>' },
      { id: 'callout', label: 'Callout', desc: 'Alert box with highlight', icon: '💡' },
      { id: 'hr', label: 'Divider', desc: 'Visually divide blocks with horizontal line', icon: '―' },
      { id: 'video', label: 'Video Embed', desc: 'Embed responsive YouTube player', icon: 'VID' },
      { id: 'bookmark', label: 'Web Bookmark', desc: 'Rich web link preview card', icon: 'URL' }
    ];

    function showSlashDropdown(query, rect) {
      if (!slashDropdownEl || !slashOptionsContainer) return;
      activeSlashQuery = (query || '').toLowerCase().trim();

      currentFilteredSlashItems = SLASH_COMMAND_DEFS.filter(function(item) {
        if (!activeSlashQuery) return true;
        return item.label.toLowerCase().includes(activeSlashQuery) ||
               item.id.toLowerCase().includes(activeSlashQuery) ||
               item.desc.toLowerCase().includes(activeSlashQuery);
      });

      if (currentFilteredSlashItems.length === 0) {
        hideSlashDropdown();
        return;
      }

      slashSelectedIndex = 0;
      renderSlashDropdownOptions();

      // Position dropdown near caret
      var top = (rect ? rect.bottom : 50) + window.scrollY + 6;
      var left = (rect ? rect.left : 16) + window.scrollX;
      // Keep inside screen bounds
      if (left + 280 > window.innerWidth) {
        left = Math.max(10, window.innerWidth - 290);
      }
      slashDropdownEl.style.top = top + 'px';
      slashDropdownEl.style.left = left + 'px';
      slashDropdownEl.classList.add('visible');
    }

    function hideSlashDropdown() {
      if (slashDropdownEl) {
        slashDropdownEl.classList.remove('visible');
      }
      activeSlashQuery = '';
    }

    function renderSlashDropdownOptions() {
      if (!slashOptionsContainer) return;
      slashOptionsContainer.innerHTML = '';
      currentFilteredSlashItems.forEach(function(item, idx) {
        var opt = document.createElement('div');
        opt.className = 'lekha-slash-option' + (idx === slashSelectedIndex ? ' selected' : '');
        opt.innerHTML = '<div class="lekha-slash-badge">' + item.icon + '</div>' +
          '<div class="lekha-slash-info">' +
            '<div class="lekha-slash-title">' + item.label + '</div>' +
            '<div class="lekha-slash-desc">' + item.desc + '</div>' +
          '</div>';

        opt.onmousedown = function(e) {
          e.preventDefault();
          executeSlashOption(item.id);
        };
        opt.ontouchstart = function(e) {
          e.preventDefault();
          executeSlashOption(item.id);
        };
        slashOptionsContainer.appendChild(opt);
      });
    }

    function updateSlashDropdownHighlight() {
      var options = slashOptionsContainer.querySelectorAll('.lekha-slash-option');
      options.forEach(function(el, idx) {
        if (idx === slashSelectedIndex) {
          el.classList.add('selected');
          el.scrollIntoView({ block: 'nearest' });
        } else {
          el.classList.remove('selected');
        }
      });
    }

    function executeSlashOption(cmd) {
      hideSlashDropdown();
      window.insertSlashCommand(cmd);
    }

    // Slash Command Checker
    function checkSlashCommand() {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var range = sel.getRangeAt(0);
      var node = range.startContainer;
      if (node && node.nodeType === 3) {
        var text = node.textContent || '';
        var caretPos = range.startOffset;
        var textBeforeCaret = text.substring(0, caretPos);
        var slashIdx = textBeforeCaret.lastIndexOf('/');
        if (slashIdx !== -1 && (slashIdx === 0 || /\\s/.test(textBeforeCaret[slashIdx - 1]))) {
          var query = textBeforeCaret.substring(slashIdx + 1);
          // Only trigger if no space after slash
          if (!query.includes(' ')) {
            var rect = range.getBoundingClientRect();
            var pRect = (node.parentElement || editor).getBoundingClientRect();
            var sTop = Math.round(rect.top || pRect.top || 30);
            var sBottom = Math.round(rect.bottom || (pRect.top ? pRect.top + 24 : 50));
            var sLeft = Math.round(rect.left || pRect.left || 16);

            showSlashDropdown(query, { top: sTop, bottom: sBottom, left: sLeft });

            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'SLASH_COMMAND',
                active: true,
                query: query,
                rect: { top: sTop, bottom: sBottom, left: sLeft }
              }));
            }
            return;
          }
        }
      }

      hideSlashDropdown();
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'SLASH_COMMAND',
          active: false
        }));
      }
    }

    // Prevent code blocks from breaking on Enter or Tab
    editor.addEventListener('keydown', function(e) {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var anchor = sel.anchorNode;
      var codeEl = anchor ? (anchor.nodeType === 3 ? anchor.parentElement : anchor).closest('.code-block-wrapper pre code') : null;

      if (codeEl) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var range = sel.getRangeAt(0);
          var textNode = document.createTextNode('\n');
          range.deleteContents();
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.setEndAfter(textNode);
          sel.removeAllRanges();
          sel.addRange(range);
          notifyChange();
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          var range = sel.getRangeAt(0);
          var textNode = document.createTextNode('  ');
          range.deleteContents();
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.setEndAfter(textNode);
          sel.removeAllRanges();
          sel.addRange(range);
          notifyChange();
          return;
        }
      }
    });

    // Debounced live syntax re-highlighter while typing inside code block
    var codeHighlightTimer = null;
    editor.addEventListener('input', function(e) {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var anchor = sel.anchorNode;
      var codeEl = anchor ? (anchor.nodeType === 3 ? anchor.parentElement : anchor).closest('.code-block-wrapper pre code') : null;
      if (codeEl) {
        clearTimeout(codeHighlightTimer);
        codeHighlightTimer = setTimeout(function() {
          var wrapper = codeEl.closest('.code-block-wrapper');
          if (!wrapper) return;
          var lang = wrapper.getAttribute('data-lang') || 'typescript';
          var raw = codeEl.innerText || codeEl.textContent || '';
          var offset = getCaretCharOffset(codeEl);
          codeEl.innerHTML = window.highlightCodeText(raw, lang);
          setCaretCharOffset(codeEl, offset);
        }, 250);
      }
    });

    // Keyboard navigation inside Slash dropdown
    editor.addEventListener('keydown', function(e) {
      if (slashDropdownEl && slashDropdownEl.classList.contains('visible') && currentFilteredSlashItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          slashSelectedIndex = (slashSelectedIndex + 1) % currentFilteredSlashItems.length;
          updateSlashDropdownHighlight();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          slashSelectedIndex = (slashSelectedIndex + currentFilteredSlashItems.length - 1) % currentFilteredSlashItems.length;
          updateSlashDropdownHighlight();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          var targetItem = currentFilteredSlashItems[slashSelectedIndex];
          if (targetItem) {
            executeSlashOption(targetItem.id);
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          hideSlashDropdown();
          return;
        }
      }

      if (e.key === 'Enter' || e.keyCode === 13) {
        try {
          var sel = window.getSelection();
          if (sel && sel.rangeCount) {
            var range = sel.getRangeAt(0);
            var node = range.startContainer;
            if (node && node.nodeType === 3) {
              var text = node.textContent || '';
              var bt3 = String.fromCharCode(96, 96, 96);
              var cbRegex = new RegExp('^(\\\\s*)(?:' + bt3 + \"|\\'\\'\\')([a-zA-Z0-9_+-]*)$\");
              var cbMatch = text.match(cbRegex);
              if (cbMatch) {
                e.preventDefault();
                var lang = (cbMatch[2] || 'javascript').toLowerCase();
                var delRange = document.createRange();
                delRange.setStart(node, 0);
                delRange.setEnd(node, text.length);
                sel.removeAllRanges();
                sel.addRange(delRange);
                document.execCommand('delete', false, null);

                window.insertCodeBlock(lang, '');
                notifyChange();
                notifyActiveCommands();
                return;
              }
            }
          }
        } catch (err) {}
      }
    });

    // Markdown Shortcut Handler (Headings, Lists, Quotes, Divider, Code, Tasks, Inline Code)
    function handleMarkdownShortcut() {
      try {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var range = sel.getRangeAt(0);
        var node = range.startContainer;
        if (!node || node.nodeType !== 3) return;

        var text = node.textContent || '';

        // 1. Code Block Trigger: triple-backtick
        var bt3 = String.fromCharCode(96, 96, 96);
        var cbRegex = new RegExp('^(\\\\s*)(?:' + bt3 + \"|\\'\\'\\')([a-zA-Z0-9_+-]*)(\\\\s|\\\\u00A0|$)\");
        var cbMatch = text.match(cbRegex);
        if (cbMatch && (cbMatch[3] || text.length === cbMatch[0].length)) {
          var lang = (cbMatch[2] || 'javascript').toLowerCase();
          var delRange = document.createRange();
          delRange.setStart(node, 0);
          delRange.setEnd(node, cbMatch[0].length);
          sel.removeAllRanges();
          sel.addRange(delRange);
          document.execCommand('delete', false, null);

          window.insertCodeBlock(lang, '');
          notifyChange();
          notifyActiveCommands();
          return;
        }

        // 2. Inline Code Trigger: backtick-code-backtick
        var bt = String.fromCharCode(96);
        var lastBt = text.lastIndexOf(bt);
        if (lastBt > 0) {
          var firstBt = text.lastIndexOf(bt, lastBt - 1);
          if (firstBt !== -1 && firstBt < lastBt - 1) {
            var codeWord = text.substring(firstBt + 1, lastBt);
            if (codeWord.indexOf(String.fromCharCode(10)) === -1 && codeWord.indexOf(String.fromCharCode(13)) === -1) {
              var codeRange = document.createRange();
              codeRange.setStart(node, firstBt);
              codeRange.setEnd(node, lastBt + 1);
              sel.removeAllRanges();
              sel.addRange(codeRange);
              document.execCommand('delete', false, null);

              var codeHtml = '<code class="inline-code">' + codeWord + '</code>&nbsp;';
              document.execCommand('insertHTML', false, codeHtml);
              notifyChange();
              notifyActiveCommands();
              return;
            }
          }
        }

        // 3. Block Shortcuts: # , ## , ### , > , - , * , 1. , --- , [] , [ ] , - [ ]
        var m = text.match(/^(\\\\s*)(#{1,6}|>|-|\\\\*|1\\\\.|---|(?:\\\\[\\\\s?\\\\])|(?:-\\\\s*\\\\[\\\\s?\\\\]))(\\\\s|\\\\u00A0)/);
        if (!m) return;

        var prefix = m[2];
        var tag = null;
        var cmd = null;

        if (prefix === '#') tag = 'H1';
        else if (prefix === '##') tag = 'H2';
        else if (prefix === '###') tag = 'H3';
        else if (prefix === '####') tag = 'H4';
        else if (prefix === '#####') tag = 'H5';
        else if (prefix === '######') tag = 'H6';
        else if (prefix === '>') tag = 'BLOCKQUOTE';
        else if (prefix === '-' || prefix === '*') cmd = 'insertUnorderedList';
        else if (prefix === '1.') cmd = 'insertOrderedList';

        var matchLen = m[0].length;
        var delRange = document.createRange();
        delRange.setStart(node, 0);
        delRange.setEnd(node, matchLen);
        sel.removeAllRanges();
        sel.addRange(delRange);
        document.execCommand('delete', false, null);

        // Horizontal Rule
        if (prefix === '---') {
          document.execCommand('insertHorizontalRule', false, null);
          notifyChange();
          notifyActiveCommands();
          return;
        }

        // Task List Checkbox
        if (prefix === '[]' || prefix === '[ ]' || prefix === '- []' || prefix === '- [ ]') {
          var taskHtml = '<ul class="task-list"><li class="task-item"><input type="checkbox" class="task-checkbox" contenteditable="false" /><span class="task-text">&nbsp;</span></li></ul>';
          document.execCommand('insertHTML', false, taskHtml);
          notifyChange();
          notifyActiveCommands();
          return;
        }

        // Heading or Blockquote
        if (tag) {
          try {
            document.execCommand('formatBlock', false, '<' + tag + '>');
          } catch (e1) {
            document.execCommand('formatBlock', false, tag);
          }
        } else if (cmd) {
          document.execCommand(cmd, false, null);
        }

        notifyChange();
        notifyActiveCommands();
      } catch (err) {}
    }

    editor.addEventListener('input', function() {
      handleMarkdownShortcut();
      checkSlashCommand();
      notifyChange();
      notifyActiveCommands();
    });

    editor.addEventListener('keyup', function(e) {
      if (e.key === ' ' || e.keyCode === 32 || e.keyCode === 229) {
        handleMarkdownShortcut();
      }
      checkSlashCommand();
    });

    // Imperative Bridge Methods
    window.formatDoc = function(cmd, val) {
      editor.focus();
      restoreSelection();
      try {
        if (cmd === 'alignLeft') {
          document.execCommand('justifyLeft', false, null);
        } else if (cmd === 'alignCenter') {
          document.execCommand('justifyCenter', false, null);
        } else if (cmd === 'alignRight') {
          document.execCommand('justifyRight', false, null);
        } else if (cmd === 'hr') {
          document.execCommand('insertHorizontalRule', false, null);
        } else {
          document.execCommand(cmd, false, val || null);
        }
      } catch (e) {
        if (cmd === 'formatBlock' && val) {
          try {
            document.execCommand('formatBlock', false, val.replace(/[<>]/g, ''));
          } catch (e2) {}
        }
      }
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.undoDoc = function() {
      editor.focus();
      document.execCommand('undo', false, null);
      notifyChange();
      notifyActiveCommands();
    };

    window.redoDoc = function() {
      editor.focus();
      document.execCommand('redo', false, null);
      notifyChange();
      notifyActiveCommands();
    };

    window.insertBlockquote = function() {
      editor.focus();
      restoreSelection();
      try {
        document.execCommand('formatBlock', false, '<blockquote>');
      } catch (e) {
        document.execCommand('formatBlock', false, 'blockquote');
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.insertCodeBlock = function(lang, code) {
      editor.focus();
      restoreSelection();
      var selectedLang = resolveLang(lang || 'typescript');
      var rawCode = (code !== undefined && code !== '') ? code : (CODE_TEMPLATES[selectedLang] || '// Write code here...');
      var langOptions = renderLangOptions(selectedLang);
      var highlightedHtml = window.highlightCodeText(rawCode, selectedLang);
      var blockHtml = '<div class="code-block-wrapper" data-lang="' + selectedLang + '">' +
        '<div class="code-block-header" contenteditable="false">' +
          '<div class="code-header-left">' +
            '<span class="code-icon">&lt;/&gt;</span>' +
            '<select class="code-lang-select" onchange="window.updateCodeBlockLang(this)" contenteditable="false">' +
              langOptions +
            '</select>' +
          '</div>' +
          '<button class="copy-btn" onclick="copyCode(this)" type="button" contenteditable="false">Copy</button>' +
        '</div>' +
        '<pre><code contenteditable="true" spellcheck="false">' + highlightedHtml + '</code></pre>' +
      '</div><p><br></p>';
      document.execCommand('insertHTML', false, blockHtml);
      notifyChange();
      notifyActiveCommands();
    };

    window.insertCallout = function(text) {
      editor.focus();
      restoreSelection();
      var html = '<div class="callout-block" contenteditable="false">' +
        '<span class="callout-icon">💡</span>' +
        '<div class="callout-content" contenteditable="true">' + (text || 'Write your callout here...') + '</div>' +
      '</div><p><br></p>';
      document.execCommand('insertHTML', false, html);
      notifyChange();
    };

    window.insertVideo = function(url) {
      editor.focus();
      restoreSelection();
      var rawUrl = (url || '').trim() || 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
      var videoId = '';
      if (rawUrl.includes('youtu.be/')) {
        videoId = rawUrl.split('youtu.be/')[1]?.split(/[?&#]/)[0] || '';
      } else if (rawUrl.includes('youtube.com/watch')) {
        var m = rawUrl.match(/[?&]v=([^&#]+)/);
        videoId = m ? m[1] : '';
      } else if (rawUrl.includes('youtube.com/shorts/')) {
        videoId = rawUrl.split('youtube.com/shorts/')[1]?.split(/[?&#]/)[0] || '';
      } else if (rawUrl.includes('youtube.com/embed/')) {
        videoId = rawUrl.split('youtube.com/embed/')[1]?.split(/[?&#]/)[0] || '';
      }
      var embedSrc = videoId
        ? 'https://www.youtube-nocookie.com/embed/' + videoId + '?playsinline=1&rel=0'
        : rawUrl;
      var html = '<div class="video-embed-container" contenteditable="false">' +
        '<div class="video-embed-aspect">' +
          '<iframe src="' + embedSrc + '" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen playsinline></iframe>' +
        '</div>' +
      '</div><p><br></p>';
      document.execCommand('insertHTML', false, html);
      notifyChange();
    };

    window.insertBookmark = function(url, title) {
      editor.focus();
      restoreSelection();
      var targetUrl = (url || '').trim() || 'https://vicharhub.com';
      if (!/^https?:\/\//i.test(targetUrl)) {
        targetUrl = 'https://' + targetUrl;
      }
      var hostname = targetUrl.replace(/^https?:\/\//i, '').split('/')[0];
      var targetTitle = title || hostname;
      var html = '<div class="notion-bookmark-container" contenteditable="false">' +
        '<a href="' + targetUrl + '" target="_blank" rel="noopener noreferrer" class="notion-bookmark">' +
          '<div class="notion-bookmark-content">' +
            '<div class="notion-bookmark-title">' + targetTitle + '</div>' +
            '<div class="notion-bookmark-desc">Web link preview for ' + hostname + '</div>' +
            '<div class="notion-bookmark-url"><span class="bookmark-link-icon">🔗</span> ' + targetUrl + '</div>' +
          '</div>' +
          '<div class="notion-bookmark-thumb">URL</div>' +
        '</a>' +
      '</div><p><br></p>';
      document.execCommand('insertHTML', false, html);
      notifyChange();
    };

    window.insertHorizontalRule = function() {
      editor.focus();
      restoreSelection();
      document.execCommand('insertHorizontalRule', false, null);
      notifyChange();
      notifyActiveCommands();
    };

    window.setAlignment = function(alignment) {
      editor.focus();
      restoreSelection();
      if (alignment === 'center') {
        document.execCommand('justifyCenter', false, null);
      } else if (alignment === 'right') {
        document.execCommand('justifyRight', false, null);
      } else {
        document.execCommand('justifyLeft', false, null);
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.setTextColor = function(color) {
      editor.focus();
      restoreSelection();
      document.execCommand('foreColor', false, color);
      notifyChange();
      notifyActiveCommands();
    };

    window.setTextHighlight = function(color) {
      editor.focus();
      restoreSelection();
      if (!document.execCommand('hiliteColor', false, color)) {
        document.execCommand('backColor', false, color);
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.insertTaskItem = function(text, checked) {
      editor.focus();
      restoreSelection();
      var isChecked = checked ? ' checked' : '';
      var itemClass = checked ? 'task-item checked' : 'task-item';
      var taskHtml = '<ul class="task-list"><li class="' + itemClass + '\"><input type="checkbox" class="task-checkbox"' + isChecked + ' contenteditable="false" /><span class="task-text">' + (text || '&nbsp;') + '</span></li></ul><p><br></p>';
      document.execCommand('insertHTML', false, taskHtml);
      notifyChange();
      notifyActiveCommands();
    };

    window.insertLink = function(url, text) {
      editor.focus();
      restoreSelection();
      var sel = window.getSelection();
      var selectedText = sel ? sel.toString() : '';
      if (text || !selectedText) {
        var linkHtml = '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + (text || url) + '</a>';
        document.execCommand('insertHTML', false, linkHtml);
      } else {
        document.execCommand('createLink', false, url);
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.insertImage = function(url, alt) {
      editor.focus();
      restoreSelection();
      var imgHtml = '<img src="' + url + '" alt="' + (alt || '') + '" style="max-width:100%; height:auto; border-radius:8px; margin:8px 0;" />';
      document.execCommand('insertHTML', false, imgHtml);
      notifyChange();
      notifyActiveCommands();
    };

    // Atomic Slash Command Execution (Vicharhub standard)
    // Deletes the slash and query before running the feature so '/feature' NEVER appears
    window.insertSlashCommand = function(cmd, extra) {
      editor.focus();
      if (savedRange) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }

      // 1. ATOMICALLY DELETE THE / AND QUERY TEXT
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        var range = sel.getRangeAt(0);
        var node = range.startContainer;
        if (node && node.nodeType === 3) {
          var txt = node.textContent || '';
          var caret = range.startOffset;
          var textBefore = txt.substring(0, caret);
          var sIdx = textBefore.lastIndexOf('/');
          if (sIdx !== -1) {
            var delRange = document.createRange();
            delRange.setStart(node, sIdx);
            delRange.setEnd(node, caret);
            sel.removeAllRanges();
            sel.addRange(delRange);
            document.execCommand('delete', false, null);
          }
        }
      }

      // 2. APPLY THE CHOSEN COMMAND
      if (cmd === 'p') {
        document.execCommand('formatBlock', false, '<p>');
      } else if (cmd === 'h1' || cmd === 'h2' || cmd === 'h3') {
        document.execCommand('formatBlock', false, '<' + cmd + '>');
      } else if (cmd === 'ul') {
        document.execCommand('insertUnorderedList', false, null);
      } else if (cmd === 'ol') {
        document.execCommand('insertOrderedList', false, null);
      } else if (cmd === 'blockquote') {
        document.execCommand('formatBlock', false, '<blockquote>');
      } else if (cmd === 'code') {
        window.insertCodeBlock(extra || 'javascript', '');
      } else if (cmd === 'callout') {
        window.insertCallout();
      } else if (cmd === 'hr') {
        document.execCommand('insertHorizontalRule', false, null);
      } else if (cmd === 'task') {
        window.insertTaskItem();
      } else if (cmd === 'bookmark') {
        window.insertBookmark(extra);
      } else if (cmd === 'video') {
        window.insertVideo(extra);
      }

      var postSel = window.getSelection();
      if (postSel && postSel.rangeCount > 0) {
        savedRange = postSel.getRangeAt(0).cloneRange();
      }
      notifyChange();
      notifyActiveCommands();
    };

    window.setEditorContent = function(html) {
      editor.innerHTML = html || '';
      notifyChange();
      notifyActiveCommands();
    };

    window.clearEditor = function() {
      editor.innerHTML = '';
      try {
        window.localStorage.removeItem('rn_lekha_doc');
      } catch (e) {}
      notifyChange();
      notifyActiveCommands();
    };

    window.updateThemeColors = function(colors) {
      if (!colors) return;
      document.body.style.backgroundColor = colors.background;
      document.body.style.color = colors.text;
      var style = document.getElementById('theme-override');
      if (!style) {
        style = document.createElement('style');
        style.id = 'theme-override';
        document.head.appendChild(style);
      }
      var isDarkTheme = colors.background === '#09090b';
      style.innerHTML =
        '#editor:empty:before { color: ' + colors.placeholder + ' !important; }' +
        'h1, h2, h3 { color: ' + colors.text + ' !important; }' +
        'hr { border-top-color: ' + colors.border + ' !important; }' +
        'a { color: ' + (isDarkTheme ? '#818cf8' : '#4f46e5') + ' !important; }' +
        'blockquote { border-left-color: ' + colors.blockquoteBorder + ' !important; background: ' + colors.blockquoteBg + ' !important; color: ' + colors.blockquoteText + ' !important; }' +
        'pre { background: ' + colors.codeBg + ' !important; border-color: ' + colors.codeBorder + ' !important; color: ' + colors.text + ' !important; }' +
        'code { background: ' + colors.codeBg + ' !important; color: ' + colors.codeText + ' !important; }' +
        '.lekha-slash-dropdown { background: ' + (isDarkTheme ? '#18181b' : '#ffffff') + ' !important; border-color: ' + (isDarkTheme ? '#27272a' : '#e2e8f0') + ' !important; }' +
        '.notion-bookmark { background: ' + (isDarkTheme ? '#18181b' : '#ffffff') + ' !important; border-color: ' + colors.border + ' !important; color: ' + colors.text + ' !important; }' +
        '.notion-bookmark-title { color: ' + colors.text + ' !important; }' +
        '.notion-bookmark-thumb { background: ' + (isDarkTheme ? '#27272a' : '#f1f5f9') + ' !important; }';
    };

    setTimeout(function() {
      notifyChange();
      notifyActiveCommands();
    }, 300);
  </script>
</body>
</html>`;
}
