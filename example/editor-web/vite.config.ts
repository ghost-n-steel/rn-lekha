import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { getLekhaThemeCss } from '../../src/lekhaTheme';

function bakeLekhaBaseCss(): Plugin {
  return {
    name: 'bake-lekha-base-css',
    transformIndexHtml(html) {
      const baseCss = getLekhaThemeCss(false, { isMobile: false });
      const styleTag = `<style id="rn-lekha-base-css">${baseCss}</style>`;
      return html.replace('</head>', `    ${styleTag}\n  </head>`);
    },
  };
}

export default defineConfig({
  root: 'editor-web',
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  resolve: {
    alias: [
      {
        find: '@10play/tentap-editor',
        replacement: '@10play/tentap-editor/web',
      },
      {
        find: '@tiptap/pm/view',
        replacement: '@10play/tentap-editor/web',
      },
      {
        find: '@tiptap/pm/state',
        replacement: '@10play/tentap-editor/web',
      },
    ],
  },
  plugins: [react(), bakeLekhaBaseCss(), viteSingleFile()],
});
