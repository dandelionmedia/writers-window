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

-- ===== 회원 혜택, 게시판 댓글, 관리자 글쓰기, 방문 통계 =====
-- 표는 모두 서버 함수나 아래 규칙으로만 읽고 씁니다. 탈퇴하면 회원의 기록이 함께 지워집니다.

-- 내 신청 내역: 자세한 신청 내용은 구글 시트에 있고, 여기에는 회원에게 보여 줄 제목과 진행 상황만 둠
create table if not exists public.requests (
  id text primary key check (id ~ '^[0-9a-f]{24}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('contact', 'submit', 'apply')),
  title text not null check (char_length(title) between 1 and 100),
  status text not null default '접수' check (status in ('접수', '검토 중', '답변 완료', '보류')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'), created_at timestamptz not null default now(), primary key (user_id, slug)
);
-- 실행독서 기록: 달마다 고른 책과 읽기를 마친 날
create table if not exists public.reading_goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'), book text not null check (char_length(book) between 1 and 100), pages integer not null check (pages between 1 and 5000), primary key (user_id, month)
);
create table if not exists public.reading_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade, day date not null, primary key (user_id, day)
);
-- 자유게시판 댓글. post_id 는 구글 시트의 글번호
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(), post_id text not null check (post_id ~ '^[0-9a-f]{24}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 500), created_at timestamptz not null default now()
);
create index if not exists comments_post on public.comments (post_id, created_at);
-- 회원 전용 자료
create table if not exists public.materials (id text primary key, sort integer not null default 0, title text not null, summary text not null default '', body text not null);
-- 관리자가 올리는 공지, 새 책, 교육 일정
create table if not exists public.site_posts (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('notice', 'book', 'course')),
  title text not null check (char_length(title) between 2 and 100), data jsonb not null default '{}' check (length(data::text) <= 200000),
  shown boolean not null default true, created_at timestamptz not null default now()
);
-- 방문 통계: 날짜와 페이지별 숫자만. 누가 방문했는지는 저장하지 않음
create table if not exists public.visits (day date not null, path text not null, n integer not null default 1, primary key (day, path));

alter table public.requests enable row level security; alter table public.favorites enable row level security;
alter table public.reading_goals enable row level security; alter table public.reading_days enable row level security;
alter table public.comments enable row level security; alter table public.materials enable row level security;
alter table public.site_posts enable row level security; alter table public.visits enable row level security;
revoke all on public.requests, public.favorites, public.reading_goals, public.reading_days, public.comments, public.materials, public.site_posts, public.visits from anon, authenticated;
grant select on public.requests, public.materials, public.comments to authenticated;
grant select, insert, delete on public.favorites, public.reading_days to authenticated;
grant select, insert, update on public.reading_goals to authenticated;
grant select on public.site_posts to anon, authenticated;

-- 가입 동의까지 마친 회원인지
create or replace function public.joined() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.profiles where id = auth.uid() and agreed_at is not null); $$;

drop policy if exists "own requests" on public.requests; create policy "own requests" on public.requests for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own comments" on public.comments; create policy "own comments" on public.comments for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own favorites" on public.favorites; create policy "own favorites" on public.favorites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.joined()));
drop policy if exists "own goals" on public.reading_goals; create policy "own goals" on public.reading_goals for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.joined()));
drop policy if exists "own days" on public.reading_days; create policy "own days" on public.reading_days for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.joined()) and day between (now() at time zone 'Asia/Seoul')::date - 31 and (now() at time zone 'Asia/Seoul')::date);
drop policy if exists "members read" on public.materials; create policy "members read" on public.materials for select to authenticated using ((select public.joined()));
drop policy if exists "shown posts" on public.site_posts; create policy "shown posts" on public.site_posts for select to anon, authenticated using (shown);

-- 내 회원 카드: 게시판(Apps Script)이 로그인한 회원인지 확인할 때 씀
create or replace function public.my_card() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'author', author_state = 'ok', 'state', author_state) from public.profiles where id = auth.uid() and agreed_at is not null;
$$;

