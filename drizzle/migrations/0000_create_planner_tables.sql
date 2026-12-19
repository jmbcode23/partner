create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  duration_days integer,
  is_indefinite boolean not null default false,
  created_at timestamptz not null default now(),
  constraint projects_duration_valid check ((is_indefinite and duration_days is null) or (not is_indefinite and duration_days > 0))
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null default 'Meeting notes',
  raw_text text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create table public.action_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  note_id uuid references public.notes(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  detail text not null default '',
  owner text not null check (char_length(btrim(owner)) between 1 and 120),
  due_at timestamptz not null,
  duration_days numeric(6,2) not null check (duration_days > 0),
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'due' check (status in ('due', 'done')),
  source_excerpt text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index projects_user_created_idx on public.projects (user_id, created_at desc);
create index notes_user_created_idx on public.notes (user_id, created_at desc);
create index notes_project_idx on public.notes (project_id, created_at desc);
create index action_items_user_due_idx on public.action_items (user_id, due_at, id);
create index action_items_project_due_idx on public.action_items (project_id, due_at, id);
create index action_items_note_idx on public.action_items (note_id);

alter table public.projects enable row level security;
alter table public.notes enable row level security;
alter table public.action_items enable row level security;

create policy "People manage their own projects" on public.projects for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "People manage their own notes" on public.notes for all to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = notes.project_id and p.user_id = (select auth.uid()))) with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = notes.project_id and p.user_id = (select auth.uid())));
create policy "People manage their own action items" on public.action_items for all to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = action_items.project_id and p.user_id = (select auth.uid()))) with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = action_items.project_id and p.user_id = (select auth.uid())));

grant select, insert, update, delete on public.projects, public.notes, public.action_items to authenticated;

create or replace function public.save_note_with_actions(
  p_project_id uuid,
  p_title text,
  p_raw_text text,
  p_summary text,
  p_actions jsonb
) returns table(note_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_note_id uuid;
  v_action jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projects p where p.id = p_project_id and p.user_id = auth.uid()) then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_actions) <> 'array' or jsonb_array_length(p_actions) > 40 then
    raise exception 'Invalid action list' using errcode = '22023';
  end if;
  insert into public.notes (user_id, project_id, title, raw_text, summary)
  values (auth.uid(), p_project_id, left(nullif(btrim(p_title), ''), 120), p_raw_text, p_summary)
  returning id into v_note_id;
  for v_action in select value from jsonb_array_elements(p_actions)
  loop
    insert into public.action_items (
      user_id, project_id, note_id, title, detail, owner, due_at, duration_days, priority, source_excerpt
    ) values (
      auth.uid(), p_project_id, v_note_id,
      left(btrim(v_action->>'title'), 240),
      coalesce(v_action->>'detail', ''),
      left(btrim(v_action->>'owner'), 120),
      (v_action->>'due_at')::timestamptz,
      (v_action->>'duration_days')::numeric,
      coalesce((v_action->>'priority')::smallint, 2),
      coalesce(v_action->>'source_excerpt', '')
    );
  end loop;
  return query select v_note_id;
end;
$$;

revoke execute on function public.save_note_with_actions(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.save_note_with_actions(uuid, text, text, text, jsonb) to authenticated;