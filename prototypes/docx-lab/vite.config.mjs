import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const candidate = process.env.ZEROWORD_EIGEN_BUILD;

export default {
  build: {
    rollupOptions: {
      input: {
        lab: fileURLToPath(new URL('index.html', import.meta.url)),
        preview: fileURLToPath(new URL('preview.html', import.meta.url)),
      },
    },
  },
  resolve: {
    alias: candidate ? [
      { find: /^@docx-editor\.dev\/core$/, replacement: resolve(candidate, 'index.js') },
      { find: /^@docx-editor\.dev\/core\/styles\/editor\.css$/, replacement: resolve(candidate, 'editor.css') },
      { find: /^@docx-editor\.dev\/core\/([\w/-]+)$/, replacement: resolve(candidate) + '/$1.js' },
    ] : [],
  },
};
