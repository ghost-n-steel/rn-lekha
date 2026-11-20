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
      padding: 16px 16px 120px 16px;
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
    p { margin: 8px 0; }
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

    /* Structured Code Block with Header */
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
    .code-lang {
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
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
    ${customCss}
  </style>
</head>
<body>
  <div id="editor" contenteditable="${!readOnly}">${content}</div>

  <script>
    var editor = document.getElementById('editor');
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
          var rect = range.getBoundingClientRect();
          var pRect = (node.parentElement || editor).getBoundingClientRect();
          var sTop = Math.round(rect.top || pRect.top || 30);
          var sBottom = Math.round(rect.bottom || (pRect.top ? pRect.top + 24 : 50));
          var sLeft = Math.round(rect.left || pRect.left || 16);
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'SLASH_COMMAND',
              active: true,
              query: query,
              rect: {
                top: sTop,
                bottom: sBottom,
                left: sLeft
              }
            }));
          }
          return;
        }
      }

      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'SLASH_COMMAND',
          active: false
        }));
      }
    }

    // Markdown Shortcut Handler (Headings, Lists, Quotes, Divider, Code, Tasks, Inline Code)
    function handleMarkdownShortcut() {
      try {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var range = sel.getRangeAt(0);
        var node = range.startContainer;
        if (!node || node.nodeType !== 3) return;

        var text = node.textContent || '';

        // 1. Code Block Trigger: triple-backtick or triple-single-quote
        var bt3 = String.fromCharCode(96, 96, 96);
        var cbRegex = new RegExp('^(\\s*)(?:' + bt3 + "|\'\'\')([a-zA-Z0-9_+-]*)(\\s|\\u00A0|$)");
        var cbMatch = text.match(cbRegex);
        if (cbMatch && (cbMatch[3] || text.length === cbMatch[0].length)) {
          var lang = (cbMatch[2] || 'code').toLowerCase();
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
        var m = text.match(/^(\\s*)(#{1,6}|>|-|\\*|1\\.|---|(?:\\[\\s?\\])|(?:-\\s*\\[\\s?\\]))(\\s|\\u00A0)/);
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

    editor.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        try {
          var sel = window.getSelection();
          if (sel && sel.rangeCount) {
            var range = sel.getRangeAt(0);
            var node = range.startContainer;
            if (node && node.nodeType === 3) {
              var text = node.textContent || '';
              var bt3 = String.fromCharCode(96, 96, 96);
              var cbRegex = new RegExp('^(\\s*)(?:' + bt3 + "|\'\'\')([a-zA-Z0-9_+-]*)$");
              var cbMatch = text.match(cbRegex);
              if (cbMatch) {
                e.preventDefault();
                var lang = (cbMatch[2] || 'code').toLowerCase();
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
      var language = (lang || 'code').toUpperCase();
      var initialCode = code || '';
      var blockHtml = '<div class="code-block-wrapper" data-lang="' + (lang || '') + '"><div class="code-block-header" contenteditable="false"><span class="code-lang">' + language + '</span><button class="copy-btn" onclick="copyCode(this)" type="button" contenteditable="false">Copy</button></div><pre><code contenteditable="true">' + (initialCode || '&nbsp;') + '</code></pre></div><p><br></p>';
      document.execCommand('insertHTML', false, blockHtml);
      notifyChange();
      notifyActiveCommands();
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
      var taskHtml = '<ul class="task-list"><li class="' + itemClass + '"><input type="checkbox" class="task-checkbox"' + isChecked + ' contenteditable="false" /><span class="task-text">' + (text || '&nbsp;') + '</span></li></ul><p><br></p>';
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
        var linkHtml = '<a href=\"' + url + '\" target=\"_blank\" rel=\"noopener noreferrer\">' + (text || url) + '</a>';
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
      var imgHtml = '<img src=\"' + url + '\" alt=\"' + (alt || '') + '\" style=\"max-width:100%; height:auto; border-radius:8px; margin:8px 0;\" />';
      document.execCommand('insertHTML', false, imgHtml);
      notifyChange();
      notifyActiveCommands();
    };

    window.insertSlashCommand = function(cmd) {
      editor.focus();
      restoreSelection();

      // Clear the slash and query from the text node
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        var range = sel.getRangeAt(0);
        var node = range.startContainer;
        if (node && node.nodeType === 3) {
          var txt = node.textContent || '';
          var sIdx = txt.lastIndexOf('/');
          if (sIdx !== -1) {
            node.textContent = txt.substring(0, sIdx);
          }
        }
      }

      if (cmd === 'h1' || cmd === 'h2' || cmd === 'h3') {
        window.formatDoc('formatBlock', '<' + cmd + '>');
      } else if (cmd === 'ul') {
        window.formatDoc('insertUnorderedList');
      } else if (cmd === 'ol') {
        window.formatDoc('insertOrderedList');
      } else if (cmd === 'blockquote') {
        window.insertBlockquote();
      } else if (cmd === 'code') {
        window.insertCodeBlock('js', '');
      } else if (cmd === 'hr') {
        window.insertHorizontalRule();
      } else if (cmd === 'task') {
        window.insertTaskItem();
      } else if (cmd === 'alignLeft' || cmd === 'alignCenter' || cmd === 'alignRight') {
        window.formatDoc(cmd);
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
        'code { background: ' + colors.codeBg + ' !important; color: ' + colors.codeText + ' !important; }';
    };

    setTimeout(function() {
      notifyChange();
      notifyActiveCommands();
    }, 300);
  </script>
</body>
</html>`;
}