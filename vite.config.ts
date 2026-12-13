import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function offlineCspPlugin(): Plugin {
  return {
    name: 'block-jam-offline-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const cspMeta =
        '  <meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; connect-src \'self\'; worker-src \'self\' blob:; object-src \'none\'; base-uri \'self\'; form-action \'self\'">\n';
      return html.replace('</head>', `${cspMeta}</head>`);
    },
  };
}

/**
 * Dev server only: POST /__save-level stores a generated adventure level as public/levels/NNNN.json,
 * so it can be committed. Only accepts connections from this machine and never overwrites existing files.
 */
function levelSavePlugin(): Plugin {
  const LOCAL = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
  const MAX_BYTES = 500_000;
  return {
    name: 'block-jam-level-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save-level', (req, res) => {
        const addr = req.socket.remoteAddress ?? '';
        if (req.method !== 'POST' || !LOCAL.includes(addr)) {
          res.statusCode = 403;
          res.end('forbidden');
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', (c: Buffer) => {
          size += c.length;
          if (size <= MAX_BYTES) chunks.push(c);
        });
        req.on('end', () => {
          try {
            if (size > MAX_BYTES) throw new Error('too large');
            const body = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
            const index = Number(body.index);
            if (!Number.isInteger(index) || index < 1 || index > 9999 || !body.level) throw new Error('bad request');
            const dir = path.resolve(process.cwd(), 'public', 'levels');
            fs.mkdirSync(dir, { recursive: true });
            const file = path.join(dir, `${String(index).padStart(4, '0')}.json`);
            if (fs.existsSync(file)) {
              res.statusCode = 200;
              res.end('exists');
              return;
            }
            fs.writeFileSync(file, `${JSON.stringify(body)}\n`, 'utf-8');
            res.statusCode = 201;
            res.end('saved');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      strategies: 'generateSW',
      injectRegister: false,
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,webmanifest}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
      devOptions: {
        enabled: false,
      },
    }),
    offlineCspPlugin(),
    levelSavePlugin(),
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
