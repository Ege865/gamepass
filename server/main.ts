import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 8787);
const { app } = createApp({
  dataDir: resolve(process.env.DATA_DIR ?? 'data'),
  maxBuild: Number(process.env.MAX_BUILD_MB ?? 1024) * 1024 ** 2,
});
if (existsSync('dist/index.html')) {
  const page = readFileSync('dist/index.html', 'utf8');
  app.use('/assets/*', async (c, next) => { await next(); if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable'); });
  app.use('*', serveStatic({ root: 'dist' }));
  app.get('*', c => c.html(page));
}
// Büyük oyun dosyaları için istek süresi sınırı yok.
const server = serve({ fetch: app.fetch, port }, i => console.log(`GamePass hazır: http://localhost:${i.port}`));
if ('requestTimeout' in server) server.requestTimeout = 0;
