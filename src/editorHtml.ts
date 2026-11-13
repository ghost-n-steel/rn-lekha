export function generateEditorHtml(
  content: string = '',
  placeholder: string = 'Start typing...',
  customCss: string = '',
  readOnly: boolean = false
): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      padding: 16px 16px 120px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 16px;
      line-height: 1.6;
      color: #18181b;
      background-color: #ffffff;
      min-height: 100vh;
    }
    #editor {
      outline: none;
      min-height: 70vh;
      -webkit-user-select: text;
      user-select: text;
    }
    #editor:empty:before {
      content: "${placeholder}";
      color: #a1a1aa;
      pointer-events: none;
    }
    h1 { font-size: 24px; margin: 16px 0 8px; font-weight: 700; color: #09090b; }
    h2 { font-size: 19px; margin: 14px 0 6px; font-weight: 600; color: #18181b; }
    h3 { font-size: 16px; margin: 10px 0 4px; font-weight: 600; color: #27272a; }
    p { margin: 8px 0; }
    blockquote {
      border-left: 3px solid #6366f1;
      margin: 12px 0;
      padding: 6px 12px;
      color: #4338ca;
      background: #f5f3ff;
      border-radius: 0 6px 6px 0;
      font-style: italic;
    }
    ul, ol { padding-left: 22px; margin: 8px 0; }
    li { margin-bottom: 4px; }
    pre {
      background: #f4f4f5;
      padding: 10px 12px;
      border-radius: 6px;
      font-family: monospace;
      font-size: 13px;
      overflow-x: auto;
      border: 1px solid #e4e4e7;
    }
    code {
      background: #f4f4f5;
      padding: 2px 5px;
      border-radius: 4px;
      font-family: monospace;
      font-size: 14px;
      color: #be185d;
    }
    ${customCss}
  </style>
</head>
<body>
  <div id="editor" contenteditable="${!readOnly}">${content}</div>

  <script>
    const editor = document.getElementById('editor');
    let savedRange = null;

    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (editor.contains(range.commonAncestorContainer) || editor === range.commonAncestorContainer) {
          savedRange = range.cloneRange();
        }
      }
    });

    function restoreSelection() {
      if (savedRange) {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
    }

    function notifyChange() {
      const text = editor.innerText || '';
      const words = text.trim() ? text.trim().split(/\\s+/).length : 0;
      const chars = text.length;

      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'CONTENT_CHANGE',
          html: editor.innerHTML,
          stats: { words, chars }
        }));
      }
    }

    editor.addEventListener('input', notifyChange);

    window.formatDoc = function(cmd, val) {
      editor.focus();
      restoreSelection();
      document.execCommand(cmd, false, val || null);
      
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
      notifyChange();
    };

    window.undoDoc = function() {
      editor.focus();
      document.execCommand('undo', false, null);
      notifyChange();
    };

    window.redoDoc = function() {
      editor.focus();
      document.execCommand('redo', false, null);
      notifyChange();
    };

    window.insertBlockquote = function() {
      editor.focus();
      restoreSelection();
      document.execCommand('formatBlock', false, 'blockquote');
      notifyChange();
    };

    window.insertCodeBlock = function() {
      editor.focus();
      restoreSelection();
      document.execCommand('formatBlock', false, 'pre');
      notifyChange();
    };

    window.setEditorContent = function(html) {
      editor.innerHTML = html;
      notifyChange();
    };

    setTimeout(notifyChange, 300);
  </script>
</body>
</html>`;
}
