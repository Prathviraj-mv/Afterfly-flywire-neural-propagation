// Tiny loopback server. Only public project files are served.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { spawn } from 'node:child_process';

const types = {
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream',
  '.json': 'application/json',
  '.txt': 'text/plain',
};
export function server() {
  return createServer(async (req, res) => {
    try {
      let path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/') path = '/index.html';
      if (
        !['GET', 'HEAD'].includes(req.method) ||
        !/^\/(?:index\.html|(?:assets|src|data)\/[A-Za-z0-9_-]+\.[a-z0-9]+)$/.test(path) ||
        !types[extname(path)]
      )
        throw Error();
      const data = await readFile(new URL('.' + path, import.meta.url));
      res.writeHead(200, {
        'Content-Type': types[extname(path)],
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
}

{
  const app = server();
  const port = Number(process.env.PORT || 4173);
  app.on('error', (err) => {
    if (err.code === 'EADDRINUSE') app.listen(0, '127.0.0.1');
    else throw err;
  });
  app.on('listening', () => {
    const url = 'http://127.0.0.1:' + app.address().port + '/';
    console.log('Afterfly  ·  ' + url + '  ·  Ctrl+C to stop');
    if (process.argv.includes('--open')) {
      const [program, args] =
        process.platform === 'win32'
          ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
          : process.platform === 'darwin'
            ? ['open', [url]]
            : ['xdg-open', [url]];
      spawn(program, args, { stdio: 'ignore', detached: true })
        .on('error', () => console.log('Open ' + url))
        .unref();
    }
  });
  app.listen(port, '127.0.0.1');
}
