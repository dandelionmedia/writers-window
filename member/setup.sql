-- 작가의 창 회원 기능: Supabase 의 SQL Editor 에 전체를 붙여넣고 한 번 실행합니다. 다시 실행해도 회원 정보는 지워지지 않습니다.
-- 관리자 구글 이메일은 아래 is_admin 함수의 'ADMIN_EMAIL' 자리에 적습니다. 바꾸지 않으면 아무도 관리자가 될 수 없습니다.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 30),
  agreed_at timestamptz,
  created_at timestamptz not null default now()
);
-- info: 회원 구분과 선택 정보, more_agreed_at: 선택 정보 수집에 동의한 시각
alter table public.profiles add column if not exists info jsonb not null default '{}', add column if not exists more_agreed_at timestamptz;
-- photo: 280px 로 줄인 프로필 사진. 비어 있거나 JPEG 만
alter table public.profiles add column if not exists photo text not null default '' check (photo = '' or (length(photo) <= 120000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'));
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- 가입하면 회원 정보 한 줄을 만듦. 동의 시각은 서버 시간으로 남김
create or replace function public.new_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, agreed_at) values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', '')), 30),
    case when new.raw_user_meta_data ->> 'agreed' = 'yes' then now() end
  ) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_new_member on auth.users;
create trigger on_new_member after insert on auth.users for each row execute function public.new_member();

-- 관리자: 이메일이 확인된 계정이면서, 같은 이메일의 구글 로그인이 연결된 경우만
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join auth.identities i on i.user_id = u.id
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and lower(u.email) = lower('ADMIN_EMAIL')
      and i.provider = 'google' and lower(i.identity_data ->> 'email') = lower('ADMIN_EMAIL')
  );
$$;

-- 내 정보 저장과 가입 동의
-- 선택 정보는 따로 동의한 경우(p_more)에만 저장하고, 동의를 거두면 지움
drop function if exists public.save_profile(text, boolean);
create or replace function public.save_profile(p_name text, p_agree boolean default false, p_info jsonb default null, p_more boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if auth.uid() is null or char_length(btrim(coalesce(p_name, ''))) not between 1 and 30 then raise exception 'invalid'; end if;
  if p_info is not null then
    select jsonb_object_agg(k, left(btrim(p_info ->> k), 500)) into v
      from unnest(case when p_more then array['kind', 'phone', 'region', 'interest', 'genre', 'stage', 'intro'] else array['kind'] end) k
      where btrim(coalesce(p_info ->> k, '')) <> '';
    if v ->> 'kind' is null then raise exception 'invalid'; end if;
  end if;
  insert into public.profiles (id, name, agreed_at, info, more_agreed_at)
  values (auth.uid(), btrim(p_name), case when p_agree then now() end, coalesce(v, '{}'), case when v is not null and p_more then now() end)
  on conflict (id) do update set name = excluded.name, agreed_at = coalesce(public.profiles.agreed_at, excluded.agreed_at),
    info = case when p_info is null then public.profiles.info else excluded.info end,
    more_agreed_at = case when p_info is null then public.profiles.more_agreed_at when p_more then coalesce(public.profiles.more_agreed_at, now()) end;
end $$;

-- 프로필 사진 저장. 빈 글자를 보내면 지움
create or replace function public.save_photo(p_photo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set photo = coalesce(p_photo, '') where id = auth.uid() and agreed_at is not null;
  if not found then raise exception 'invalid'; end if;
end $$;

-- 회원 탈퇴: 로그인 정보와 회원 정보를 함께 지움
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then raise exception 'not allowed'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 관리자 전용: 회원 목록
drop function if exists public.admin_members(text, integer);
create or replace function public.admin_members(p_search text default '', p_from integer default 0)
returns table (id uuid, name text, email text, ways text, joined timestamptz, last_login timestamptz, agreed boolean, total bigint, info jsonb, photo text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select u.id, p.name, u.email::text,
      (select string_agg(distinct i.provider, ',') from auth.identities i where i.user_id = u.id),
      u.created_at, u.last_sign_in_at, p.agreed_at is not null, count(*) over (), p.info, p.photo
    from auth.users u left join public.profiles p on p.id = u.id
    where coalesce(p_search, '') = '' or strpos(lower(concat_ws(' ', p.name, u.email, (select string_agg(e.value, ' ') from jsonb_each_text(p.info) e))), lower(p_search)) > 0
    order by u.created_at desc, u.id limit 50 offset greatest(p_from, 0);
end $$;

-- 관리자 전용: 회원 탈퇴 처리
create or replace function public.admin_remove_member(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or p_id = auth.uid() then raise exception 'not allowed'; end if;
  delete from auth.users where auth.users.id = p_id;
end $$;

revoke execute on function public.save_photo(text), public.new_member(), public.is_admin(), public.save_profile(text, boolean, jsonb, boolean), public.delete_me(), public.admin_members(text, integer), public.admin_remove_member(uuid) from public, anon, authenticated;
grant execute on function public.save_photo(text), public.is_admin(), public.save_profile(text, boolean, jsonb, boolean), public.delete_me(), public.admin_members(text, integer), public.admin_remove_member(uuid) to authenticated;
