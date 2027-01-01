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
-- 작가 신청: books 는 [{title, isbn, by, publisher}], author_state 는 ''(해당 없음) wait(승인 대기) ok(승인) no(돌려보냄)
alter table public.profiles add column if not exists books jsonb not null default '[]', add column if not exists author_state text not null default '' check (author_state in ('', 'wait', 'ok', 'no')), add column if not exists author_note text not null default '';
-- 승인 절차가 생기기 전에 출간 작가로 가입한 회원은 승인된 것으로 봄. 다시 실행해도 새로 승인되는 사람은 없음
update public.profiles set author_state = 'ok' where author_state = '' and info ->> 'kind' = '출간 작가';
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

-- ISBN 13자리 검사
create or replace function public.isbn_ok(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t ~ '^97[89][0-9]{10}$' and (select sum(substr(t, n, 1)::int * case when n % 2 = 0 then 3 else 1 end) % 10 = 0 from generate_series(1, 13) n), false);
$$;

-- 내 정보 저장과 가입 동의
-- 출간 작가는 책 정보(p_books)를 내야 하고 승인 대기가 됨. 승인된 작가도 책 정보를 바꾸면 다시 승인 대기
-- 선택 정보는 따로 동의한 경우(p_more)에만 저장하고, 동의를 거두면 지움
drop function if exists public.save_profile(text, boolean);
drop function if exists public.save_profile(text, boolean, jsonb, boolean);
create or replace function public.save_profile(p_name text, p_agree boolean default false, p_info jsonb default null, p_more boolean default false, p_books jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v jsonb; b jsonb; old public.profiles;
begin
  if auth.uid() is null or char_length(btrim(coalesce(p_name, ''))) not between 1 and 30 then raise exception 'invalid'; end if;
  if p_info is not null then
    select jsonb_object_agg(k, left(btrim(p_info ->> k), 500)) into v
      from unnest(case when p_more then array['kind', 'phone', 'region', 'interest', 'genre', 'stage', 'intro'] else array['kind'] end) k
      where btrim(coalesce(p_info ->> k, '')) <> '';
    if v ->> 'kind' is null then raise exception 'invalid'; end if;
    select * into old from public.profiles where id = auth.uid() for update;
    if v ->> 'kind' = '출간 작가' then
      if p_books is null then b := coalesce(old.books, '[]');
      elsif jsonb_typeof(p_books) <> 'array' or jsonb_array_length(p_books) > 5 then raise exception 'invalid';
      else
        select coalesce(jsonb_agg(jsonb_build_object('title', left(btrim(coalesce(x ->> 'title', '')), 100), 'isbn', coalesce(x ->> 'isbn', ''), 'by', left(btrim(coalesce(x ->> 'by', '')), 50), 'publisher', left(btrim(coalesce(x ->> 'publisher', '')), 50)) order by n), '[]') into b
          from jsonb_array_elements(p_books) with ordinality t(x, n);
      end if;
      if old.author_state is distinct from 'ok' or b <> old.books then
        if jsonb_array_length(b) = 0 or exists (select 1 from jsonb_array_elements(b) x where x ->> 'title' = '' or x ->> 'by' = '' or not public.isbn_ok(x ->> 'isbn')) then raise exception 'invalid'; end if;
        old.author_state := 'wait'; old.author_note := '';
      end if;
    else b := '[]'; old.author_state := ''; old.author_note := ''; end if;
  end if;
  insert into public.profiles (id, name, agreed_at, info, more_agreed_at)
  values (auth.uid(), btrim(p_name), case when p_agree then now() end, coalesce(v, '{}'), case when v is not null and p_more then now() end)
  on conflict (id) do update set name = excluded.name, agreed_at = coalesce(public.profiles.agreed_at, excluded.agreed_at),
    info = case when p_info is null then public.profiles.info else excluded.info end,
    more_agreed_at = case when p_info is null then public.profiles.more_agreed_at when p_more then coalesce(public.profiles.more_agreed_at, now()) end;
  if p_info is not null then update public.profiles set books = b, author_state = old.author_state, author_note = old.author_note where id = auth.uid(); end if;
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

-- 관리자 전용: 회원 목록. p_wait 이면 작가 승인을 기다리는 회원만
drop function if exists public.admin_members(text, integer);
drop function if exists public.admin_members(text, integer, boolean);
create or replace function public.admin_members(p_search text default '', p_from integer default 0, p_wait boolean default false)
returns table (id uuid, name text, email text, ways text, joined timestamptz, last_login timestamptz, agreed boolean, total bigint, info jsonb, photo text, books jsonb, author_state text, author_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select u.id, p.name, u.email::text,
      (select string_agg(distinct i.provider, ',') from auth.identities i where i.user_id = u.id),
      u.created_at, u.last_sign_in_at, p.agreed_at is not null, count(*) over (), p.info, p.photo, p.books, p.author_state, p.author_note
    from auth.users u left join public.profiles p on p.id = u.id
    where (not p_wait or p.author_state = 'wait') and (coalesce(p_search, '') = '' or strpos(lower(concat_ws(' ', p.name, u.email, p.books::text, (select string_agg(e.value, ' ') from jsonb_each_text(p.info) e))), lower(p_search)) > 0)
    order by u.created_at desc, u.id limit 50 offset greatest(p_from, 0);
end $$;

-- 관리자 전용: 작가 승인(p_ok)과 돌려보내기. 화면에서 본 책 정보(p_books)가 그사이 바뀌었으면 처리하지 않음
create or replace function public.admin_review(p_id uuid, p_ok boolean, p_books jsonb, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.profiles set author_state = case when p_ok then 'ok' else 'no' end, author_note = case when p_ok then '' else left(btrim(coalesce(p_note, '')), 200) end
    where id = p_id and author_state <> '' and books = p_books;
  if not found then raise exception 'changed'; end if;
end $$;

-- 관리자 전용: 회원 탈퇴 처리
create or replace function public.admin_remove_member(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or p_id = auth.uid() then raise exception 'not allowed'; end if;
  delete from auth.users where auth.users.id = p_id;
end $$;

revoke execute on function public.isbn_ok(text), public.admin_review(uuid, boolean, jsonb, text), public.save_photo(text), public.new_member(), public.is_admin(), public.save_profile(text, boolean, jsonb, boolean, jsonb), public.delete_me(), public.admin_members(text, integer, boolean), public.admin_remove_member(uuid) from public, anon, authenticated;
grant execute on function public.admin_review(uuid, boolean, jsonb, text), public.save_photo(text), public.is_admin(), public.save_profile(text, boolean, jsonb, boolean, jsonb), public.delete_me(), public.admin_members(text, integer, boolean), public.admin_remove_member(uuid) to authenticated;
