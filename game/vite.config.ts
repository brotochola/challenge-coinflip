import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/**
 * Puts the stylesheet of the first screen inside the HTML. A linked one costs one more trip before the
 * loading screen can be painted, and on a slow network that trip is the longest wait of the first paint.
 * The styles of chunks that load later stay in their own files.
 */
function inlineFirstStyles(): Plugin {
  return {
    name: 'inline-first-styles',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return;
      let html = String(page.source);
      for (const [fileName, file] of Object.entries(bundle)) {
        if (file.type !== 'asset' || !fileName.endsWith('.css')) continue;
        const link = new RegExp(`<link rel="stylesheet"[^>]*href="/${fileName}"[^>]*>`);
        if (!link.test(html)) continue;
        // The urls inside start at the root, so they work from the page as well.
        html = html.replace(link, () => `<style>${String(file.source)}</style>`);
        delete bundle[fileName];
      }
      page.source = html;
    },
  };
}

export default defineConfig({
  plugins: [inlineFirstStyles()],
});
