-- =====================================================================
-- ToDo 앱 Supabase(Postgres) 구조 + RLS(행 수준 보안)
-- 사용법: Supabase 대시보드 → SQL Editor → 이 파일 전체를 붙여 넣고 Run
-- 여러 번 실행해도 됩니다(이미 있는 표는 그대로 두고 정책·함수·뷰만 새로 씀).
--
-- 원칙
-- - 모든 표에 RLS 를 켜고, 로그인한 사용자(authenticated)가 자기 행만 다루게 합니다.
-- - 로그인하지 않은 접근(anon)에는 아무 권한도 주지 않습니다.
-- - user_id 는 기본값 auth.uid() 로 자동 기록됩니다(로그인 토큰의 사용자).
-- - 뷰는 security_invoker 로 만들어, 뷰를 통해서도 RLS 가 적용되게 합니다.
-- - 함수는 security invoker(기본값)라 호출한 사용자 권한으로 실행되어 RLS 가 적용됩니다.
-- =====================================================================

-- ---------- 표 ----------
create table if not exists public.todos (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (length(btrim(title)) > 0 and length(title) <= 200),
  priority    smallint not null default 3 check (priority between 1 and 4), -- 1 매우 급함, 2 급함, 3 보통, 4 여유
  memo        text not null default '' check (length(memo) <= 2000),
  due_date    date,
  is_done     boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.tags (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name     text not null check (length(btrim(name)) > 0 and length(name) <= 30),
  color    text not null default '#7F77DD' check (color ~ '^#[0-9A-Fa-f]{6}$')
);
create unique index if not exists tags_user_name_uq on public.tags (user_id, lower(name));

create table if not exists public.todo_tags (
  todo_id  bigint not null references public.todos (id) on delete cascade,
  tag_id   bigint not null references public.tags (id) on delete cascade,
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (todo_id, tag_id)
);

-- 계획 시간표 = 타이틀이 있는 반복 템플릿
create table if not exists public.plan_templates (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (length(btrim(name)) > 0 and length(name) <= 50),
  repeat_days  text not null default '0000000' check (repeat_days ~ '^[01]{7}$'), -- 일~토
  start_date   date not null default current_date,
  created_at   timestamptz not null default now()
);

create table if not exists public.template_blocks (
  id           bigint generated always as identity primary key,
  template_id  bigint not null references public.plan_templates (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (length(btrim(title)) > 0 and length(title) <= 100),
  start_min    smallint not null check (start_min between 0 and 1439),
  end_min      smallint not null check (end_min between 1 and 1440),
  check (end_min > start_min)
);

-- 어떤 계획표를 어느 날짜에 가져왔는지 (자동 가져오기는 하루 한 번)
create table if not exists public.template_applies (
  template_id  bigint not null references public.plan_templates (id) on delete cascade,
  apply_date   date not null,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  applied_at   timestamptz not null default now(),
  primary key (template_id, apply_date)
);

-- 실제 시간표 = 날짜별 체크리스트 (from_plan: 계획에서 복사, false 면 직접 기록)
create table if not exists public.actual_blocks (
  id                 bigint generated always as identity primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id        bigint references public.plan_templates (id) on delete set null,
  template_block_id  bigint references public.template_blocks (id) on delete set null,
  title              text not null check (length(btrim(title)) > 0 and length(title) <= 200),
  act_date           date not null,
  start_min          smallint not null check (start_min between 0 and 1439),
  end_min            smallint not null check (end_min between 1 and 1440),
  from_plan          boolean not null default false,
  is_done            boolean not null default true,
  checked_at         timestamptz,
  memo               text not null default '' check (length(memo) <= 1000),
  check (end_min > start_min)
);

create index if not exists todos_user_priority_idx   on public.todos (user_id, priority);
create index if not exists todos_user_due_idx        on public.todos (user_id, due_date);
create index if not exists todo_tags_tag_idx         on public.todo_tags (tag_id);
create index if not exists plan_templates_user_idx   on public.plan_templates (user_id);
create index if not exists template_blocks_tpl_idx   on public.template_blocks (template_id);
create index if not exists actual_blocks_user_day_idx on public.actual_blocks (user_id, act_date);
create index if not exists actual_blocks_tblock_idx  on public.actual_blocks (template_block_id);
create index if not exists actual_blocks_tpl_idx     on public.actual_blocks (template_id);

-- ---------- RLS: 켜기 ----------
alter table public.todos            enable row level security;
alter table public.tags             enable row level security;
alter table public.todo_tags        enable row level security;
alter table public.plan_templates   enable row level security;
alter table public.template_blocks  enable row level security;
alter table public.template_applies enable row level security;
alter table public.actual_blocks    enable row level security;

-- ---------- RLS: 정책 (로그인한 사용자 = 자기 행만) ----------
-- todos
drop policy if exists todos_select on public.todos;
drop policy if exists todos_insert on public.todos;
drop policy if exists todos_update on public.todos;
drop policy if exists todos_delete on public.todos;
create policy todos_select on public.todos for select to authenticated using (user_id = (select auth.uid()));
create policy todos_insert on public.todos for insert to authenticated with check (user_id = (select auth.uid()));
create policy todos_update on public.todos for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy todos_delete on public.todos for delete to authenticated using (user_id = (select auth.uid()));

-- tags
drop policy if exists tags_select on public.tags;
drop policy if exists tags_insert on public.tags;
drop policy if exists tags_update on public.tags;
drop policy if exists tags_delete on public.tags;
create policy tags_select on public.tags for select to authenticated using (user_id = (select auth.uid()));
create policy tags_insert on public.tags for insert to authenticated with check (user_id = (select auth.uid()));
create policy tags_update on public.tags for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tags_delete on public.tags for delete to authenticated using (user_id = (select auth.uid()));

-- todo_tags: 자기 할 일과 자기 태그끼리만 연결
drop policy if exists todo_tags_select on public.todo_tags;
drop policy if exists todo_tags_insert on public.todo_tags;
drop policy if exists todo_tags_delete on public.todo_tags;
create policy todo_tags_select on public.todo_tags for select to authenticated using (user_id = (select auth.uid()));
create policy todo_tags_insert on public.todo_tags for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.todos t where t.id = todo_id and t.user_id = (select auth.uid()))
  and exists (select 1 from public.tags g where g.id = tag_id and g.user_id = (select auth.uid()))
);
create policy todo_tags_delete on public.todo_tags for delete to authenticated using (user_id = (select auth.uid()));

