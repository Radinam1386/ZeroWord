import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const candidate = process.env.ZEROWORD_EIGEN_BUILD;

export default defineConfig({
  resolve: {
    alias: candidate ? [
      { find: /^@docx-editor\.dev\/core$/, replacement: resolve(candidate, 'index.js') },
      { find: /^@docx-editor\.dev\/core\/styles\/editor\.css$/, replacement: resolve(candidate, 'editor.css') },
      { find: /^@docx-editor\.dev\/core\/([\w/-]+)$/, replacement: resolve(candidate) + '/$1.js' },
    ] : [],
  },
});
