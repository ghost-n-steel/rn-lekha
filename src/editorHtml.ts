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
    pre {
      background: ${themeColors.codeBg};
      padding: 10px 12px;
      border-radius: 6px;
      font-family: monospace;
      font-size: 13px;
      overflow-x: auto;
      border: 1px solid ${themeColors.codeBorder};
      color: ${themeColors.text};
    }
    code {
      background: ${themeColors.codeBg};
      padding: 2px 5px;
      border-radius: 4px;
      font-family: monospace;
      font-size: 14px;
      color: ${themeColors.codeText};
    }
    ${customCss}
  </style>
</head>
<body>
  <div id="editor" contenteditable="${!readOnly}">${content}</div>

  <script>
    var editor = document.getElementById('editor');
    var savedRange = null;
    var lastCommandsJson = '';

    function getActiveCommands() {
      var cmds = [];
      try {
        if (document.queryCommandState('bold')) cmds.push('bold');
        if (document.queryCommandState('italic')) cmds.push('italic');
        if (document.queryCommandState('underline')) cmds.push('underline');
        if (document.queryCommandState('strikeThrough')) cmds.push('strikeThrough');
        if (document.queryCommandState('insertUnorderedList')) cmds.push('ul');
        if (document.queryCommandState('insertOrderedList')) cmds.push('ol');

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
              if ((tag === 'pre' || tag === 'code') && cmds.indexOf('code') === -1) cmds.push('code');
              if (tag === 'a' && cmds.indexOf('link') === -1) cmds.push('link');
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

    function handleMarkdownShortcut() {
      try {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var range = sel.getRangeAt(0);
        var node = range.startContainer;
        if (!node || node.nodeType !== 3) return;

        var text = node.textContent || '';
        var m = text.match(/^(\\s*)(#{1,6}|>|-|\\*|1\\.)(\\s|\\u00A0)/);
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

        if (!tag && !cmd) return;

        var matchLen = m[0].length;
        var delRange = document.createRange();
        delRange.setStart(node, 0);
        delRange.setEnd(node, matchLen);
        sel.removeAllRanges();
        sel.addRange(delRange);
        document.execCommand('delete', false, null);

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
      notifyChange();
      notifyActiveCommands();
    });

    editor.addEventListener('keyup', function(e) {
      if (e.key === ' ' || e.keyCode === 32 || e.keyCode === 229) {
        handleMarkdownShortcut();
      }
    });

    window.formatDoc = function(cmd, val) {
      editor.focus();
      restoreSelection();
      try {
        document.execCommand(cmd, false, val || null);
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

    window.insertCodeBlock = function() {
      editor.focus();
      restoreSelection();
      try {
        document.execCommand('formatBlock', false, '<pre>');
      } catch (e) {
        document.execCommand('formatBlock', false, 'pre');
      }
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

    window.setEditorContent = function(html) {
      editor.innerHTML = html;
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