-- plan_templates
drop policy if exists plan_templates_select on public.plan_templates;
drop policy if exists plan_templates_insert on public.plan_templates;
drop policy if exists plan_templates_update on public.plan_templates;
drop policy if exists plan_templates_delete on public.plan_templates;
create policy plan_templates_select on public.plan_templates for select to authenticated using (user_id = (select auth.uid()));
create policy plan_templates_insert on public.plan_templates for insert to authenticated with check (user_id = (select auth.uid()));
create policy plan_templates_update on public.plan_templates for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy plan_templates_delete on public.plan_templates for delete to authenticated using (user_id = (select auth.uid()));

-- template_blocks: 자기 계획표에만
drop policy if exists template_blocks_select on public.template_blocks;
drop policy if exists template_blocks_insert on public.template_blocks;
drop policy if exists template_blocks_update on public.template_blocks;
drop policy if exists template_blocks_delete on public.template_blocks;
create policy template_blocks_select on public.template_blocks for select to authenticated using (user_id = (select auth.uid()));
create policy template_blocks_insert on public.template_blocks for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.plan_templates p where p.id = template_id and p.user_id = (select auth.uid()))
);
create policy template_blocks_update on public.template_blocks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.plan_templates p where p.id = template_id and p.user_id = (select auth.uid()))
  );
create policy template_blocks_delete on public.template_blocks for delete to authenticated using (user_id = (select auth.uid()));

-- template_applies: 자기 계획표에만
drop policy if exists template_applies_select on public.template_applies;
drop policy if exists template_applies_insert on public.template_applies;
drop policy if exists template_applies_delete on public.template_applies;
create policy template_applies_select on public.template_applies for select to authenticated using (user_id = (select auth.uid()));
create policy template_applies_insert on public.template_applies for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.plan_templates p where p.id = template_id and p.user_id = (select auth.uid()))
);
create policy template_applies_delete on public.template_applies for delete to authenticated using (user_id = (select auth.uid()));

-- actual_blocks: 연결하는 계획표·블록도 자기 것이어야 함
drop policy if exists actual_blocks_select on public.actual_blocks;
drop policy if exists actual_blocks_insert on public.actual_blocks;
drop policy if exists actual_blocks_update on public.actual_blocks;
drop policy if exists actual_blocks_delete on public.actual_blocks;
create policy actual_blocks_select on public.actual_blocks for select to authenticated using (user_id = (select auth.uid()));
create policy actual_blocks_insert on public.actual_blocks for insert to authenticated with check (
  user_id = (select auth.uid())
  and (template_id is null or exists (select 1 from public.plan_templates p where p.id = template_id and p.user_id = (select auth.uid())))
  and (template_block_id is null or exists (select 1 from public.template_blocks b where b.id = template_block_id and b.user_id = (select auth.uid())))
);
create policy actual_blocks_update on public.actual_blocks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (template_id is null or exists (select 1 from public.plan_templates p where p.id = template_id and p.user_id = (select auth.uid())))
    and (template_block_id is null or exists (select 1 from public.template_blocks b where b.id = template_block_id and b.user_id = (select auth.uid())))
  );
create policy actual_blocks_delete on public.actual_blocks for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- 이행률 뷰 (security_invoker: 뷰를 통해서도 RLS 적용) ----------
drop view if exists public.v_completion_daily;
drop view if exists public.v_timetable_daily;

create view public.v_completion_daily with (security_invoker = true) as
  select user_id,
         due_date                              as day,
         count(*)::int                         as planned,
         (count(*) filter (where is_done))::int as done
  from public.todos
  where due_date is not null
  group by user_id, due_date;

