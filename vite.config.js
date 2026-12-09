import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Local Vite middleware plugin that loads .env into process.env and serves /api/*.js
 * using Vercel-compatible (req, res) handler signatures.
 * @returns {import('vite').Plugin}
 */
function localApiPlugin() {
  return {
    name: 'planops-local-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(env)) {
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          return next();
        }

        const cleanPath = req.url.split('?')[0].replace(/^\/api\//, '');
        const handlerName = cleanPath.replace(/\.js$/, '');
        if (!handlerName || handlerName.includes('/') || handlerName.includes('..')) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'API route not found.' }));
          return;
        }

        const handlerFile = path.resolve(process.cwd(), 'api', `${handlerName}.js`);
        if (!fs.existsSync(handlerFile)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: `API route /api/${handlerName} not found.` }));
          return;
        }

        // Attach Vercel-style helper methods to Node's ServerResponse
        res.status = (code) => {
          res.statusCode = code;
          return res;
        };
        res.json = (data) => {
          if (!res.headersSent) {
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(JSON.stringify(data));
          return res;
        };
        res.send = (data) => {
          if (typeof data === 'object' && data !== null && !Buffer.isBuffer(data)) {
            return res.json(data);
          }
          res.end(data);
          return res;
        };

        try {
          const stat = fs.statSync(handlerFile);
          const moduleUrl = `${pathToFileURL(handlerFile).href}?t=${stat.mtimeMs}`;
          const mod = await import(moduleUrl);
          if (typeof mod.default !== 'function') {
            res.status(500).json({ ok: false, error: `Handler /api/${handlerName} has no default export.` });
            return;
          }
          await mod.default(req, res);
        } catch (err) {
          console.error(`[planops-local-api] Error in /api/${handlerName}:`, err);
          if (!res.writableEnded) {
            res.status(500).json({ ok: false, error: err?.message || 'Internal server error.' });
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
});
