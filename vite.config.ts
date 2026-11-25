import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Dev server only: the force lab lists, reads and saves its scenarios as files in lab/scenarios
 * (each one is also run as a test). GET /__lab/scenarios → names; GET or POST /__lab/scenarios/<name>.
 */
function labScenarios(): Plugin {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lab/scenarios');
  const NAME = /^[a-z0-9][a-z0-9-]{0,60}$/;
  return {
    name: 'geometrica-lab-scenarios',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab/scenarios', (req, res) => {
        const reply = (code: number, body: string) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(body);
        };
        const name = decodeURIComponent((req.url ?? '/').split('?')[0].replace(/^\//, '').replace(/\.json$/, ''));
        if (req.method === 'GET' && !name) {
          const names = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
          return reply(200, JSON.stringify(names));
        }
        if (!NAME.test(name)) return reply(400, JSON.stringify({ error: 'a scenario name is lowercase letters, digits and dashes' }));
        const file = path.join(dir, name + '.json');
        if (req.method === 'GET') return fs.existsSync(file) ? reply(200, fs.readFileSync(file, 'utf8')) : reply(404, '{}');
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => {
            try {
              const s = JSON.parse(body);
              s.name = name;
              fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
              reply(200, JSON.stringify({ ok: true, name }));
            } catch (e) {
              reply(400, JSON.stringify({ error: String(e) }));
            }
          });
          return;
        }
        reply(405, '{}');
      });
    },
  };
}

export default defineConfig({
  plugins: [labScenarios()],
  server: { port: 5173, strictPort: true },
  worker: { format: 'es' },
  // A test that takes 2 s alone can take 6 while every file runs at once (the sims are heavy), so the
  // default limit of 5 s failed a different test on each run: 20 s, as the heaviest tests already had.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
});
