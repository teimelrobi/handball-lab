-- Run in an isolated transaction. Only synthetic accounts and a synthetic
-- movement are referenced, and all test data are rolled back.
begin;
do $test$
declare
  c uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
  play text:=gen_random_uuid()::text; rev uuid:=gen_random_uuid();
  invite jsonb; lesson jsonb; payload jsonb; output jsonb; more jsonb; denied boolean;
begin
  if has_function_privilege('anon','public.playbook_classroom(text,jsonb)','execute')
    or has_table_privilege('authenticated','playbook_school.lessons','select')
    or has_table_privilege('authenticated','playbook_school.progress','update')
    then raise exception 'unexpected privileges'; end if;
  insert into auth.users(id,is_anonymous) values(c,false),(u,false),(other_id,false);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',c::text,true);
  insert into public.handball_playbook(user_id,play_id,data,revision) values
    (c,play,jsonb_build_object('id',play,'name','Demo','video','private'),rev);
  invite:=public.playbook_classroom('invite','{"nickname":"P","team":"U16","position":"a4"}');
  payload:=jsonb_build_object('team','U16','play',play,'revision',rev,'variants',
    '[{"name":"V1","frames":[{"players":[]}],"questions":[{"text":"Kinek?","options":["A","B"],"step":0,"correct":1,"explanation":"ok"}]},{"name":"V2","frames":[{"players":[]}],"questions":[]}]'::jsonb);
  lesson:=public.playbook_classroom('publish',payload);
  perform public.playbook_classroom('publish',payload||'{"team":"U18"}');
  if jsonb_array_length(public.playbook_classroom('coach')->'lessons')<>2 then raise exception 'own count'; end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  if exists(select from public.handball_playbook where user_id=c) then raise exception 'editor leak'; end if;
  perform public.playbook_classroom('join',invite);
  output:=public.playbook_classroom('student');
  if jsonb_array_length(output->'lessons')<>1 or output::text like '%private%' or output::text like '%correct%'
    or (output->'lessons'->0->>'id')<>(lesson->>'id') then raise exception 'wrong team'; end if;
  payload:=jsonb_build_object('lesson',lesson->'id','variant',0);
  output:=public.playbook_classroom('open',payload);
  if output::text like '%correct%' or output::text like '%explanation%' or output->>'position'<>'a4' then raise exception 'answer leak'; end if;
  output:=public.playbook_classroom('submit',payload||'{"answers":[0],"score":1}');
  if output->>'score'<>'0' then raise exception 'spoofed'; end if;
  output:=public.playbook_classroom('submit',payload||'{"answers":[1]}');
  if output->>'score'<>'1' then raise exception 'correct'; end if;
  perform public.playbook_classroom('open',payload||'{"variant":1}');
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  denied:=false;
  begin perform public.playbook_classroom('join',invite); exception when raise_exception then denied:=true; end;
  if not denied then raise exception 'reused token'; end if;
  if public.playbook_classroom('student')->'lessons' <> '[]'::jsonb then raise exception 'unauthorised list'; end if;
  denied:=false;
  begin perform public.playbook_classroom('open',payload); exception when raise_exception then denied:=true; end;
  if not denied then raise exception 'unauthorised access'; end if;
  denied:=false;
  begin perform public.playbook_classroom('withdraw',payload); exception when raise_exception then denied:=true; end;
  if not denied then raise exception 'unauthorised change'; end if;
  perform set_config('request.jwt.claim.sub',c::text,true);
  select item->'progress' into output from jsonb_array_elements(public.playbook_classroom('coach')->'lessons') item
    where item->>'team'='U16';
  if jsonb_array_length(output)<>2 or not output @> '[{"attempts":2,"last_score":1,"best":1,"variant":0}]'
    then raise exception 'report'; end if;
  perform public.playbook_classroom('withdraw',payload);
  perform set_config('request.jwt.claim.sub',u::text,true);
  denied:=false;
  begin perform public.playbook_classroom('submit',payload||'{"answers":[1]}'); exception when raise_exception then denied:=true; end;
  if not denied then raise exception 'withdrawn'; end if;
  perform set_config('request.jwt.claim.sub',c::text,true);
  perform public.playbook_classroom('revoke',jsonb_build_object('member',invite->'id'));
  perform set_config('request.jwt.claim.sub',u::text,true);
  if public.playbook_classroom('student')->'members'<>'[]'::jsonb then raise exception 'revoke failed'; end if;
  reset role;
end;
$test$;
select true as classroom_checks_passed;
rollback;
