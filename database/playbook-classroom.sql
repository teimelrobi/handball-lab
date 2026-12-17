-- Schema for the Playbook classroom. The original owner-only editor table and
-- its policies remain unchanged. Only the authenticated RPC is exposed.
create schema playbook_school;
revoke all on schema playbook_school from public, anon, authenticated;
grant usage on schema playbook_school to authenticated;

create table playbook_school.members (
  id uuid primary key default gen_random_uuid(),
  coach uuid not null references auth.users(id) on delete cascade,
  team text not null check (length(team) between 1 and 80),
  nickname text not null check (length(nickname) between 1 and 60),
  position text not null check (position in ('a1','a2','a3','a4','a5','a6','gk','d1','d2','d3','d4','d5','d6')),
  code uuid unique default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '7 days',
  learner uuid references auth.users(id) on delete cascade,
  check (learner is distinct from coach and ((learner is null) = (code is not null))),
  unique (coach,team,learner)
);
create index members_by_learner on playbook_school.members(learner);
create table playbook_school.lessons (
  id uuid primary key default gen_random_uuid(),
  coach uuid not null,
  team text not null check (length(team) between 1 and 80),
  play_id text not null,
  revision uuid not null,
  title text not null,
  variants jsonb not null,
  published timestamptz not null default now(),
  active boolean not null default true,
  foreign key (coach,play_id) references public.handball_playbook(user_id,play_id) on delete cascade
);
create unique index live_lesson on playbook_school.lessons(coach,team,play_id) where active;
create index lesson_by_source on playbook_school.lessons(coach,play_id);
create table playbook_school.progress (
  lesson uuid references playbook_school.lessons(id) on delete cascade,
  member uuid references playbook_school.members(id) on delete cascade,
  variant integer not null,
  opened timestamptz not null default now(),
  views integer not null default 1,
  attempts integer not null default 0,
  last_score integer,
  best integer,
  answered timestamptz,
  primary key (lesson,member,variant)
);
create index progress_by_member on playbook_school.progress(member);
alter table playbook_school.members enable row level security;
alter table playbook_school.lessons enable row level security;
alter table playbook_school.progress enable row level security;
revoke all on all tables in schema playbook_school from public, anon, authenticated;

