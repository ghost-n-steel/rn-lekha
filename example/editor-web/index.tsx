import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdvancedEditor } from './AdvancedEditor';

declare global {
  interface Window {
    contentInjected: boolean | undefined;
    dynamicHeight: boolean | undefined;
  }
}

const contentInjected = () => window.contentInjected;
let interval: any;
interval = setInterval(() => {
  if (!contentInjected()) return;
  const container = document.getElementById('root');
  if (container) {
    const root = createRoot(container);
    root.render(<AdvancedEditor />);
  }
  clearInterval(interval);
}, 1);
