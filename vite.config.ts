import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig(({ mode, isPreview }) => {
  if (mode !== 'alpha' || isPreview) return { base: './' };
  const core = resolve(process.env.ZEROWORD_EIGEN_BUILD ?? '.zeroword-engine/2.43.0/packages/core/dist');
  if (!existsSync(resolve(core, 'editor.css')) ||
      (!process.env.ZEROWORD_EIGEN_BUILD && !existsSync(resolve(core, 'zeroword-phase-4.1')))) {
    throw new Error('Run npm run setup:alpha to build the pinned editor.');
  }
  return {
    base: './',
    resolve: {
      alias: [
        { find: /^@docx-editor\.dev\/core$/, replacement: resolve(core, 'index.js') },
        { find: /^@docx-editor\.dev\/core\/styles\/editor\.css$/, replacement: resolve(core, 'editor.css') },
        { find: /^@docx-editor\.dev\/core\/([\w/-]+)$/, replacement: core + '/$1.js' },
      ],
      dedupe: ['react', 'react-dom'],
    },
  };
});
