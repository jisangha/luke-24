'use strict';
// 웹 푸시용 VAPID 키 한 쌍을 만든다 (의존성 없음).
//   node scripts/vapid-keys.js
// - 공개 키는 public/config.js 의 vapidPublicKey 에 들어간다 (공개돼도 되는 값)
// - 비밀 키는 push-keys.local.txt 에만 저장된다. GitHub 저장소의 Secrets 에 VAPID_PRIVATE_KEY 로 넣고,
//   코드나 채팅에는 절대 붙이지 마세요. (이 파일은 .gitignore 에 들어 있어요)
// 이미 키가 있으면 덮어쓰지 않는다. 새로 만들려면 --force.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const configFile = path.join(root, 'public', 'config.js');
const secretFile = path.join(root, 'push-keys.local.txt');

const config = fs.readFileSync(configFile, 'utf8');
const existing = config.match(/vapidPublicKey:\s*'([^']*)'/);
if (existing && existing[1] && !process.argv.includes('--force')) {
  console.log('이미 공개 키가 있어요. 새로 만들려면 --force 를 붙여 주세요 (기존 푸시 구독은 모두 다시 켜야 해요)');
  process.exit(0);
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });
const b64u = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const publicB64 = b64u(Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')]));
const privateB64 = priv.d;

fs.writeFileSync(configFile, config.replace(/vapidPublicKey:\s*'[^']*'/, `vapidPublicKey: '${publicB64}'`));
fs.writeFileSync(secretFile, [
  '# 웹 푸시 키 (이 파일은 GitHub에 올라가지 않아요)',
  '# GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret',
  '#   이름: VAPID_PRIVATE_KEY   값: 아래 비밀 키',
  '',
  `VAPID_PUBLIC_KEY=${publicB64}`,
  `VAPID_PRIVATE_KEY=${privateB64}`,
  '',
].join('\n'));

console.log('공개 키를 public/config.js 에 넣었어요');
console.log('비밀 키는 push-keys.local.txt 에 저장했어요 (화면에는 출력하지 않아요)');
