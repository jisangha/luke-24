'use strict';
// GitHub Pages용 정적 빌드: public/ 을 dist/ 로 복사하고, 시각별 캘린더 파일을 만든다.
//   node scripts/build.js https://아이디.github.io/저장소/
const fs = require('node:fs');
const path = require('node:path');
const { makeIcs, TIMES } = require('./ics');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
let site = process.argv[2] || process.env.SITE_URL || 'http://localhost:5173/';
if (!site.endsWith('/')) site += '/';

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });

// 정적 호스팅에는 Node 서버가 없으니 API 확인을 건너뛰게 한다
const indexFile = path.join(dist, 'index.html');
const html = fs.readFileSync(indexFile, 'utf8');
const MARK = 'const STATIC_BUILD = false;';
if (!html.includes(MARK)) throw new Error('index.html에서 STATIC_BUILD 표시를 찾지 못했어요');
fs.writeFileSync(indexFile, html.replace(MARK, 'const STATIC_BUILD = true;'));
fs.mkdirSync(path.join(dist, 'cal'), { recursive: true });
for (const t of TIMES) fs.writeFileSync(path.join(dist, 'cal', `luke24-${t}.ics`), makeIcs(t, site));

console.log(`dist/ 준비 완료 (사이트 주소 ${site}, 캘린더 파일 ${TIMES.length}개)`);
