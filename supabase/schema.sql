-- 누가복음 24일 · Supabase 스키마
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 내용을 전부 붙여넣고 Run.
-- 여러 번 실행해도 괜찮아요.
--
-- 표는 웹페이지에서 직접 읽거나 쓸 수 없게 막아 두고, 아래 함수로만 다룬다.
-- 그래서 다른 사람의 읽음 기록은 내보내지 않고, 몇 명이 함께하는지만 알려 준다.

-- ── 표 ──
create table if not exists public.luke_users (
  key        text primary key,                    -- 이름을 정리하고 소문자로 바꾼 값
  name       text not null,
  read       jsonb not null default '{}'::jsonb,  -- {"장": 읽은 시각(ms)}
  joined_at  timestamptz not null default now()
);

create table if not exists public.luke_verses (
  id         uuid primary key default gen_random_uuid(),
  user_key   text not null references public.luke_users(key) on delete cascade,
  name       text not null,
  chapter    int  not null check (chapter between 1 and 24),
  verses     int[] not null,
  text       text not null,
  shared     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists luke_verses_user_idx on public.luke_verses (user_key);
create index if not exists luke_verses_feed_idx on public.luke_verses (created_at desc) where shared;

create table if not exists public.luke_push (
  endpoint    text primary key,
  p256dh      text not null,
  auth        text not null,
  user_key    text references public.luke_users(key) on delete cascade,
  remind_time text not null check (remind_time ~ '^([01][0-9]|2[0-3])[0-5][05]$'),  -- HHMM, 5분 단위
  last_sent   date,
  created_at  timestamptz not null default now()
);

alter table public.luke_users  enable row level security;
alter table public.luke_verses enable row level security;
alter table public.luke_push   enable row level security;
revoke all on public.luke_users, public.luke_verses, public.luke_push from anon, authenticated;

-- ── 도우미 ──
create or replace function public.luke_clean(p text) returns text
language sql stable as $$
  select left(btrim(regexp_replace(normalize(coalesce(p, ''), NFC), '\s+', ' ', 'g')), 20)
$$;

create or replace function public.luke_key(p text) returns text
language sql stable as $$ select lower(public.luke_clean(p)) $$;

create or replace function public.luke_ms(t timestamptz) returns bigint
language sql immutable as $$ select (extract(epoch from t) * 1000)::bigint $$;

create or replace function public.luke_ensure(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare k text := luke_key(p_name);
begin
  if k = '' then raise exception 'name required'; end if;
  insert into luke_users (key, name) values (k, luke_clean(p_name)) on conflict (key) do nothing;
  return k;
end $$;

-- ── 앱이 부르는 함수 ──
create or replace function public.luke_state(p_name text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'me', (select jsonb_build_object('name', u.name, 'read', u.read) from luke_users u where u.key = luke_key(p_name)),
    'people', (select count(*) from luke_users),
    'verses', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', v.id, 'name', v.name, 'chapter', v.chapter, 'verses', to_jsonb(v.verses),
               'text', v.text, 'shared', v.shared, 'createdAt', luke_ms(v.created_at))
             order by v.created_at desc)
      from luke_verses v where v.user_key = luke_key(p_name)), '[]'::jsonb),
    'feed', coalesce((
      select jsonb_agg(f.item order by f.created_at desc)
      from (
        select v.created_at, jsonb_build_object(
                 'id', v.id, 'name', v.name, 'chapter', v.chapter, 'verses', to_jsonb(v.verses),
                 'text', v.text, 'shared', true, 'createdAt', luke_ms(v.created_at),
                 'mine', v.user_key = luke_key(p_name)) as item
        from luke_verses v where v.shared
        order by v.created_at desc limit 60
      ) f), '[]'::jsonb)
  )
$$;

create or replace function public.luke_join(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform luke_ensure(p_name);
  return luke_state(p_name);
end $$;

create or replace function public.luke_set_read(p_name text, p_chapter int, p_done boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if p_chapter is null or p_chapter not between 1 and 24 then raise exception 'chapter'; end if;
  k := luke_ensure(p_name);
  update luke_users
     set read = case when p_done then read || jsonb_build_object(p_chapter::text, luke_ms(now()))
                     else read - p_chapter::text end
   where key = k;
  return luke_state(p_name);
end $$;

create or replace function public.luke_add_verse(p_name text, p_chapter int, p_verses int[], p_text text, p_shared boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; vs int[];
begin
  if p_chapter is null or p_chapter not between 1 and 24 then raise exception 'chapter'; end if;
  select array_agg(distinct x order by x) into vs from unnest(p_verses) as x where x between 1 and 200;
  if vs is null or coalesce(btrim(p_text), '') = '' then raise exception 'verses'; end if;
  k := luke_ensure(p_name);
  if exists (select 1 from luke_verses where user_key = k and chapter = p_chapter and verses = vs) then
    if p_shared then
      update luke_verses set shared = true where user_key = k and chapter = p_chapter and verses = vs;
    end if;
  else
    insert into luke_verses (user_key, name, chapter, verses, text, shared)
    values (k, (select name from luke_users where key = k), p_chapter, vs[1:30], left(p_text, 4000), coalesce(p_shared, false));
  end if;
  return luke_state(p_name);
end $$;

create or replace function public.luke_set_shared(p_name text, p_id uuid, p_shared boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update luke_verses set shared = coalesce(p_shared, false) where id = p_id and user_key = luke_key(p_name);
  return luke_state(p_name);
end $$;

create or replace function public.luke_remove_verse(p_name text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from luke_verses where id = p_id and user_key = luke_key(p_name);
  return luke_state(p_name);
end $$;

create or replace function public.luke_push_subscribe(p_name text, p_endpoint text, p_p256dh text, p_auth text, p_time text) returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if p_time is null or p_time !~ '^([01][0-9]|2[0-3])[0-5][05]$' then raise exception 'time'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'endpoint'; end if;
  k := luke_ensure(p_name);
  insert into luke_push (endpoint, p256dh, auth, user_key, remind_time)
  values (p_endpoint, p_p256dh, p_auth, k, p_time)
  on conflict (endpoint) do update
     set p256dh = excluded.p256dh, auth = excluded.auth, user_key = excluded.user_key, remind_time = excluded.remind_time;
end $$;

create or replace function public.luke_push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from luke_push where endpoint = p_endpoint
$$;

-- ── 권한: 앱(anon)은 위 함수만 부를 수 있다 ──
-- 새 프로젝트에서 "Grant API access to new tables automatically" 가 꺼져 있어도 동작하도록 직접 준다.
grant usage on schema public to anon, authenticated, service_role;
-- 푸시 보내기(GitHub Actions, service_role 키)는 구독 표를 읽고 고치고, 오늘 읽었는지 확인한다
grant select, update, delete on public.luke_push to service_role;
grant select on public.luke_users to service_role;
revoke execute on function public.luke_ensure(text) from public, anon, authenticated;
grant execute on function
  public.luke_state(text),
  public.luke_join(text),
  public.luke_set_read(text, int, boolean),
  public.luke_add_verse(text, int, int[], text, boolean),
  public.luke_set_shared(text, uuid, boolean),
  public.luke_remove_verse(text, uuid),
  public.luke_push_subscribe(text, text, text, text, text),
  public.luke_push_unsubscribe(text)
to anon, authenticated;
