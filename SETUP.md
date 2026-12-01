# 설정 가이드

순서대로 한 번만 하면 돼요. 30분 정도 걸려요.

1. GitHub 저장소 만들기
2. Supabase 프로젝트 만들기 (함께 쓰는 기록 · 나눔 · 푸시 구독 저장)
3. 앱 설정 파일에 Supabase 주소 넣기
4. GitHub에 비밀 키 2개 넣기
5. GitHub Pages 켜기
6. 확인

> 비밀 키는 **딱 두 개**예요. Supabase의 `service_role`(또는 `sb_secret_…`) 키와 VAPID 비밀 키.
> 이 둘은 GitHub Secrets에만 넣고, 코드나 채팅, `config.js`에는 절대 넣지 마세요.
> Supabase 프로젝트를 만들 때 정하는 DB 비밀번호도 앱에는 쓰지 않으니 따로 보관만 하세요.

## 1. GitHub 저장소

1. github.com → 오른쪽 위 **+** → **New repository**
2. 이름 `luke-24`, **Public**, README 추가는 체크하지 않음 → **Create repository**
3. 이 폴더를 올려요
   ```
   git remote add origin https://github.com/아이디/luke-24.git
   git push -u origin main
   ```

## 2. Supabase 프로젝트

1. [supabase.com](https://supabase.com) → **Start your project** → GitHub 계정으로 로그인
2. **New project**
   - Name: `luke-24`
   - Database Password: **Generate a password** → 어딘가에 보관 (앱에는 안 써요)
   - Region: **Northeast Asia (Seoul)**
   - **Create new project** → 1–2분 기다려요
3. 왼쪽 메뉴 **SQL Editor** → **New query**
4. 이 저장소의 `supabase/schema.sql` 내용을 **전부** 붙여넣고 **Run**
   → `Success. No rows returned` 가 나오면 끝이에요 (여러 번 실행해도 괜찮아요)

## 3. 앱 설정 파일 (`public/config.js`)

Supabase **Project Settings → API Keys** (메뉴 이름이 **API** 나 **Data API** 일 수도 있어요)에서:

| Supabase 화면의 값 | 넣는 곳 |
| --- | --- |
| Project URL (`https://….supabase.co`) | `config.js` 의 `supabaseUrl` |
| `anon` `public` 키, 또는 `sb_publishable_…` 키 | `config.js` 의 `supabaseAnonKey` |
| `service_role` 키, 또는 `sb_secret_…` 키 | **GitHub Secrets** (4단계) |

`vapidPublicKey` 는 이미 들어 있어요. 고친 뒤 커밋해서 올리면 자동으로 다시 배포돼요.

## 4. GitHub Secrets

저장소 → **Settings → Secrets and variables → Actions → New repository secret** 으로 두 개를 만들어요.

| 이름 | 값 |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase의 `service_role` 또는 `sb_secret_…` 키 |
| `VAPID_PRIVATE_KEY` | `push-keys.local.txt` 파일의 `VAPID_PRIVATE_KEY=` 뒤 값 |

`push-keys.local.txt` 는 GitHub에 올라가지 않는 파일이에요. 잃어버렸다면 `node scripts/vapid-keys.js --force` 로 새로 만들고,
바뀐 `config.js` 를 다시 올린 뒤 이 Secret도 새 값으로 바꿔 주세요 (이미 켠 푸시는 다시 켜야 해요).

## 5. GitHub Pages 켜기

저장소 → **Settings → Pages → Source** 를 **GitHub Actions** 로 바꿔요.
**Actions** 탭에서 `Deploy to GitHub Pages` 가 초록색으로 끝나면 `https://아이디.github.io/luke-24/` 에서 열려요.

## 6. 확인

- **함께 쓰기**: 두 기기에서 다른 이름으로 들어가 한 사람이 구절을 '함께 나누기' → 다른 기기 나눔 탭에 보이면 성공
- **푸시**: 사이트 → 읽기 탭 아래 **읽기 알림** → 시각을 정하고 **푸시 알림 켜기**
  - 안드로이드 크롬: 바로 켤 수 있어요
  - 아이폰: iOS 16.4 이상에서 **홈 화면에 추가한 아이콘으로 연 화면**에서만 켤 수 있어요
- **보내기 확인**: Actions 탭 → `Reading reminders` → **Run workflow** → 로그에 `구독 n개 중 m개에 보내요` 가 나와요 (평소에는 7단계의 Supabase가 알림 시각마다 자동으로 실행해요)
  - 한국 시간 12월 1–24일 동안 5분마다 자동으로 돌아요
  - GitHub 예약 실행은 몇 분씩 늦어질 때가 있어서 알림도 그만큼 늦게 올 수 있어요 (90분 안이면 보내요)
  - 그날 장을 이미 읽은 사람에게는 보내지 않아요

## 7. 알림 시각 맞추기 (Supabase가 GitHub 깨우기)

GitHub 예약 실행은 늦거나 건너뛸 때가 있어서, Supabase가 **매분** 확인하다가 알림 시각이 된 사람이 있을 때만
`Reading reminders` 를 실행시켜요. 그러면 정한 시각부터 1분 안쪽으로 알림이 와요.

1. GitHub **Settings → Developer settings → Fine-grained tokens → Generate new token**
   - 이름 `luke24-reminders`, 기한 12월 31일까지
   - Repository access: **Only select repositories → luke-24**
   - Permissions → Repository: **Actions → Read and write**
   - Generate token → 토큰 복사 (한 번만 보여요)
2. Supabase **SQL Editor** 에서 토큰을 Vault 에 저장 (토큰 자리만 바꿔서 Run)
   ```sql
   select vault.create_secret('여기에_토큰', 'luke24_github_token', 'GitHub Actions run token');
   ```
   실행한 뒤 편집기에 남은 토큰 글자는 지워 주세요.
3. `supabase/cron.sql` 내용을 전부 붙여넣고 Run

**상태 확인** (SQL Editor)
```sql
select (select count(*) from cron.job where jobname = 'luke24-wake' and active) as job_active,
       (select to_char(at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') from public.luke_wake) as last_wake,
       (select status_code from net._http_response order by id desc limit 1) as github_status;
```
`github_status` 가 `204` 면 GitHub 이 실행 요청을 받은 거예요. `401`/`403` 이면 토큰이 만료됐거나 권한이 부족한 거예요.

**토큰을 바꿀 때**: `select vault.update_secret((select id from vault.secrets where name = 'luke24_github_token'), '새_토큰');`
**챌린지가 끝나면**: `select cron.unschedule('luke24-wake');`

## 알아 둘 점

- **이름이 곧 열쇠예요.** 같은 이름이면 같은 기록을 쓰고, 비밀번호는 없어요. 동명이인은 이름 뒤에 구분을 붙여 주세요.
- 다른 사람의 읽음 기록은 화면에도, Supabase 함수 응답에도 나오지 않아요. 몇 명이 함께하는지만 보여요.
- Supabase 무료 프로젝트는 **7일 동안 아무도 쓰지 않으면 일시정지**돼요. 대시보드에서 **Restore** 를 누르면 다시 켜져요.
- `config.js` 의 Supabase 값을 비워 두면 기록이 각자 기기에만 남는 모드로 동작해요.
