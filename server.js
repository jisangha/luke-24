'use strict';
// 누가복음 24일 — 의존성 없는 작은 서버
// 이름별 읽음 기록, 모은 구절, 성경 본문(개역한글) 캐시를 맡는다.
//   node server.js          실제 사용
//   node server.js --demo   데이터가 비어 있으면 예시 참여자를 채워서 시작

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { makeIcs, TIMES } = require('./scripts/ics');

const PORT = Number(process.env.PORT) || 5173;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BIBLE_DIR = path.join(DATA_DIR, 'bible');
const CHAPTERS = 24;

fs.mkdirSync(BIBLE_DIR, { recursive: true });

let db = { users: {}, verses: [] };
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch {}
db.users ||= {};
db.verses ||= [];

let saveTimer;
function writeNow() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 150);
}

const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 20);
const keyOf = (s) => cleanName(s).toLowerCase();
const chapterOf = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= CHAPTERS ? n : null;
};
const newId = () => crypto.randomUUID().slice(0, 12);

function getUser(name, create) {
  const key = keyOf(name);
  if (!key) return null;
  if (!db.users[key] && create) {
    db.users[key] = { name: cleanName(name), read: {}, joinedAt: Date.now() };
    save();
  }
  return db.users[key] || null;
}

// ── 성경 본문: bolls.life 개역한글(KRV), 누가복음 = 42권 ──
const inflight = new Map();
async function getChapter(ch) {
  const file = path.join(BIBLE_DIR, `luke-${ch}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!inflight.has(ch)) {
    inflight.set(ch, (async () => {
      const res = await fetch(`https://bolls.life/get-text/KRV/42/${ch}/`);
      if (!res.ok) throw new Error(`bible ${res.status}`);
      const raw = await res.json();
      const verses = raw.map((v) => ({
        v: v.verse,
        t: String(v.text).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      }));
      fs.writeFileSync(file, JSON.stringify(verses));
      return verses;
    })().finally(() => inflight.delete(ch)));
  }
  return inflight.get(ch);
}

async function textOf(ch, verses) {
  const all = await getChapter(ch);
  return verses.map((n) => all.find((v) => v.v === n)?.t).filter(Boolean).join(' ');
}

// ── 상태 ──
const publicVerse = (v) => ({
  id: v.id, name: v.name, chapter: v.chapter, verses: v.verses,
  text: v.text, shared: v.shared, createdAt: v.createdAt,
});

function stateFor(name) {
  const key = keyOf(name);
  const me = db.users[key];
  const byNewest = (a, b) => b.createdAt - a.createdAt;
  // 다른 사람의 읽음 기록은 내보내지 않는다. 몇 명이 함께하는지만 알려 준다.
  return {
    me: me ? { name: me.name, read: me.read } : null,
    people: Object.keys(db.users).length,
    verses: db.verses.filter((v) => v.key === key).sort(byNewest).map(publicVerse),
    feed: db.verses.filter((v) => v.shared).sort(byNewest).slice(0, 60)
      .map((v) => ({ ...publicVerse(v), mine: v.key === key })),
  };
}

// ── HTTP ──
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

