# 누가복음 24일

12월 1일부터 24일까지 하루 한 장, 누가복음 1–24장을 함께 읽는 모바일 웹.

- 이름으로 입장하면 그 이름이 기기에 기억되고, 다른 기기에서도 같은 이름으로 이어서 읽어요
- 오늘 읽을 장, 12월 달력(읽음 · 오늘 · 밀린 장). 읽은 기록은 본인에게만 보여요
- 본문에서 절을 눌러 모아 두기 · 함께 나누기 · 이미지 카드 · 복사. 나눔 탭에 서로 나눈 구절이 모여요
- 읽기 알림: 각자 원하는 시각(5분 단위)에 **웹 푸시** 또는 **폰 캘린더 알림**
- 홈 화면에 추가하면 앱처럼 아이콘으로 열려요
- 폰(폴드 커버 화면 포함) · 펼친 폴더블 · 아이패드 세로/가로 · 두 화면 기기에 맞춰 화면이 바뀌어요
- 본문은 개역한글(저작권 만료), bolls.life에서 받아 와요

## 배포

GitHub Pages(화면) + Supabase(함께 쓰는 기록 · 푸시 구독) + GitHub Actions(5분마다 푸시 보내기).
처음 한 번 설정은 **[SETUP.md](SETUP.md)** 를 순서대로 따라 하면 돼요.

`public/config.js` 의 Supabase 값을 비워 두면 서버 없이 기록이 각자 기기에만 남는 모드로 동작해요.

## 로컬에서 실행

Node 18 이상, 설치할 패키지는 없어요.

```
npm start          # http://localhost:5173  (작은 Node 서버 포함, Supabase 없이 함께 쓰기 시험)
npm run demo       # 데이터가 비어 있으면 예시 참여자 6명을 채워서 시작
npm run build      # GitHub Pages용 정적 파일을 dist/ 에 만들기
npm run icons      # 아이콘 다시 만들기 (scripts/icon.html 수정 후)
```

날짜를 바꿔서 보려면 주소 뒤에 `?today=2026-12-09`를 붙여요.
푸시 보내기는 `node scripts/send-push.js --dry-run` 으로 누구에게 보낼지만 미리 볼 수 있어요.

## 구조

```
public/index.html            화면 전체 (HTML · CSS · JS 한 파일)
public/config.js             공개 설정 (Supabase 주소 · anon 키 · VAPID 공개 키)
public/sw.js                 서비스 워커 (푸시 받기, 알림 누르면 열기)
public/manifest.webmanifest, favicon.svg, icons/   홈 화면 아이콘
supabase/schema.sql          Supabase 표와 함수 (SQL Editor에 붙여넣기)
scripts/send-push.js         알림 시각이 된 사람에게 웹 푸시 보내기
scripts/vapid-keys.js        웹 푸시 키 만들기
scripts/build.js, ics.js     정적 빌드 + 5분 단위 캘린더 파일(cal/*.ics)
scripts/icon.html            아이콘 원본, render-icons.sh 로 PNG 생성
server.js                    로컬/Node 호스팅용 서버
.github/workflows/pages.yml      GitHub Pages 자동 배포
.github/workflows/reminders.yml  푸시 보내기 (Supabase가 알림 시각마다 실행, 5분 예약은 예비)
supabase/cron.sql            Supabase가 매분 확인해 알림 시각에 GitHub Actions 깨우기
```

디자인 방향 정리는 unslop(Damir Sokolovsky, CC BY 4.0)의 절차를 따랐어요.
