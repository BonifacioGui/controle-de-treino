begin;
-- No access to workout_history, profiles or body_stats. Members explicitly
-- publish a weekly summary. A user belongs to at most one circle at a time.
create table public.solo_circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  invite uuid not null unique default gen_random_uuid()
);
create table public.solo_members (
  member_id uuid primary key references auth.users(id) on delete cascade,
  circle_id uuid not null references public.solo_circles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  nickname text not null check(char_length(nickname) between 1 and 30),
  week_start date, days int check(days between 0 and 7), records int check(records between 0 and 9999),
  plan jsonb check(pg_column_size(plan)<100000)
);
create table public.solo_applause (
  sender uuid references public.solo_members(member_id) on delete cascade,
  recipient uuid references public.solo_members(member_id) on delete cascade,
  week_start date not null, primary key(sender,recipient,week_start)
);
alter table public.solo_circles enable row level security;
alter table public.solo_members enable row level security;
alter table public.solo_applause enable row level security;
revoke all on public.solo_circles,public.solo_members,public.solo_applause from public,anon,authenticated;

create function public.solo_circle(op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  target uuid;
  monday date := date_trunc('week',now() at time zone 'America/Sao_Paulo')::date;
  nickname_input text := trim(payload->>'nickname');
begin
  if uid is null then raise exception 'authentication required'; end if;
  select circle_id into cid from public.solo_members where member_id=uid for update;
  if op in ('create','join') then
    if cid is not null then raise exception 'already joined'; end if;
    if op='create' then
      insert into public.solo_circles(owner_id) values(uid) returning id into cid;
    else
      select id into cid from public.solo_circles where invite=(payload->>'invite')::uuid for update;
      if cid is null then raise exception 'invalid invite'; end if;
    end if;
    insert into public.solo_members(member_id,circle_id,nickname) values(uid,cid,nickname_input);
  elsif cid is null then return null;
  elsif op='leave' then
    delete from public.solo_circles where owner_id=uid;
    delete from public.solo_members where member_id=uid;
    return null;
  elsif op='rotate' then
    update public.solo_circles set invite=gen_random_uuid() where owner_id=uid;
  elsif op='report' then
    update public.solo_members set days=(payload->>'days')::int, records=(payload->>'records')::int,
      week_start=monday where member_id=uid;
  elsif op='plan' then
    update public.solo_members set plan=payload->'plan' where member_id=uid;
  elsif op='cheer' then
    select member_id into target from public.solo_members where token=(payload->>'token')::uuid
      and circle_id=cid and member_id<>uid and week_start=monday and records>0;
    if target is null then raise exception 'no record'; end if;
    insert into public.solo_applause values(uid,target,monday) on conflict do nothing;
  elsif op<>'read' then raise exception 'unknown action';
  end if;
  return jsonb_build_object('invite',(select invite from public.solo_circles where id=cid and owner_id=uid),
    'members',(select jsonb_agg(jsonb_build_object('token',m.token,'nickname',m.nickname,'me',m.member_id=uid,
      'plan',m.plan,'days',case when m.week_start=monday then m.days end,
      'records',case when m.week_start=monday then m.records end,
      'cheers',(select count(*) from public.solo_applause where recipient=m.member_id and week_start=monday)))
    from public.solo_members m where m.circle_id=cid));
end;
$$;
revoke all on function public.solo_circle(text,jsonb) from public,anon;
grant execute on function public.solo_circle(text,jsonb) to authenticated;
commit;
