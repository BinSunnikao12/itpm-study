'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { articles, categories } = require('./library');

const subject = new Map([...articles.values()].map(article => [article.topic, article]));
const starterTopics = require('./starters.json');
const urlFor = slug => subject.get(slug)?.url || `/community/topic/${encodeURIComponent(slug)}.html`;
const fields = `t.id, t.slug, t.title, t.category, t.summary, t.tags, t.author, t.createdAt, t.body,
  (SELECT COUNT(*) FROM replies r WHERE r.slug=t.slug) AS replies`;

function topic(row) {
  return { ...row, tags: JSON.parse(row.tags), url: urlFor(row.slug) };
}
function text(value) {
  return typeof value === 'string'
    ? value
        .normalize('NFC')
        .trim()
        .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
    : '';
}

function createForum(directory, json) {
  const db = new DatabaseSync(path.join(directory, 'community.sqlite'));
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT NOT NULL UNIQUE, slug TEXT PRIMARY KEY, category TEXT NOT NULL,
      title TEXT NOT NULL, summary TEXT NOT NULL, tags TEXT NOT NULL,
      author TEXT NOT NULL, createdAt TEXT NOT NULL, body TEXT NOT NULL,
      owner TEXT, operation TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS replies (
      id TEXT PRIMARY KEY, slug TEXT NOT NULL REFERENCES topics(slug),
      author TEXT NOT NULL, createdAt TEXT NOT NULL, body TEXT NOT NULL,
      owner TEXT, operation TEXT UNIQUE
    );
    CREATE INDEX IF NOT EXISTS reply_order ON replies(slug,createdAt);
    CREATE INDEX IF NOT EXISTS topic_order ON topics(createdAt DESC);
  `);
  const insert = db.prepare('INSERT INTO topics VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const addReply = db.prepare('INSERT INTO replies VALUES (?,?,?,?,?,?,?)');
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    const original = path.join(directory, 'community.json');
    const initial = fs.existsSync(original)
      ? JSON.parse(fs.readFileSync(original, 'utf8')).topics
      : starterTopics;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const post of initial) {
        insert.run(
          post.id,
          post.slug,
          post.category,
          post.title,
          post.summary,
          JSON.stringify(post.tags || []),
          post.author,
          post.createdAt,
          post.body,
          null,
          null
        );
        for (const reply of post.replyItems || []) {
          addReply.run(reply.id, post.slug, reply.author, reply.createdAt, reply.body, null, null);
        }
      }
      db.exec('PRAGMA user_version = 1; COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const load = db.prepare(`SELECT ${fields} FROM topics t WHERE slug=?`);
  const listReplies = db.prepare(
    'SELECT id,author,createdAt,body FROM replies WHERE slug=? ORDER BY createdAt,rowid'
  );
  function find(slug) {
    const row = load.get(slug);
    if (row) return topic(row);
    const article = subject.get(slug);
    if (!article) return null;
    return {
      id: 'article-' + article.slug,
      slug,
      url: article.url,
      category: article.kind,
      title: article.title,
      summary: article.lead,
      tags: [],
      author: '高项备考社区',
      body: article.lead,
      replies: 0,
    };
  }
  function list(query = '', category = '', page = 1, limit = 15) {
    const filter = `WHERE (t.id NOT LIKE 'article-%' OR EXISTS (SELECT 1 FROM replies WHERE slug=t.slug))
      AND (?='' OR category=?)
      AND (?='' OR instr(lower(title||' '||summary||' '||body||' '||tags), ?) > 0
        OR EXISTS (SELECT 1 FROM replies WHERE slug=t.slug AND instr(lower(body),?) > 0))`;
    const term = query.toLowerCase().trim().slice(0, 100);
    const args = [category, category, term, term, term];
    const total = db.prepare(`SELECT COUNT(*) AS n FROM topics t ${filter}`).get(...args).n;
    const rows = db
      .prepare(
        `SELECT ${fields} FROM topics t ${filter}
      ORDER BY max(t.createdAt, coalesce((SELECT max(createdAt) FROM replies WHERE slug=t.slug),'')) DESC, t.rowid
      LIMIT ? OFFSET ?`
      )
      .all(...args, limit, (page - 1) * limit);
    return { total, topics: rows.map(topic) };
  }

  const limits = new Map();
  setInterval(() => limits.clear(), 60000).unref();
  async function api(req, res, url) {
    const parts = url.pathname.match(/^\/api\/community\/topic\/([^/]+)(?:\/(replies))?$/);
    const isList = url.pathname === '/api/community/topics';
    const isNew = url.pathname === '/api/community/topic';
    let slug;
    try {
      if (parts) slug = decodeURIComponent(parts[1]);
    } catch {
      return json(res, 400, { error: 'invalid-path' });
    }
    const parent = slug && find(slug);
    if (req.method === 'GET' && isList) {
      const page = Math.max(1, Math.min(100000, Number.parseInt(url.searchParams.get('page'), 10) || 1));
      return json(
        res,
        200,
        list(url.searchParams.get('q') || '', url.searchParams.get('category') || '', page)
      );
    }
    if (req.method === 'GET' && parent) {
      return json(res, 200, { topic: parent, replies: listReplies.all(slug) });
    }
    if (!isNew && !parent) return json(res, 404, { error: 'topic-not-found' });
    const isReply = parts?.[2] === 'replies';
    if (!['POST', 'DELETE'].includes(req.method)) return json(res, 405, {});
    if (
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.headers.origin &&
        req.headers.origin !== `http://${req.headers.host}` &&
        req.headers.origin !== `https://${req.headers.host}`)
    )
      return json(res, 403, { error: 'origin' });
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return json(res, 415, {});
    const source = req.socket.remoteAddress;
    const n = (limits.get(source) || 0) + 1;
    limits.set(source, n);
    if (n > 16) return json(res, 429, { error: 'slow' });
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 45000) return json(res, 413, {});
      chunks.push(chunk);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return json(res, 400, { error: 'invalid-json' });
    }
    if (!input || typeof input !== 'object') return json(res, 400, {});
    const secret = req.headers['x-post-key'] || '';
    const owner = /^[a-f0-9]{32}$/.test(secret) ? createHash('sha256').update(secret).digest('hex') : null;
    if (req.method === 'DELETE') {
      if (!owner || !parent) return json(res, 403, {});
      if (!isReply && find(slug)?.replies) return json(res, 409, { error: 'has-replies' });
      const result = isReply
        ? db.prepare('DELETE FROM replies WHERE id=? AND slug=? AND owner=?').run(text(input.id), slug, owner)
        : db.prepare('DELETE FROM topics WHERE slug=? AND owner=?').run(slug, owner);
      return result.changes ? json(res, 200, { ok: true }) : json(res, 403, { error: 'owner' });
    }
    if (!isNew && !isReply) return json(res, 405, {});
    const content = text(input.body);
    const author = text(input.author) || '学习者';
    if (author.length > 32 || /[\r\n]/.test(author) || author === '高项备考社区')
      return json(res, 400, { error: 'author' });
    if (content.length < (isNew ? 20 : 2) || content.length > (isNew ? 8000 : 4000)) {
      return json(res, 400, { error: isNew ? 'invalid-topic' : 'invalid-reply' });
    }
    const title = text(input.title);
    if (isNew && (title.length < 6 || title.length > 100 || /[\r\n]/.test(title)))
      return json(res, 400, { error: 'invalid-topic' });
    if (/(https?:\/\/|www\.|[a-f0-9]{32}\b)/i.test([author, title, content, text(input.summary)].join(' '))) {
      return json(res, 400, { error: 'links' });
    }
    const operation = owner && /^[a-f0-9]{32}$/.test(input.operation) ? owner + ':' + input.operation : null;
    const created = new Date().toISOString();
    if (isNew) {
      const existing = operation && db.prepare('SELECT slug FROM topics WHERE operation=?').get(operation);
      if (existing) return json(res, 200, { topic: find(existing.slug) });
      const category = categories.includes(input.category) ? input.category : '学习交流';
      const tags = Array.isArray(input.tags) ? input.tags.slice(0, 5).map(t => text(t).slice(0, 24)) : [];
      const id = randomUUID();
      const name = 'post-' + id;
      insert.run(
        id,
        name,
        category,
        title,
        (text(input.summary) || content).slice(0, 160),
        JSON.stringify(tags),
        author,
        created,
        content,
        owner,
        operation
      );
      return json(res, 201, { topic: find(name) });
    }
    const existing =
      operation && db.prepare('SELECT id,author,createdAt,body FROM replies WHERE operation=?').get(operation);
    if (existing) return json(res, 200, { reply: existing });
    const id = randomUUID();
    // Recheck the parent after the asynchronous upload. The original author
    // might have removed it or another reader might have replied first.
    const target = find(slug);
    if (!target) return json(res, 404, { error: 'topic-not-found' });
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!target.createdAt) {
        insert.run(
          target.id,
          slug,
          target.category,
          target.title,
          target.summary,
          '[]',
          target.author,
          created,
          target.body,
          null,
          null
        );
      }
      addReply.run(id, slug, author, created, content, owner, operation);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return json(res, 201, { reply: { id, author, createdAt: created, body: content } });
  }
  return { api, find, list, replies: slug => listReplies.all(slug) };
}

module.exports = { createForum };
