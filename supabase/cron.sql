-- 누가복음 24일 · 알림 시각에 맞춰 푸시 보내기 깨우기
-- GitHub 예약 실행은 늦거나 건너뛸 때가 있어서, Supabase(pg_cron)가 매분 확인하다가
-- 알림 시각이 된 사람이 있을 때만 GitHub Actions 'Reading reminders' 를 실행시킨다.
--
-- 먼저 할 일: GitHub 토큰(이 저장소의 Actions 읽기·쓰기 권한만)을 Vault 에 넣기
--   select vault.create_secret('여기에_토큰', 'luke24_github_token', 'GitHub Actions 실행용');
-- 그 다음 이 파일 전체를 SQL Editor 에서 실행. 여러 번 실행해도 괜찮아요.
-- 챌린지가 끝나면:  select cron.unschedule('luke24-wake');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 마지막으로 깨운 시각 (1분 안에 두 번 깨우지 않으려고)
create table if not exists public.luke_wake (
  id int primary key default 1 check (id = 1),
  at timestamptz not null
);
alter table public.luke_wake enable row level security;
revoke all on public.luke_wake from anon, authenticated;

-- 지금 보내야 할 구독이 있나 (한국 시간 12월 1–24일, 알림 시각 0–10분 지남, 오늘 안 보냄, 오늘 장 안 읽음)
create or replace function public.luke_push_due(p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = public as $$
  with k as (select (p_now at time zone 'Asia/Seoul') as t)
  select exists (
    select 1
    from luke_push p
    cross join k
    left join luke_users u on u.key = p.user_key
    where extract(month from k.t) = 12
      and extract(day from k.t) between 1 and 24
      and (p.last_sent is null or p.last_sent < k.t::date)
      and not coalesce(u.read ? (extract(day from k.t)::int)::text, false)
      and (extract(hour from k.t) * 60 + extract(minute from k.t))
          - (substr(p.remind_time, 1, 2)::int * 60 + substr(p.remind_time, 3, 2)::int)
          between 0 and 10
  )
$$;

create or replace function public.luke_wake_reminders() returns text
language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  if not luke_push_due() then return 'no one due'; end if;
  if exists (select 1 from luke_wake where at > now() - interval '90 seconds') then return 'woke recently'; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'luke24_github_token' limit 1;
  if tok is null then raise warning 'luke24_github_token 이 Vault 에 없어요'; return 'no token'; end if;
  insert into luke_wake (id, at) values (1, now()) on conflict (id) do update set at = excluded.at;
  perform net.http_post(
    url := 'https://api.github.com/repos/jisangha/luke-24/actions/workflows/reminders.yml/dispatches',
    body := '{"ref":"main"}'::jsonb,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'luke24-supabase-cron',
      'Content-Type', 'application/json'
    )
  );
  return 'woke github';
end $$;

revoke execute on function public.luke_push_due(timestamptz) from public, anon, authenticated;
revoke execute on function public.luke_wake_reminders() from public, anon, authenticated;

-- 매분 실행 (이미 있으면 바꿔 끼운다)
select cron.unschedule(jobid) from cron.job where jobname = 'luke24-wake';
select cron.schedule('luke24-wake', '* * * * *', 'select public.luke_wake_reminders()');