create or replace function public.request_add(p_id text, p_kind text, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.joined() or (select count(*) from public.requests where user_id = auth.uid()) >= 50 then raise exception 'not allowed'; end if;
  insert into public.requests (id, user_id, kind, title) values (p_id, auth.uid(), p_kind, left(btrim(p_title), 100)) on conflict (id) do nothing;
end $$;

-- 댓글: 누구나 읽고, 회원만 씀. 회원 번호와 이메일은 내보내지 않음
create or replace function public.comments_of(p_posts text[]) returns table (id uuid, post_id text, name text, author boolean, body text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.post_id, p.name, p.author_state = 'ok', c.body, c.created_at, coalesce(c.user_id = auth.uid(), false)
  from public.comments c join public.profiles p on p.id = c.user_id where c.post_id = any (p_posts[1:50]) order by c.created_at limit 500;
$$;
create or replace function public.comment_add(p_post text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.joined() then raise exception 'not allowed'; end if;
  if (select count(*) from regexp_matches(p_body, 'https?://|www\.', 'gi')) > 1 then raise exception 'links'; end if;
  if p_body ~ '(^|[^0-9])01[016789][- .]?[0-9]{3,4}[- .]?[0-9]{4}([^0-9]|$)|(^|[^0-9])[0-9]{6}-[1-4][0-9]{6}([^0-9]|$)|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}' then raise exception 'private'; end if;
  if (select count(*) from public.comments where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 10 then raise exception 'busy'; end if;
  insert into public.comments (post_id, user_id, body) values (p_post, auth.uid(), btrim(p_body));
end $$;
create or replace function public.comment_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.comments where id = p_id and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'not allowed'; end if;
end $$;

-- 방문 수 올리기. 정해진 모양의 주소만, 하루 300종류까지
create or replace function public.hit(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_path is null or p_path !~ '^(visit|/|/[a-z0-9/-]{1,80}/|buy:[a-z0-9-]{1,60}:[a-z0-9]{1,20})$' then return; end if;
  update public.visits set n = n + 1 where day = d and path = p_path;
  if not found and (select count(*) from public.visits where day = d) < 300 then
    insert into public.visits (day, path) values (d, p_path) on conflict (day, path) do update set n = public.visits.n + 1;
  end if;
end $$;

-- 관리자 전용
create or replace function public.admin_stats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f date := (now() at time zone 'Asia/Seoul')::date - least(greatest(p_days, 1), 365) + 1;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'days', (select coalesce(jsonb_agg(x order by x ->> 'day'), '[]') from (select jsonb_build_object('day', day, 'visit', sum(n) filter (where path = 'visit'), 'view', sum(n) filter (where path like '/%')) x from public.visits where day >= f group by day) t),
    'pages', (select coalesce(jsonb_agg(jsonb_build_array(path, s) order by s desc), '[]') from (select path, sum(n) s from public.visits where day >= f and path like '/%' group by path order by 2 desc limit 15) t),
    'buys', (select coalesce(jsonb_agg(jsonb_build_array(path, s) order by s desc), '[]') from (select path, sum(n) s from public.visits where day >= f and path like 'buy:%' group by path order by 2 desc limit 15) t),
    'members', (select count(*) from public.profiles where agreed_at is not null));
end $$;
create or replace function public.admin_requests(p_ids text[]) returns table (id text, status text, note text, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select r.id, r.status, r.note, p.name from public.requests r join public.profiles p on p.id = r.user_id where r.id = any (p_ids);
end $$;
create or replace function public.admin_request_set(p_id text, p_status text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.requests set status = p_status, note = left(btrim(coalesce(p_note, '')), 500), updated_at = now() where id = p_id;
  if not found then raise exception 'gone'; end if;
end $$;
-- 시트에서 신청이나 글을 지울 때 회원 쪽 기록과 댓글도 함께 지움
create or replace function public.admin_forget(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.requests where id = p_id; delete from public.comments where post_id = p_id;
end $$;
create or replace function public.admin_posts() returns setof public.site_posts
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select * from public.site_posts order by created_at desc limit 200;
end $$;
create or replace function public.admin_post_save(p_id uuid, p_kind text, p_title text, p_data jsonb, p_shown boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or jsonb_typeof(p_data) <> 'object' or coalesce(p_data ->> 'url', '') !~ '^(https://.*)?$' or coalesce(p_data ->> 'cover', '') !~ '^(data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$' then raise exception 'not allowed'; end if;
  insert into public.site_posts (id, kind, title, data, shown) values (coalesce(p_id, gen_random_uuid()), p_kind, btrim(p_title), p_data, p_shown)
    on conflict (id) do update set title = excluded.title, data = excluded.data, shown = excluded.shown;
end $$;
create or replace function public.admin_post_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.site_posts where id = p_id;
end $$;
-- 작가 승인 결과를 메일로 알릴 때 Apps Script 가 씀
create or replace function public.admin_author(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return (select jsonb_build_object('name', p.name, 'email', u.email, 'state', p.author_state, 'note', p.author_note) from public.profiles p join auth.users u on u.id = p.id where p.id = p_id);
end $$;

revoke execute on function public.joined(), public.my_card(), public.request_add(text, text, text), public.comments_of(text[]), public.comment_add(text, text), public.comment_remove(uuid), public.hit(text), public.admin_stats(integer), public.admin_requests(text[]), public.admin_request_set(text, text, text), public.admin_forget(text), public.admin_posts(), public.admin_post_save(uuid, text, text, jsonb, boolean), public.admin_post_remove(uuid), public.admin_author(uuid) from public, anon, authenticated;
grant execute on function public.joined(), public.my_card(), public.request_add(text, text, text), public.comments_of(text[]), public.comment_add(text, text), public.comment_remove(uuid), public.hit(text), public.admin_stats(integer), public.admin_requests(text[]), public.admin_request_set(text, text, text), public.admin_forget(text), public.admin_posts(), public.admin_post_save(uuid, text, text, jsonb, boolean), public.admin_post_remove(uuid), public.admin_author(uuid) to authenticated;
grant execute on function public.comments_of(text[]), public.hit(text) to anon;

-- ===== 독서기록과 공지사항 게시판: 관리자만 쓰고 고치고 지움 =====
-- 미리 만든 글(홈페이지 파일)은 id 가 주소 이름이고, 고치거나 지우면 여기에 적힌 내용이 앞섬. 새로 쓴 글의 id 는 w- 로 시작
create table if not exists public.board_posts (
  board text not null check (board in ('log', 'notice')), id text not null check (id ~ '^[a-z0-9-]{1,60}$'),
  title text not null default '' check (char_length(title) <= 150), book text not null default '' check (char_length(book) <= 100), day date,
  body jsonb check (jsonb_typeof(body) = 'array' and length(body::text) <= 200000),
  thumb text not null default '' check (thumb = '' or (length(thumb) <= 40000 and thumb ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  removed boolean not null default false, updated_at timestamptz not null default now(), primary key (board, id)
);
create table if not exists public.board_pics (
  id uuid primary key, board text not null check (board in ('log', 'notice')), post text not null check (post ~ '^[a-z0-9-]{1,60}$'),
  data text not null check (length(data) <= 900000 and data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'), created_at timestamptz not null default now()
);
create index if not exists board_pics_post on public.board_pics (board, post);
alter table public.board_posts enable row level security; alter table public.board_pics enable row level security;
revoke all on public.board_posts, public.board_pics from anon, authenticated;
-- 댓글은 자유게시판 글번호나 log-글이름 에만 달 수 있음
alter table public.comments drop constraint if exists comments_post_id_check;
alter table public.comments add constraint comments_post_id_check check (post_id ~ '^([0-9a-f]{24}|log-[a-z0-9-]{1,60})$');

create or replace function public.board_list(p_board text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(case when removed and not (select public.is_admin()) then jsonb_build_object('id', id, 'removed', true)
      else jsonb_build_object('id', id, 'title', title, 'book', book, 'day', day, 'thumb', thumb, 'removed', removed) end), '[]') from public.board_posts where board = p_board),
    'talks', (select coalesce(jsonb_object_agg(k, n), '{}') from (select substr(post_id, 5) k, count(*) n from public.comments where p_board = 'log' and post_id like 'log-%' group by post_id) t));
$$;
create or replace function public.board_post(p_board text, p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when removed then jsonb_build_object('removed', true) else jsonb_build_object('title', title, 'book', book, 'day', day, 'body', body, 'removed', false) end
  from public.board_posts where board = p_board and id = p_id;
$$;
create or replace function public.board_pics_of(p_board text, p_id text) returns table (id uuid, data text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.data from public.board_pics i join public.board_posts p on p.board = i.board and p.id = i.post where i.board = p_board and i.post = p_id and not p.removed;
$$;
create or replace function public.admin_board_pic(p_board text, p_post text, p_id uuid, p_data text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.board_pics (id, board, post, data) values (p_id, p_board, p_post, p_data) on conflict (id) do nothing;
end $$;
create or replace function public.admin_board_save(p_board text, p_id text, p_title text, p_book text, p_day date, p_body jsonb, p_thumb text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or char_length(btrim(coalesce(p_title, ''))) < 2 or p_day is null or p_body is null then raise exception 'not allowed'; end if;
  insert into public.board_posts (board, id, title, book, day, body, thumb) values (p_board, p_id, btrim(p_title), btrim(coalesce(p_book, '')), p_day, p_body, coalesce(p_thumb, ''))
    on conflict (board, id) do update set title = excluded.title, book = excluded.book, day = excluded.day, body = excluded.body, thumb = excluded.thumb, removed = false, updated_at = now();
  -- 본문에서 뺀 사진과, 글을 올리지 않고 그만둔 지 하루 지난 사진을 지움
  delete from public.board_pics i where (i.board = p_board and i.post = p_id and position(i.id::text in p_body::text) = 0)
    or (i.created_at < now() - interval '1 day' and not exists (select 1 from public.board_posts p where p.board = i.board and p.id = i.post));
end $$;
-- 새로 쓴 글은 사진, 댓글과 함께 완전히 지우고, 미리 만든 글은 숨김(되돌릴 수 있음)
create or replace function public.admin_board_remove(p_board text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_id like 'w-%' then
    delete from public.board_posts where board = p_board and id = p_id; delete from public.board_pics where board = p_board and post = p_id;
    if p_board = 'log' then delete from public.comments where post_id = 'log-' || p_id; end if;
  else
    insert into public.board_posts (board, id, removed) values (p_board, p_id, true) on conflict (board, id) do update set removed = true, updated_at = now();
  end if;
end $$;
create or replace function public.admin_board_back(p_board text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.board_posts where board = p_board and id = p_id and body is null;
  update public.board_posts set removed = false, updated_at = now() where board = p_board and id = p_id;
end $$;
-- 지운 글에는 댓글을 달 수 없음
create or replace function public.comment_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.board_posts where board = 'log' and 'log-' || id = new.post_id and removed) then raise exception 'not allowed'; end if;
  return new;
end $$;
drop trigger if exists on_comment on public.comments;
create trigger on_comment before insert on public.comments for each row execute function public.comment_open();

revoke execute on function public.board_list(text), public.board_post(text, text), public.board_pics_of(text, text), public.admin_board_pic(text, text, uuid, text), public.admin_board_save(text, text, text, text, date, jsonb, text), public.admin_board_remove(text, text), public.admin_board_back(text, text), public.comment_open() from public, anon, authenticated;
grant execute on function public.board_list(text), public.board_post(text, text), public.board_pics_of(text, text) to anon, authenticated;
grant execute on function public.admin_board_pic(text, text, uuid, text), public.admin_board_save(text, text, text, text, date, jsonb, text), public.admin_board_remove(text, text), public.admin_board_back(text, text) to authenticated;

-- ===== 관리자 대시보드: 실시간 방문과 전체 현황 =====
-- 방문 한 번이 한 줄. 이름, 이메일, IP 주소는 저장하지 않고, IP 는 지역을 찾는 순간에만 씀. 90일이 지나면 지움
create table if not exists public.visit_sessions (
  id uuid primary key, started timestamptz not null default now(), seen timestamptz not null default now(), path text not null, views integer not null default 1,
  who text not null default '', device text not null, os text not null, browser text not null, screen text not null default '', place text not null default '', came text not null, again boolean not null default false
);
create index if not exists visit_sessions_started on public.visit_sessions (started); create index if not exists visit_sessions_seen on public.visit_sessions (seen);
-- IP 대역별 지역. 비어 있으면 나라까지만 알 수 있음
create table if not exists public.ip_regions (lo inet primary key, hi inet not null, place text not null);
alter table public.visit_sessions enable row level security; alter table public.ip_regions enable row level security;
revoke all on public.visit_sessions, public.ip_regions from anon, authenticated;

create or replace function public.visit_place() returns text
language plpgsql stable security definer set search_path = '' as $$
declare h json; ip inet; r text;
begin
  h := nullif(current_setting('request.headers', true), '')::json;
  begin ip := btrim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1)))::inet; exception when others then ip := null; end;
  if ip is not null then
    select case when ip <= x.hi then x.place end into r from (select hi, place from public.ip_regions where lo <= ip and family(lo) = family(ip) order by lo desc limit 1) x;
  end if;
  return coalesce(r, case when h ->> 'cf-ipcountry' ~ '^[A-Z]{2}$' then h ->> 'cf-ipcountry' else '' end);
exception when others then return '';
end $$;

create or replace function public.visit_ping(p_id uuid, p_path text, p_new boolean, p_device text, p_os text, p_browser text, p_screen text, p_came text, p_again boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare w text := '';
begin
  if p_id is null or p_path is null or p_path !~ '^(/|/[a-z0-9/-]{1,80}/)$' or public.is_admin() then return; end if;
  if auth.uid() is not null then select case when author_state = 'ok' then '출간 작가' when info ->> 'kind' = '출간 작가' then '작가 승인 대기' else coalesce(info ->> 'kind', '회원') end into w from public.profiles where id = auth.uid() and agreed_at is not null; end if;
  update public.visit_sessions set seen = now(), path = p_path, views = least(views + case when p_new then 1 else 0 end, 9999), who = coalesce(nullif(w, ''), who) where id = p_id and started > now() - interval '1 day';
  if found then return; end if;
  if p_device not in ('스마트폰', '태블릿', 'PC') or p_os not in ('안드로이드', '아이폰·아이패드', '윈도우', '맥', '리눅스', '기타') or p_browser not in ('크롬', '사파리', '엣지', '삼성 인터넷', '네이버 앱', '카카오톡', '인스타그램', '페이스북', '웨일', '파이어폭스', '기타')
    or p_came not in ('직접 방문', '네이버', '구글', '다음', '카카오톡', '인스타그램', '페이스북', '유튜브', '유쌤클래스', 'AI 검색', '다른 사이트') or p_screen !~ '^[0-9]{2,5}x[0-9]{2,5}$' then return; end if;
  if (select count(*) from public.visit_sessions where started > now() - interval '1 minute') >= 200 or (select count(*) from public.visit_sessions where started > now() - interval '1 day') >= 20000 then return; end if;
  insert into public.visit_sessions (id, path, who, device, os, browser, screen, place, came, again) values (p_id, p_path, coalesce(w, ''), p_device, p_os, p_browser, p_screen, public.visit_place(), p_came, coalesce(p_again, false)) on conflict (id) do nothing;
  if random() < 0.02 then delete from public.visit_sessions where started < now() - interval '90 days'; end if;
end $$;

-- 지금 보고 있는 사람: 최근 100초 안에 신호를 보낸 화면
create or replace function public.admin_live() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'now', (select count(*) from public.visit_sessions where seen > now() - interval '100 seconds'),
    'today', (select count(*) from public.visit_sessions where started >= d), 'views', (select coalesce(sum(views), 0) from public.visit_sessions where started >= d),
    'list', (select coalesce(jsonb_agg(to_jsonb(x) order by x.seen desc), '[]') from (select started, seen, seen > now() - interval '100 seconds' as live, path, views, who, device, os, browser, screen, place, came, again from public.visit_sessions where started >= d or seen > now() - interval '100 seconds' order by seen desc limit 100) x));
end $$;
create or replace function public.admin_dash(p_days integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Seoul')::date; f timestamptz := (t - least(greatest(p_days, 1), 90) + 1)::timestamp at time zone 'Asia/Seoul'; d timestamptz := t::timestamp at time zone 'Asia/Seoul';
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'groups', (select coalesce(jsonb_object_agg(k, v), '{}') from (select k, jsonb_agg(jsonb_build_array(name, n) order by n desc) v from (
        select g.k, g.name, count(*) n from public.visit_sessions s cross join lateral (values ('device', s.device), ('place', s.place), ('who', s.who), ('came', s.came), ('browser', s.browser), ('os', s.os), ('again', s.again::text)) g(k, name) where s.started >= f group by g.k, g.name) a group by k) b),
    'hours', (select coalesce(jsonb_object_agg(h, n), '{}') from (select extract(hour from started at time zone 'Asia/Seoul')::int h, count(*) n from public.visit_sessions where started >= f group by 1) a),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'visit', v, 'view', w) order by day), '[]') from (select day, sum(n) filter (where path = 'visit') v, sum(n) filter (where path like '/%') w from public.visits where day > t - 30 group by day) a),
    'members', (select count(*) from public.profiles where agreed_at is not null), 'joined', (select count(*) from public.profiles where agreed_at >= d), 'week', (select count(*) from public.profiles where agreed_at >= d - interval '6 days'),
    'wait', (select count(*) from public.profiles where author_state = 'wait'), 'kinds', (select coalesce(jsonb_agg(jsonb_build_array(k, n) order by n desc), '[]') from (select coalesce(info ->> 'kind', '구분 없음') k, count(*) n from public.profiles where agreed_at is not null group by 1) a),
    'newest', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (select name, coalesce(info ->> 'kind', '') as kind, agreed_at as at from public.profiles where agreed_at is not null order by agreed_at desc limit 5) x),
    'talks', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (select p.name, c.body, c.post_id as post, c.created_at as at from public.comments c join public.profiles p on p.id = c.user_id order by c.created_at desc limit 5) x),
    'talk_week', (select count(*) from public.comments where created_at >= d - interval '6 days'));
end $$;
revoke execute on function public.visit_place(), public.visit_ping(uuid, text, boolean, text, text, text, text, text, boolean), public.admin_live(), public.admin_dash(integer) from public, anon, authenticated;
grant execute on function public.visit_ping(uuid, text, boolean, text, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.admin_live(), public.admin_dash(integer) to authenticated;
