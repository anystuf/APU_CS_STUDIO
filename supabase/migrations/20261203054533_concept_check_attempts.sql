create table public.cs_concept_check_attempts (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null references public.cs_lessons(id) on delete cascade,
 student_id uuid not null references public.cs_profiles(id) on delete cascade default auth.uid(),
 check_data jsonb not null,
 choice integer not null,
 correct boolean not null default false,
 submitted_at timestamptz not null default clock_timestamp()
);
create index cs_concept_attempts_lesson_student on public.cs_concept_check_attempts(lesson_id,student_id,submitted_at);
create index cs_concept_attempts_student on public.cs_concept_check_attempts(student_id);
alter table public.cs_concept_check_attempts enable row level security;
revoke all on public.cs_concept_check_attempts from public, anon, authenticated;
grant select, insert on public.cs_concept_check_attempts to authenticated;
create policy concept_attempt_read on public.cs_concept_check_attempts for select to authenticated using (
 student_id=(select auth.uid()) or exists(select 1 from public.cs_lessons l join public.cs_modules m on m.id=l.module_id where l.id=lesson_id and private.cs_owns_course(m.course_id))
);
create policy concept_attempt_insert on public.cs_concept_check_attempts for insert to authenticated with check (
 student_id=(select auth.uid()) and exists(select 1 from public.cs_lessons l join public.cs_modules m on m.id=l.module_id join public.cs_enrollments e on e.course_id=m.course_id where l.id=lesson_id and e.student_id=(select auth.uid()) and l.status='published' and m.status='published')
);
create function private.cs_validate_concept_attempt() returns trigger language plpgsql set search_path='' as $fn$
declare body text; block text[]; q jsonb; found boolean:=false;
begin
 if auth.uid() is null or new.student_id is distinct from auth.uid() then raise exception 'Only your own answers can be submitted.'; end if;
 select l.introduction into body from public.cs_lessons l join public.cs_modules m on m.id=l.module_id join public.cs_enrollments e on e.course_id=m.course_id where l.id=new.lesson_id and l.status='published' and m.status='published' and e.student_id=auth.uid();
 if body is null or length(new.check_data::text)>20000 then raise exception 'Lesson or question unavailable.'; end if;
 for block in select regexp_matches(body, $re$(?:^|\n)```check\r?\n([\s\S]*?)\r?\n```(?=\r?\n|$)$re$, 'g') loop
   begin q:=block[1]::jsonb; exception when invalid_text_representation then continue; end;
   if q=new.check_data then found:=true; exit; end if;
 end loop;
 if not found or jsonb_typeof(q->'options') is distinct from 'array' or new.choice<0 or new.choice>=jsonb_array_length(q->'options') or coalesce(q->>'answer','') !~ '^[0-9]+$' then raise exception 'Question changed or invalid answer.'; end if;
 new.correct:=new.choice=(q->>'answer')::integer;
 new.submitted_at:=clock_timestamp();
 return new;
end;
$fn$;
revoke all on function private.cs_validate_concept_attempt() from public, anon, authenticated;
create trigger cs_validate_concept_attempt before insert on public.cs_concept_check_attempts for each row execute function private.cs_validate_concept_attempt();