-- Every read and mutation is scoped to the logged-in user. Player responses
-- exclude invitations, other members, answer keys and unpublished drafts.
create function playbook_school.classroom(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  actor uuid := auth.uid();
  grp text := btrim(regexp_replace(coalesce(args->>'team',''),'[[:space:]]+',' ','g'));
  nick text := btrim(coalesce(args->>'nickname',''));
  m playbook_school.members%rowtype;
  l playbook_school.lessons%rowtype;
  src public.handball_playbook%rowtype;
  v jsonb; q jsonb; choices jsonb; questions jsonb;
  vi integer; i integer; picked integer; score integer := 0;
  details jsonb := '[]'::jsonb;
begin
  if actor is null or not exists(select 1 from auth.users where id=actor and not is_anonymous) then
    raise exception 'Jelentkezz be a saját fiókodba.';
  end if;
  if op = 'invite' then
    if length(grp) not between 1 and 80 or length(nick) not between 1 and 60 then
      raise exception 'Adj meg csapatot és játékosnevet.';
    end if;
    insert into playbook_school.members(coach,team,nickname,position)
      values(actor,grp,nick,args->>'position') returning * into m;
    return jsonb_build_object('id',m.id,'code',m.code);
  elsif op = 'join' then
    select * into m from playbook_school.members
      where code=(args->>'code')::uuid and learner is null and expires_at>now() for update;
    if not found then raise exception 'A meghívó hibás, lejárt vagy már felhasználták.'; end if;
    if actor=m.coach then raise exception 'Ezt a meghívót a játékos a saját fiókjával használhatja.'; end if;
    if exists(select from playbook_school.members where coach=m.coach and team=m.team and learner=actor)
      then raise exception 'Már tagja vagy ennek a csapatnak.'; end if;
    update playbook_school.members set learner=actor,code=null where id=m.id;
    return jsonb_build_object('team',m.team);
  elsif op in ('revoke','position','renew') then
    select * into m from playbook_school.members where coach=actor and id=(args->>'member')::uuid for update;
    if not found then raise exception 'A meghívó már nem érhető el.'; end if;
    if op='revoke' then
      delete from playbook_school.members where id=m.id;
    elsif op='position' then
      update playbook_school.members set position=args->>'position' where id=m.id;
    elsif m.learner is null then
      update playbook_school.members set code=gen_random_uuid(),expires_at=now()+interval '7 days' where id=m.id;
    else raise exception 'A játékos már csatlakozott.'; end if;
    return '{}'::jsonb;
  elsif op='publish' then
    select * into src from public.handball_playbook
      where user_id=actor and play_id=args->>'play' and revision=(args->>'revision')::uuid for update;
    if not found then raise exception 'A figura megváltozott. Frissítsd a listát.'; end if;
    if length(grp) not between 1 and 80 or jsonb_typeof(args->'variants') is distinct from 'array'
       or jsonb_array_length(args->'variants') not between 1 and 100
       or octet_length(args::text)>5000000 then raise exception 'Hiányos vagy túl nagy tananyag.'; end if;
    for v in select value from jsonb_array_elements(args->'variants') loop
      if jsonb_typeof(v->'frames') is distinct from 'array' or jsonb_array_length(v->'frames') < 1
        or jsonb_typeof(v->'questions') is distinct from 'array' or jsonb_array_length(v->'questions')>200
        or jsonb_typeof(v->'name') is distinct from 'string' then raise exception 'Hibás változat.'; end if;
      for q in select value from jsonb_array_elements(v->'questions') loop
        choices := q->'options';
        if jsonb_typeof(choices) is distinct from 'array' or jsonb_array_length(choices) not between 2 and 4
          or coalesce(q->>'correct','') !~ '^[0-3]$' or (q->>'correct')::int >= jsonb_array_length(choices)
          or coalesce(q->>'step','') !~ '^[0-9]+$' or (q->>'step')::int >= jsonb_array_length(v->'frames')
          or coalesce(btrim(q->>'text'),'')='' then raise exception 'Hiányos tesztkérdés.'; end if;
      end loop;
    end loop;
    select * into l from playbook_school.lessons where coach=actor and team=grp and play_id=src.play_id and active for update;
    if l.id is distinct from (args->>'replace')::uuid then raise exception 'Közben változott a kiadás. Frissítsd a listát.'; end if;
    if l.id is not null then
      if src.revision=l.revision then raise exception 'Ezt a változatot már kiadtad.'; end if;
      update playbook_school.lessons set active=false where id=l.id;
    end if;
    insert into playbook_school.lessons(coach,team,play_id,revision,title,variants)
      values(actor,grp,src.play_id,src.revision,src.data->>'name',args->'variants') returning * into l;
    return jsonb_build_object('id',l.id);
  elsif op='withdraw' then
    update playbook_school.lessons set active=false where coach=actor and id=(args->>'lesson')::uuid and active;
    if not found then raise exception 'A kiadott figura már nem aktív.'; end if;
    return '{}'::jsonb;
  elsif op in ('coach','student') then
    return jsonb_build_object(
      'members',coalesce((select jsonb_agg(jsonb_build_object(
         'id',id,'team',team,'nickname',nickname,'position',position,'joined',learner is not null,
         'code',case when op='coach' then code end,'expires',expires_at) order by team,nickname)
         from playbook_school.members where (op='coach' and coach=actor) or (op='student' and learner=actor)),'[]'),
      'lessons',coalesce((select jsonb_agg(jsonb_build_object(
         'id',s.id,'team',s.team,'title',s.title,'published',s.published,'active',s.active,
         'member',student.id,'play',case when op='coach' then s.play_id end,
         'revision',case when op='coach' then s.revision end,
         'variants',(select jsonb_agg(jsonb_build_object('name',item->>'name','count',jsonb_array_length(item->'questions')) order by ord)
             from jsonb_array_elements(s.variants) with ordinality as x(item,ord)),
         'progress',coalesce((select jsonb_agg(to_jsonb(p)-'lesson') from playbook_school.progress p
             where p.lesson=s.id and (op='coach' or p.member=student.id)),'[]')) order by s.published desc)
         from playbook_school.lessons s
         left join playbook_school.members student on op='student' and student.coach=s.coach and student.team=s.team and student.learner=actor
         where (op='coach' and s.coach=actor) or (op='student' and s.active and student.id is not null)),'[]'));
  elsif op in ('open','submit') then
    select s.* into l from playbook_school.lessons s join playbook_school.members b on b.coach=s.coach and b.team=s.team
      where s.active and s.id=(args->>'lesson')::uuid and b.learner=actor for share of s,b;
    if not found then raise exception 'A tananyag már nem elérhető. Frissítsd a listát.'; end if;
    select * into strict m from playbook_school.members where coach=l.coach and team=l.team and learner=actor;
    vi := (args->>'variant')::int;
    if vi is null or vi<0 or vi>=jsonb_array_length(l.variants) then raise exception 'Hibás változat.'; end if;
    v := l.variants->vi;
    questions := v->'questions';
    if op='open' then
      insert into playbook_school.progress as p(lesson,member,variant) values(l.id,m.id,vi)
        on conflict (lesson,member,variant) do update set opened=now(),views=p.views+1;
      return jsonb_build_object('name',v->>'name','frames',v->'frames','guide',v->'guide','position',m.position,
        'questions',coalesce((select jsonb_agg(jsonb_build_object('text',item->>'text','step',item->'step','options',item->'options') order by ord)
          from jsonb_array_elements(questions) with ordinality as z(item,ord)),'[]'));
    end if;
    if jsonb_typeof(args->'answers') is distinct from 'array' or jsonb_array_length(questions)=0 or
       jsonb_array_length(args->'answers')<>jsonb_array_length(questions) then raise exception 'Válaszolj minden kérdésre.'; end if;
    for i in 0..jsonb_array_length(questions)-1 loop
      q := questions->i;
      if coalesce(args->'answers'->>i,'') !~ '^[0-3]$' then raise exception 'Érvénytelen válasz.'; end if;
      picked := (args->'answers'->>i)::int;
      if picked>=jsonb_array_length(q->'options') then raise exception 'Érvénytelen válasz.'; end if;
      if picked=(q->>'correct')::int then score:=score+1; end if;
      details:=details || jsonb_build_array(jsonb_build_object('correct',(q->>'correct')::int,'explanation',q->>'explanation'));
    end loop;
    update playbook_school.progress set attempts=attempts+1, answered=now(),last_score=score,best=greatest(best,score)
      where lesson=l.id and member=m.id and variant=vi;
    if not found then raise exception 'Nyisd meg újra a változatot.'; end if;
    return jsonb_build_object('score',score,'total',jsonb_array_length(questions),'details',details);
  end if;
  raise exception 'Ismeretlen művelet.';
end;
$body$;
revoke all on function playbook_school.classroom(text,jsonb) from public,anon,authenticated;
grant execute on function playbook_school.classroom(text,jsonb) to authenticated;
create function public.playbook_classroom(op text, args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path = '' as
  'select playbook_school.classroom(op,args)';
revoke all on function public.playbook_classroom(text,jsonb) from public,anon,authenticated;
grant execute on function public.playbook_classroom(text,jsonb) to authenticated;
-- No client may read the underlying class lists or keys. Even a future
-- permissive policy cannot grant direct access while these rules are active.
create policy rpc_only on playbook_school.members as restrictive for all to public using (false) with check (false);
create policy rpc_only on playbook_school.lessons as restrictive for all to public using (false) with check (false);
create policy rpc_only on playbook_school.progress as restrictive for all to public using (false) with check (false);
