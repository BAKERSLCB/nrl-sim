// Serve both the normal game and the actual Pages handler on loopback.
// Keep local secrets out of Vite's file server, client env and all files.
import { createServer } from 'node:http';
import { createServer as vite } from 'vite';
import { handleSave } from './web-saves/endpoint';
import { onRequest } from '../functions/api/web-account';

const key = process.env.LOCAL_COACH_KEY;
delete process.env.LOCAL_COACH_KEY;
if (!key) throw new Error('Start the local stack first');
const origin = 'http://127.0.0.1:5179';
const app = await vite({ server: { middlewareMode: true, hmr: false, fs: { deny: ['**/*.local', '.env', '.env.*', '*.{crt,pem}', '**/.git/**'] } } });
createServer(async (req, res) => {
  if (req.headers.host !== '127.0.0.1:5179') { res.writeHead(403).end(); return; }
  if (process.env.VITE_WEB_SAVES === '1' && req.url?.startsWith('/api/web-saves')) {
    // Stream the body into the bounded reader instead of buffering it here.
    const options: RequestInit & {duplex: 'half'} = {
      method: req.method ?? 'GET', headers: new Headers(req.headers as Record<string,string>), duplex: 'half',
      ...(req.method === 'POST' ? { body: req as unknown as BodyInit } : {}),
    };
    const result = await handleSave(new Request(origin + req.url, options), key);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
    return;
  }
  if (!req.url?.startsWith('/api/web-account')) return app.middlewares(req, res);
  let data = '';
  for await (const chunk of req) data += chunk;
  const request = new Request(origin + req.url, {
    method: req.method ?? 'GET', headers: new Headers(req.headers as Record<string,string>),
    ...(data ? { body: data } : {}),
  });
  const result = await onRequest({ request, env: { WEB_ACCOUNT_ORIGIN: origin, SUPABASE_SERVICE_ROLE_KEY: key } });
  res.writeHead(result.status, { ...Object.fromEntries(result.headers), 'set-cookie': result.headers.getSetCookie() });
  res.end(await result.text());
}).listen(5179, '127.0.0.1', () => console.log(origin));
