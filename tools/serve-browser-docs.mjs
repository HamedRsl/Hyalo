// Serve a production-prerendered docs build for the browser suites.
// HYALO_DOCS_DIR defaults to dist/docs/browser; PORT defaults to 4271.
// Use only the loopback interface; the base href determines the mount path.
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const root = await realpath(resolve(process.env.HYALO_DOCS_DIR ?? 'dist/docs/browser'));
const index = await readFile(join(root, 'index.html'), 'utf8');
const base = index.match(/<base\s+href=["']([^"']+)["']/i)?.[1] ?? '/';
if (!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(base))
  throw new Error('Expected an absolute local docs base href ending in /.');
const prefix = base.slice(0, -1);
const port = Number(process.env.PORT ?? 4271);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT.');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
};
const withinRoot = (path) => path === root || path.startsWith(root + sep);

const server = createServer(async (request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method))
      return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const url = new URL(request.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    if (/[\\\u0000:]/.test(pathname)) return response.writeHead(400).end();
    if (prefix && pathname === prefix) return response.writeHead(308, { Location: base }).end();
    if (prefix && !pathname.startsWith(base)) return response.writeHead(404).end();
    const relative = prefix ? pathname.slice(prefix.length) : pathname;
    let path = resolve(root, '.' + relative);
    if (!withinRoot(path)) return response.writeHead(403).end();
    let info = await stat(path);
    if (info.isDirectory()) path = join(path, 'index.html');
    // Resolve links and junctions too: the server must never serve outside the docs build.
    path = await realpath(path);
    if (!withinRoot(path)) return response.writeHead(403).end();
    info = await stat(path);
    if (!info.isFile()) return response.writeHead(404).end();
    const body = request.method === 'HEAD' ? undefined : await readFile(path);
    response
      .writeHead(200, {
        'Content-Type': mime[extname(path).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': body?.byteLength ?? info.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .end(body);
  } catch (error) {
    if (response.headersSent) return response.destroy();
    if (error instanceof URIError) return response.writeHead(400).end();
    if (['ENOENT', 'ENOTDIR'].includes(error?.code)) return response.writeHead(404).end();
    if (['EACCES', 'EPERM'].includes(error?.code)) return response.writeHead(403).end();
    response.writeHead(500).end();
  }
});

// Browsers may preload dozens of chunks concurrently. A larger pending socket
// queue avoids connection refusals from a tiny development-server backlog.
server.listen({ host: '127.0.0.1', port, backlog: 256 }, () => {
  console.log(`Serving browser docs: http://127.0.0.1:${server.address().port}${base}`);
});
