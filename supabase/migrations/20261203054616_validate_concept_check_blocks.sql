create or replace function private.cs_validate_concept_attempt() returns trigger language plpgsql set search_path='' as $fn$
declare body text; line text; buffer text:=''; fence text:=''; q jsonb; matched boolean:=false;
begin
 if auth.uid() is null or new.student_id is distinct from auth.uid() then raise exception 'Only your own answers can be submitted.'; end if;
 select l.introduction into body from public.cs_lessons l join public.cs_modules m on m.id=l.module_id join public.cs_enrollments e on e.course_id=m.course_id where l.id=new.lesson_id and l.status='published' and m.status='published' and e.student_id=auth.uid();
 if body is null or length(new.check_data::text)>20000 then raise exception 'Lesson or question unavailable.'; end if;
 foreach line in array string_to_array(replace(body,E'\r\n',E'\n'),E'\n') loop
   if fence='' and line ~ '^```' then fence:=line; buffer:='';
   elsif fence<>'' and line='```' then
     if fence='```check' then
       begin q:=buffer::jsonb; exception when invalid_text_representation then q:=null; end;
       if q=new.check_data then matched:=true; exit; end if;
     end if;
     fence:='';
   elsif fence='```check' then buffer:=buffer||line||E'\n';
   end if;
 end loop;
 if not matched or jsonb_typeof(q->'options') is distinct from 'array' or new.choice<0 or new.choice>=jsonb_array_length(q->'options') or coalesce(q->>'answer','') !~ '^[0-9]+$' then raise exception 'Question changed or invalid answer.'; end if;
 new.correct:=new.choice=(q->>'answer')::integer;
 new.submitted_at:=clock_timestamp();
 return new;
end;
$fn$;
