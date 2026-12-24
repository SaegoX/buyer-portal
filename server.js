import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.svg':'image/svg+xml','.json':'application/json','.pdf':'application/pdf'};
const port = Number(process.env.PORT ?? 4315);
createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  const type = types[extname(name)];
  if (type && /^[a-zA-Z0-9._-]+$/.test(name)) {
    try {
      const file = await readFile(new URL('./docs/' + name, import.meta.url));
      res.writeHead(200, {'Content-Type': type, 'Cache-Control':'no-store'});
      res.end(file);
      return;
    } catch { /* Missing asset */ }
  }
  res.writeHead(404);
  res.end('Not found');
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:' + port));
