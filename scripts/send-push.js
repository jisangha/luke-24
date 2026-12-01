'use strict';
// 알림 시각이 된 사람에게 웹 푸시를 보낸다. GitHub Actions(.github/workflows/reminders.yml)가 5분마다 돌린다.
//
// 필요한 값
//   SUPABASE_SERVICE_ROLE_KEY  GitHub Secrets (Supabase의 service_role 또는 sb_secret_ 키)
//   VAPID_PRIVATE_KEY          GitHub Secrets (push-keys.local.txt 의 비밀 키)
//   Supabase 주소와 VAPID 공개 키는 public/config.js 에서 읽는다 (SUPABASE_URL, VAPID_PUBLIC_KEY 로 덮어쓸 수 있음)
//
//   node scripts/send-push.js            실제로 보냄 (web-push 패키지 필요)
//   node scripts/send-push.js --dry-run  누구에게 보낼지만 출력 (패키지 필요 없음)
//   NOW=2026-12-09T21:40:00+09:00 ...    지금 시각을 바꿔서 시험
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const YEAR = 2026;
const DAYS = 24;
const LATE_LIMIT = 90; // GitHub 예약 실행이 늦어져도 90분 안이면 보낸다
const TITLES = [null,
  '요한과 예수의 탄생 예고', '베들레헴, 구유에 누인 아기', '광야에서 외치는 소리', '광야의 시험과 나사렛 회당',
  '깊은 데로 가서 그물을 내리라', '평지에서 하신 말씀', '백부장의 믿음, 향유를 부은 여인', '씨 뿌리는 비유',
  '오병이어와 변화산', '선한 사마리아인', '기도를 가르치심', '어리석은 부자', '좁은 문', '큰 잔치의 비유',
  '잃은 양과 돌아온 아들', '불의한 청지기, 부자와 나사로', '돌아와 감사한 한 사람', '끈질긴 과부와 세리의 기도',
  '삭개오, 예루살렘 입성', '가이사의 것은 가이사에게', '과부의 두 렙돈', '마지막 만찬과 겟세마네', '십자가',
  '빈 무덤, 엠마오 가는 길',
];

const DRY = process.argv.includes('--dry-run');
const env = process.env;
const pad = (n) => String(n).padStart(2, '0');

function readConfig() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'config.js'), 'utf8'), ctx);
  return ctx.window.LUKE24_CONFIG || {};
}

function siteUrl() {
  if (env.SITE_URL) return env.SITE_URL.endsWith('/') ? env.SITE_URL : `${env.SITE_URL}/`;
  const [owner, repo] = (env.GITHUB_REPOSITORY || '').split('/');
  if (!owner) return 'https://example.com/';
  const host = `${owner.toLowerCase()}.github.io`;
  return repo && repo.toLowerCase() !== host ? `https://${host}/${repo}/` : `https://${host}/`;
}

async function main() {
  const cfg = readConfig();
  const SUPABASE_URL = (env.SUPABASE_URL || cfg.supabaseUrl || '').replace(/\/$/, '');
  const VAPID_PUBLIC = env.VAPID_PUBLIC_KEY || cfg.vapidPublicKey || '';
  const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY || '';
  const VAPID_PRIVATE = env.VAPID_PRIVATE_KEY || '';
  const missing = [
    !SUPABASE_URL && 'supabaseUrl(config.js)',
    !VAPID_PUBLIC && 'vapidPublicKey(config.js)',
    !SERVICE_KEY && 'SUPABASE_SERVICE_ROLE_KEY',
    !DRY && !VAPID_PRIVATE && 'VAPID_PRIVATE_KEY',
  ].filter(Boolean);
  if (missing.length) {
    console.log(`아직 설정이 없어서 건너뛰어요: ${missing.join(', ')}`);
    return;
  }

  // 한국 시간
  const nowMs = env.NOW ? Date.parse(env.NOW) : Date.now();
  const kst = new Date(nowMs + 9 * 3600e3);
  const y = kst.getUTCFullYear(), mo = kst.getUTCMonth() + 1, d = kst.getUTCDate();
  if (y !== YEAR || mo !== 12 || d < 1 || d > DAYS) {
    console.log(`챌린지 기간(12월 1~${DAYS}일)이 아니라서 건너뛰어요`);
    return;
  }
  const nowMin = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  const today = `${y}-12-${pad(d)}`;

  const headers = { apikey: SERVICE_KEY, 'content-type': 'application/json' };
  if (SERVICE_KEY.startsWith('eyJ')) headers.authorization = `Bearer ${SERVICE_KEY}`;
  const rest = async (method, query, body) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
      method, headers: { ...headers, prefer: 'return=minimal' }, body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) throw new Error(`${method} ${query.split('?')[0]} → ${r.status} ${await r.text()}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  };

  const subs = await rest('GET', 'luke_push?select=endpoint,p256dh,auth,user_key,remind_time,last_sent');
  const users = await rest('GET', 'luke_users?select=key,read');
  const readOf = new Map(users.map((u) => [u.key, u.read || {}]));

  const due = subs.filter((s) => {
    const at = Number(s.remind_time.slice(0, 2)) * 60 + Number(s.remind_time.slice(2));
    const late = nowMin - at;
    if (late < 0 || late > LATE_LIMIT) return false;            // 아직이거나 너무 지남
    if (s.last_sent && s.last_sent >= today) return false;      // 오늘 이미 보냄
    if (s.user_key && readOf.get(s.user_key)?.[String(d)]) return false; // 오늘 장을 이미 읽음
    return true;
  });

  const site = siteUrl();
  const payload = JSON.stringify({ title: '누가복음 24일', body: `오늘은 ${d}장 · ${TITLES[d]}`, url: site });
  console.log(`${today} ${pad(Math.floor(nowMin / 60))}:${pad(nowMin % 60)} KST · 구독 ${subs.length}개 중 ${due.length}개에 보내요`);
  if (DRY) {
    due.forEach((s) => console.log(`  [dry-run] ${s.remind_time} ${s.endpoint.slice(0, 48)}…`));
    return;
  }

  const webpush = require('web-push');
  webpush.setVapidDetails(site.startsWith('https://') ? site : 'mailto:luke24@example.com', VAPID_PUBLIC, VAPID_PRIVATE);
  const eq = (endpoint) => `luke_push?endpoint=eq.${encodeURIComponent(endpoint)}`;
  let sent = 0, gone = 0, failed = 0;
  for (const s of due) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high' });
      await rest('PATCH', eq(s.endpoint), { last_sent: today });
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { // 구독이 사라짐 (앱 삭제, 알림 끔 등)
        await rest('DELETE', eq(s.endpoint)).catch(() => {});
        gone++;
      } else {
        failed++;
        console.log(`  보내지 못함 (${e.statusCode || e.message})`);
      }
    }
  }
  console.log(`보냄 ${sent} · 사라진 구독 정리 ${gone} · 실패 ${failed}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
