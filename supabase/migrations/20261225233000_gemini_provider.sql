alter table aerolab_private.settings drop constraint settings_provider_check;
alter table aerolab_private.settings add constraint settings_provider_check check(provider in ('off','meshy','gemini'));
do $m$
declare def text;
begin
 def:=pg_get_functiondef('public.aero_control(uuid,text,text)'::regprocedure);
 if position($a$selected<>'meshy'$a$ in def)=0 then raise exception 'pattern not found'; end if;
 def:=replace(def,$a$selected<>'meshy'$a$,$b$selected='off'$b$);
 def:=replace(def,$a$jsonb_build_object('credential',secret_value)$a$,$b$jsonb_build_object('credential',secret_value,'provider',selected)$b$);
 execute def;
end $m$;