create view public.v_timetable_daily with (security_invoker = true) as
  select user_id,
         act_date                                                                as day,
         (count(*) filter (where from_plan))::int                                as planned,
         (count(*) filter (where from_plan and is_done))::int                    as done,
         coalesce(sum(end_min - start_min) filter (where from_plan), 0)::int     as planned_min,
         coalesce(sum(end_min - start_min) filter (where is_done), 0)::int       as done_min
  from public.actual_blocks
  group by user_id, act_date;

-- ---------- 함수 (security invoker: 호출한 사용자 권한 → RLS 적용) ----------
-- 할 일의 태그를 이름 목록으로 바꾸고, 쓰지 않는 태그는 정리
create or replace function public.set_todo_tags(p_todo_id bigint, p_names text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_name   text;
  v_tag    bigint;
  v_count  int;
  v_colors text[] := array['#7F77DD', '#1D9E75', '#D85A30', '#D4537E', '#378ADD', '#BA7517', '#639922', '#E24B4A'];
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.todos where id = p_todo_id) then
    raise exception '할 일을 찾을 수 없어요.' using errcode = 'P0002';
  end if;

  delete from public.todo_tags where todo_id = p_todo_id;
  foreach v_name in array coalesce(p_names, '{}'::text[]) loop
    v_name := left(btrim(v_name), 30);
    continue when v_name = '';
    select id into v_tag from public.tags where lower(name) = lower(v_name);
    if v_tag is null then
      select count(*) into v_count from public.tags;
      insert into public.tags (name, color) values (v_name, v_colors[(v_count % 8) + 1]) returning id into v_tag;
    end if;
    insert into public.todo_tags (todo_id, tag_id) values (p_todo_id, v_tag) on conflict do nothing;
  end loop;

  perform public.prune_tags();
end;
$$;

-- 어떤 할 일에도 붙어 있지 않은 태그 지우기
create or replace function public.prune_tags()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.tags g where not exists (select 1 from public.todo_tags x where x.tag_id = g.id);
$$;

-- 계획표를 그 날짜로 가져오기: 그날 아직 없는 블록만 "체크 안 함"으로 복사
create or replace function public.apply_template(p_template_id bigint, p_date date)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_added int;
begin
  if not exists (select 1 from public.plan_templates where id = p_template_id) then
    raise exception '계획표를 찾을 수 없어요.' using errcode = 'P0002';
  end if;

  insert into public.actual_blocks (template_id, template_block_id, title, act_date, start_min, end_min, from_plan, is_done)
  select b.template_id, b.id, b.title, p_date, b.start_min, b.end_min, true, false
  from public.template_blocks b
  where b.template_id = p_template_id
    and not exists (
      select 1 from public.actual_blocks a where a.act_date = p_date and a.template_block_id = b.id
    );
  get diagnostics v_added = row_count;

  insert into public.template_applies (template_id, apply_date) values (p_template_id, p_date)
  on conflict do nothing;
  return v_added;
end;
$$;

-- 기간 안의 날짜마다, 반복 요일에 맞는 계획표를 한 번씩 자동으로 가져오기
create or replace function public.auto_apply(p_from date, p_to date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  if p_to < p_from or p_to - p_from > 62 then
    raise exception '기간이 올바르지 않아요.' using errcode = '22023';
  end if;
  for r in
    select t.id, d::date as day
    from public.plan_templates t
    cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
    where substr(t.repeat_days, extract(dow from d)::int + 1, 1) = '1'
      and t.start_date <= d::date
      and not exists (
        select 1 from public.template_applies a where a.template_id = t.id and a.apply_date = d::date
      )
  loop
    perform public.apply_template(r.id, r.day);
  end loop;
end;
$$;

-- ---------- 권한: 로그인하지 않은 접근(anon)은 막고, authenticated 만 허용 ----------
revoke all on public.todos, public.tags, public.todo_tags, public.plan_templates,
              public.template_blocks, public.template_applies, public.actual_blocks,
              public.v_completion_daily, public.v_timetable_daily
  from anon, public;
grant select, insert, update, delete on public.todos, public.tags, public.todo_tags, public.plan_templates,
                                        public.template_blocks, public.template_applies, public.actual_blocks
  to authenticated;
grant select on public.v_completion_daily, public.v_timetable_daily to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke all on function public.set_todo_tags(bigint, text[]) from public, anon;
revoke all on function public.prune_tags()                  from public, anon;
revoke all on function public.apply_template(bigint, date)  from public, anon;
revoke all on function public.auto_apply(date, date)        from public, anon;
grant execute on function public.set_todo_tags(bigint, text[]) to authenticated;
grant execute on function public.prune_tags()                  to authenticated;
grant execute on function public.apply_template(bigint, date)  to authenticated;
grant execute on function public.auto_apply(date, date)        to authenticated;

-- Data API(PostgREST)가 새 표·함수를 바로 알아보도록 스키마 정보를 다시 읽게 합니다.
notify pgrst, 'reload schema';
