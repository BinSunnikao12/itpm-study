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
const COMMUNITY_FILE = path.join(DATA, 'community.json');
const maxBytes = 1800000;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8'
};
const files = new Map();
function register(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const filename = path.join(dir, item.name);
    if (item.isDirectory()) register(filename);
    const type = types[path.extname(filename)];
    if (!item.isFile() || !type) continue;
    const bytes = fs.readFileSync(filename);
    const gzip = type.includes('utf-8') && bytes.length > 1500 ? gzipSync(bytes) : null;
    const etag = 'W/"' + createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '"';
    files.set('/' + path.relative(ROOT, filename).split(path.sep).join('/'), { bytes, type, etag, gzip });
  }
}
register(ROOT);
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });

const defaultCommunity = {
  topics: [
    {
      id: 'topic-evm', slug: 'evm-and-critical-path', category: '知识点讨论',
      title: '挣值分析、关键路径和三点估算怎么区分？',
      summary: '把 PV、EV、AC、BAC、EAC、CPI、SPI 和关键路径放在同一张复习框架里。',
      tags: ['挣值分析', '关键路径', '项目进度管理'],
      author: '高项备考社区', createdAt: '2026-12-22T00:00:00.000Z', replies: 0,
      body: '综合知识中，成本和进度题通常会把多个指标放在同一个项目背景里。建议先确认 PV、EV、AC、BAC 的含义，再计算 CV、SV、CPI、SPI，最后根据题目说明选择 EAC 公式。涉及网络图时，先做正推和反推，再判断关键路径、总时差和自由时差。'
    },
    {
      id: 'topic-case-essay', slug: 'case-analysis-and-essay', category: '案例与论文',
      title: '高项案例分析和论文写作如何一起准备？',
      summary: '从案例小问提取管理动作，再把项目背景、职责、过程和成效写进论文。',
      tags: ['案例分析', '论文写作', '项目绩效域'],
      author: '高项备考社区', createdAt: '2026-12-22T00:00:00.000Z', replies: 0,
      body: '案例分析重在根据材料定位问题、过程和管理动作。论文写作需要把同一套方法放进真实项目背景，写清自己的职责边界、判断依据、执行过程和结果证据。练习时可以先复盘案例，再把案例中的管理动作改写成论文段落。'
    },
    {
      id: 'topic-study-plan', slug: 'study-plan-and-wrong-book', category: '备考方法',
      title: '信息系统项目管理师备考计划和错题本怎么安排？',
      summary: '按章节建立知识框架，用历年题校验，再用错题本安排二次复习。',
      tags: ['备考计划', '错题本', '章节练习'],
      author: '高项备考社区', createdAt: '2026-12-22T00:00:00.000Z', replies: 0,
      body: '先用章节知识点建立整体框架，再按年份试卷检验综合应用能力。错题需要记录错误原因、正确判断依据和下一次识别信号。距离考试较近时，可以把错题按项目范围、进度、成本、质量、资源、风险和干系人等主题重新分组。'
    }
  ]
};
let communityChain = Promise.resolve();
function readCommunity() {
  try {
    const data = JSON.parse(fs.readFileSync(COMMUNITY_FILE, 'utf8'));
    return { topics: Array.isArray(data.topics) ? data.topics : [] };
  } catch {
    fs.writeFileSync(COMMUNITY_FILE, JSON.stringify(defaultCommunity, null, 2), { mode: 0o600 });
    return structuredClone(defaultCommunity);
  }
}
function writeCommunity(data) {
  const tmp = COMMUNITY_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, COMMUNITY_FILE);
}
function communityOp(fn) {
  communityChain = communityChain.then(fn).catch(error => { communityChain = Promise.resolve(); throw error; });
  return communityChain;
}
async function readRequestJson(req, limit = 120000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('payload-too-large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
function publicTopic(topic) {
  return {
    id: topic.id, slug: topic.slug, category: topic.category, title: topic.title,
    summary: topic.summary, tags: topic.tags, author: topic.author,
    createdAt: topic.createdAt, replies: topic.replies || 0, body: topic.body
  };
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
    if (url.pathname === '/api/health') return json(res, 200, { ok: true, site: 'itpm-study' });
    if (url.pathname === '/api/progress') return await sync(req, res);
    if (url.pathname === '/api/community/topics' && req.method === 'GET') {
      const data = readCommunity();
      const category = url.searchParams.get('category');
      const query = (url.searchParams.get('q') || '').trim().toLowerCase();
      const topics = data.topics.filter(topic => {
        if (category && topic.category !== category) return false;
        if (!query) return true;
        return [topic.title, topic.summary, topic.body, ...(topic.tags || [])].join(' ').toLowerCase().includes(query);
      }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return json(res, 200, { topics: topics.map(publicTopic) });
    }
    if (url.pathname.startsWith('/api/community/topic/') && req.method === 'GET') {
      const slug = decodeURIComponent(url.pathname.slice('/api/community/topic/'.length));
      const topic = readCommunity().topics.find(item => item.slug === slug);
      if (!topic) return json(res, 404, { error: 'topic-not-found' });
      return json(res, 200, { topic: publicTopic(topic), replies: topic.replyItems || [] });
    }
    if (url.pathname === '/api/community/topic' && req.method === 'POST') {
      try {
        const body = await readRequestJson(req);
        const title = String(body.title || '').trim();
        const summary = String(body.summary || '').trim();
        const content = String(body.body || '').trim();
        const author = String(body.author || '学习者').trim().slice(0, 32) || '学习者';
        if (title.length < 6 || title.length > 100 || content.length < 20 || content.length > 8000) {
          return json(res, 400, { error: 'invalid-topic' });
        }
        const result = await communityOp(async () => {
          const data = readCommunity();
          const base = title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'topic';
          let slug = base;
          let index = 2;
          while (data.topics.some(item => item.slug === slug)) slug = `${base}-${index++}`;
          const topic = { id: `topic-${Date.now().toString(36)}`, slug, category: String(body.category || '学习交流').slice(0, 24), title, summary: summary.slice(0, 180), tags: Array.isArray(body.tags) ? body.tags.slice(0, 5).map(tag => String(tag).slice(0, 24)) : [], author, createdAt: new Date().toISOString(), replies: 0, body: content, replyItems: [] };
          data.topics.push(topic);
          writeCommunity(data);
          return publicTopic(topic);
        });
        return json(res, 201, { topic: result });
      } catch (error) {
        return json(res, 400, { error: error.message === 'payload-too-large' ? 'payload-too-large' : 'invalid-json' });
      }
    }
    const replyMatch = url.pathname.match(/^\/api\/community\/topic\/([^/]+)\/replies$/);
    if (replyMatch && req.method === 'POST') {
      try {
        const body = await readRequestJson(req);
        const content = String(body.body || '').trim();
        const author = String(body.author || '学习者').trim().slice(0, 32) || '学习者';
        if (content.length < 2 || content.length > 4000) return json(res, 400, { error: 'invalid-reply' });
        const result = await communityOp(async () => {
          const data = readCommunity();
          const topic = data.topics.find(item => item.slug === decodeURIComponent(replyMatch[1]));
          if (!topic) return null;
          topic.replyItems = Array.isArray(topic.replyItems) ? topic.replyItems : [];
          const reply = { id: `reply-${Date.now().toString(36)}`, author, body: content, createdAt: new Date().toISOString() };
          topic.replyItems.push(reply);
          topic.replies = topic.replyItems.length;
          writeCommunity(data);
          return reply;
        });
        if (!result) return json(res, 404, { error: 'topic-not-found' });
        return json(res, 201, { reply: result });
      } catch (error) {
        return json(res, 400, { error: error.message === 'payload-too-large' ? 'payload-too-large' : 'invalid-json' });
      }
    }
    const assetPath = url.pathname === '/' ? '/index.html'
      : url.pathname === '/community' ? '/community/index.html'
      : url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const asset = files.get(assetPath);
    if (asset && ['GET', 'HEAD'].includes(req.method)) return sendFile(req, res, asset);
    return json(res, 404, {});
  } catch (error) {
    console.error('Request failed', error.code || error.name);
    if (!res.headersSent) return json(res, 500, { error: 'storage' });
    res.end();
  }
});
server.requestTimeout = 30000;
server.listen(PORT, HOST, () => console.log('高项备考站 http://' + HOST + ':' + PORT));
