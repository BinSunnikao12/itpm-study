'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');

const PORT = Number(process.env.PORT || 8900);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = path.join(__dirname, 'public');
const DATA = process.env.STATE_DIRECTORY || path.join(__dirname, 'state');
const pages = require('./community/views');
const {createForum} = require('./community/forum');
const maxBytes = 1800000;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8'
};
const files = new Map();
function assetFor(bytes,type) {
  const gzip = type.includes('utf-8') && bytes.length > 1500 ? gzipSync(bytes) : null;
  const etag = 'W/"' + createHash('sha256').update(bytes).digest('hex').slice(0,24) + '"';
  return {bytes,type,etag,gzip};
}
function register(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const filename = path.join(dir, item.name);
    if (item.isDirectory()) register(filename);
    const type = types[path.extname(filename)];
    if (!item.isFile() || !type) continue;
    const bytes = fs.readFileSync(filename);
    const key = '/' + path.relative(ROOT,filename).split(path.sep).join('/');
    files.set(key,assetFor(bytes,type));
  }
}
register(ROOT);
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });

const forum = createForum(DATA,json);
files.set('/sitemap.xml',assetFor(Buffer.from(pages.sitemap),types['.xml']));
files.set('/feed.xml',assetFor(Buffer.from(pages.feed),'application/rss+xml; charset=utf-8'));
files.set('/robots.txt',assetFor(Buffer.from(`User-agent: *
Allow: /
Disallow: /api/
Sitemap: ${pages.base}/sitemap.xml
`),types['.txt']));
const homepage = files.get('/index.html').bytes.toString('utf8').replaceAll('{{SITE_URL}}',pages.base);
files.set('/',assetFor(Buffer.from(homepage),types['.html']));
const verification = path.join(DATA,'indexnow.txt');
if (fs.existsSync(verification)) {
  const key = fs.readFileSync(verification,'utf8').trim();
  if (/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    files.set('/'+key+'.txt',assetFor(Buffer.from(key),types['.txt']));
  }
}

function redirect(res,location) {
  res.writeHead(301,{Location:location});
  res.end();
}

function json(res, status, object) {
  res.writeHead(status, { 'Content-Type': types['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(object));
}
function sendFile(req, res, file) {
  const compress = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = compress ? file.gzip : file.bytes;
  res.setHeader('ETag', file.etag);
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Vary', 'Accept-Encoding');
  if (req.headers['if-none-match'] === file.etag) {
    res.writeHead(304);
    return res.end();
  }
  if (compress) res.setHeader('Content-Encoding', 'gzip');
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// Preserve separate notes, attempts and drafts when multiple devices save together.
const limits = new Map();
setInterval(() => limits.clear(), 60000).unref();
async function sync(req, res) {
  const address = req.socket.remoteAddress;
  const count = (limits.get(address) || 0) + 1;
  limits.set(address, count);
  if (count > 320) return json(res, 429, { error: 'slow' });
  const token = req.headers['x-study-code'] || '';
  if (!/^[a-f0-9]{32}$/.test(token)) return json(res, 401, { error: 'code' });
  const name = createHash('sha256').update(token).digest('hex');
  const file = path.join(DATA, name + '.json');
  if (!['GET', 'POST'].includes(req.method)) return json(res, 405, {});
  let body;
  if (req.method === 'POST') {
    if (req.headers['content-type'] !== 'application/json') return json(res, 415, {});
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) return json(res, 413, {});
      chunks.push(chunk);
    }
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return json(res, 400, {});
    }
    if (!body || !body.changes || typeof body.changes !== 'object' || !Number.isSafeInteger(body.rev)) {
      return json(res, 400, {});
    }
  }
  // All read-modify-write work runs synchronously after the request body is read.
  const exists = fs.existsSync(file);
  const saved = exists ? JSON.parse(fs.readFileSync(file, 'utf8')) : { rev: 0, entries: {} };
  if (!body) return json(res, 200, saved);
  const changes = Object.entries(body.changes);
  if (!changes.length || changes.length > 3000) return json(res, 400, {});
  if (saved.rev !== body.rev) return json(res, 409, saved);
  for (const [key, entry] of changes) {
    if (!/^(attempt|mark|note|wrong|record|day|last|learn|focus):[a-zA-Z0-9_-]{1,80}$/.test(key)
        || !entry || !Number.isSafeInteger(entry.time) || !Object.hasOwn(entry, 'value')) {
      return json(res, 400, {});
    }
    saved.entries[key] = entry;
  }
  saved.rev++;
  const raw = JSON.stringify(saved);
  if (Buffer.byteLength(raw) > maxBytes) return json(res, 413, {});
  if (!exists && fs.readdirSync(DATA).length >= 3000) return json(res, 507, {});
  const disk = fs.statfsSync(DATA);
  if (disk.bavail * disk.bsize < 256 * 1024 * 1024) return json(res, 507, {});
  fs.writeFileSync(file + '.tmp', raw, {mode: 0o600});
  fs.renameSync(file + '.tmp', file);
  json(res, 200, { rev: saved.rev });
}

const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('X-Robots-Tag','noindex');
      if (url.pathname === '/api/health') return json(res,200,{ ok:true, site:'itpm-study' });
      if (url.pathname === '/api/progress') return await sync(req,res);
      if (url.pathname.startsWith('/api/community/')) return await forum.api(req,res,url);
      return json(res,404,{});
    }
    if (!['GET','HEAD'].includes(req.method)) return json(res,405,{});
    if (url.pathname === '/index.html') return redirect(res,'/');
    if (url.pathname === '/community' || url.pathname === '/community/index.html') {
      return redirect(res,'/community/'+url.search);
    }
    if (url.pathname.startsWith('/data/')) res.setHeader('X-Robots-Tag','noindex');
    const asset=files.get(url.pathname);
    if (asset) return sendFile(req,res,asset);
    const rendered=pages.render(forum,url);
    if (rendered?.redirect) return redirect(res,rendered.redirect);
    if (rendered?.html) return sendFile(req,res,assetFor(Buffer.from(rendered.html),types['.html']));
    return json(res,404,{});
  } catch (error) {
    console.error('Request failed', error.code || error.name);
    if (!res.headersSent) return json(res, 500, { error: 'storage' });
    res.end();
  }
});
server.requestTimeout = 30000;
server.listen(PORT, HOST, () => console.log('高项备考站 http://' + HOST + ':' + PORT));