async function api(req, res, url) {
  const p = url.pathname;

  if (req.method === 'GET' && p === '/api/health') return send(res, 200, { ok: true });

  const bible = p.match(/^\/api\/bible\/(\d+)$/);
  if (req.method === 'GET' && bible) {
    const ch = chapterOf(bible[1]);
    if (!ch) return send(res, 404, { error: 'chapter' });
    return send(res, 200, await getChapter(ch), { 'cache-control': 'public, max-age=86400' });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  const body = await readBody(req);
  const name = cleanName(body.name);
  if (!name) return send(res, 400, { error: 'name' });
  const key = keyOf(name);

  switch (p) {
    case '/api/join':
      getUser(name, true);
      return send(res, 200, stateFor(name));

    case '/api/state':
      return send(res, 200, stateFor(name));

    case '/api/read': {
      const u = getUser(name, true);
      const ch = chapterOf(body.chapter);
      if (!ch) return send(res, 400, { error: 'chapter' });
      if (body.done) u.read[ch] = Date.now();
      else delete u.read[ch];
      save();
      return send(res, 200, stateFor(name));
    }

    case '/api/verses/add': {
      const u = getUser(name, true);
      const ch = chapterOf(body.chapter);
      const verses = [...new Set((body.verses || []).map(Number))]
        .filter((n) => Number.isInteger(n) && n > 0 && n < 200)
        .sort((a, b) => a - b)
        .slice(0, 30);
      if (!ch || !verses.length) return send(res, 400, { error: 'verses' });
      const same = db.verses.find((v) => v.key === key && v.chapter === ch && v.verses.join() === verses.join());
      if (same) {
        if (body.shared) same.shared = true;
      } else {
        db.verses.push({
          id: newId(), key, name: u.name, chapter: ch, verses,
          text: await textOf(ch, verses), shared: !!body.shared, createdAt: Date.now(),
        });
      }
      save();
      return send(res, 200, stateFor(name));
    }

    case '/api/verses/share': {
      const v = db.verses.find((x) => x.id === body.id && x.key === key);
      if (!v) return send(res, 404, { error: 'verse' });
      v.shared = !!body.shared;
      save();
      return send(res, 200, stateFor(name));
    }

    case '/api/verses/remove':
      db.verses = db.verses.filter((x) => !(x.id === body.id && x.key === key));
      save();
      return send(res, 200, stateFor(name));
  }
  return send(res, 404, { error: 'not found' });
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) {
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
        res.end(html);
      });
    }
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': TYPES[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(buf);
  });
}

// ── 예시 데이터 (--demo, 데이터가 비어 있을 때만) ──
async function seedDemo() {
  if (Object.keys(db.users).length) return;
  const base = new Date(2026, 11, 1, 6, 30).getTime();
  const DAY = 864e5;
  const people = [
    ['김은혜', [1, 2, 3, 4, 5, 6, 7, 8, 9]],
    ['정하늘', [1, 2, 3, 4, 5, 6, 7, 8, 9]],
    ['이서연', [1, 2, 3, 4, 5, 6, 8, 9]],
    ['박준호', [1, 2, 3, 4, 5, 6, 7]],
    ['최민수', [1, 2, 3, 4]],
    ['한지우', [1, 2, 3, 5]],
  ];
  for (const [name, days] of people) {
    db.users[keyOf(name)] = {
      name,
      read: Object.fromEntries(days.map((d, i) => [d, base + (d - 1) * DAY + ((i * 37) % 600) * 60e3])),
      joinedAt: base,
    };
  }
  const picks = [
    ['김은혜', 1, [37], 3],
    ['한지우', 1, [38], 3],
    ['정하늘', 2, [14], 4],
    ['이서연', 2, [19], 5],
    ['최민수', 4, [18, 19], 6],
    ['박준호', 5, [5], 8],
  ];
  for (const [name, ch, verses, d] of picks) {
    db.verses.push({
      id: newId(), key: keyOf(name), name, chapter: ch, verses,
      text: await textOf(ch, verses), shared: true, createdAt: base + (d - 1) * DAY + 3 * 3600e3,
    });
  }
  writeNow();
  console.log('예시 참여자 6명과 나눈 구절 6개를 채웠어요');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const cal = url.pathname.match(/^\/cal\/luke24-(\d{4})\.ics$/);
    if (cal && TIMES.includes(cal[1])) {
      res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' });
      return res.end(makeIcs(cal[1], `http://${req.headers.host}/`));
    }
    return serveStatic(res, url.pathname);
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

(async () => {
  if (process.argv.includes('--demo')) {
    try { await seedDemo(); } catch (e) { console.error('예시 데이터 실패:', e.message); }
  }
  server.listen(PORT, () => console.log(`누가복음 24일 → http://localhost:${PORT}`));
})();
