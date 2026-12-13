import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../canvas');
const { preview } = await import(createRequire(join(root, 'package.json')).resolve('vite'));

export function inspect({ port = 5173, engine = 5080, outDir = 'dist' } = {}) {
  return preview({
    root, configFile: false, publicDir: false, build: { outDir },
    plugins: [{
      name: 'inspection',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!/^((127\.0\.0\.1)|(localhost))(:\d+)?$/.test(req.headers.host ?? '')) {
            res.writeHead(403).end();
          } else if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405).end();
          } else next();
        });
      },
    }],
    preview: {
      host: '127.0.0.1', port, strictPort: true, cors: false,
      proxy: { '/engine/': { target: 'http://127.0.0.1:' + engine, ws: true, rewrite: path => path.slice(7) } },
    },
  });
}

if (import.meta.main) await inspect();
