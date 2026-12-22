import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    base: demo ? './' : '/',
    define: { __DEMO__: JSON.stringify(demo) },
    plugins: [react(), demo && {
      name: 'onizleme',
      transformIndexHtml: { order: 'post' as const, handler: (h: string) => h.replace('type="module" crossorigin', 'defer').replace('rel="stylesheet" crossorigin', 'rel="stylesheet"').replace('</title>', '</title>\n<meta name="claude:search" content="GamePass, Steam benzeri bağımsız oyun mağazasının tıklanabilir önizlemesi. Hesap aç, geliştirici olarak oyun sayfası hazırlayıp yayınla, $1.000 demo krediyle oyun al. Koyu lacivert mağaza arayüzü.">') },
    }],
    build: { outDir: demo ? 'dist-demo' : 'dist', emptyOutDir: true, ...(demo && { assetsInlineLimit: 100_000, rollupOptions: { output: { format: 'iife' as const } } }) },
    server: { port: 5173, host: true, proxy: Object.fromEntries(['/api', '/media', '/play'].map(p => [p, 'http://localhost:8787'])) },
  };
});
