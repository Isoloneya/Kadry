create extension if not exists btree_gist;
create role kadry_reader nologin;
grant kadry_reader to current_user;
create schema private;
revoke all on schema private from public;
revoke create on schema public from public;
alter default privileges revoke execute on functions from public;
create table departments(id serial primary key, name text unique not null check(length(trim(name)) between 1 and 80));
create table employees(
 id serial primary key, full_name text not null check(length(trim(full_name)) between 1 and 100),
 position text not null check(length(trim(position)) between 1 and 100),
 department_id int not null references departments, manager_id int references employees,
 hired_on date not null, role text not null default 'employee' check(role in ('employee','manager','hr','admin')),
 active boolean not null default true, check(manager_id<>id)
);
create table private.users(employee_id int primary key references employees, email text unique not null, password text);
create table private.tokens(token text primary key, employee_id int not null references employees, purpose text not null, expires timestamptz not null);
create table private.attempts(key text primary key, hits int not null, expires timestamptz not null);
create table leave_types(id serial primary key,name text unique not null check(length(trim(name)) between 1 and 80),
 paid boolean not null, counts_against_balance boolean not null, annual_days int not null check(annual_days between 0 and 366),
 check(not counts_against_balance or annual_days>0));
create table holidays(date date primary key,name text not null check(length(trim(name)) between 1 and 100));
create table leave_balances(employee_id int references employees,leave_type_id int references leave_types,year int,
 days_total int not null, days_used int not null default 0 check(days_used between 0 and days_total),
 primary key(employee_id,leave_type_id,year));
create table leave_requests(
 id serial primary key,employee_id int not null references employees,leave_type_id int not null references leave_types,
 starts_on date not null, ends_on date not null,working_days int not null check(working_days>0), work_dates date[] not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 comment text not null default '' check(length(comment)<=500),decision text check(length(decision)<=500),
 decided_by int references employees,decided_at timestamptz,created_at timestamptz not null default now(),
 check(ends_on-starts_on between 0 and 59),
 exclude using gist(employee_id with =,daterange(starts_on,ends_on,'[]') with &&) where(status in ('pending','approved'))
);
create index requests_status on leave_requests(status,starts_on);
create table audit_log(id serial primary key,entity text not null,entity_id int not null,action text not null,
 actor_id int references employees,created_at timestamptz not null default now());
create table notifications(id serial primary key,employee_id int references employees,body text not null,seen boolean not null default false,
 created_at timestamptz not null default now(), reminder text unique);
create function today_ua() returns date language sql stable as $$select (now() at time zone 'Europe/Kyiv')::date$$;
create function actor() returns int language sql stable as $$select nullif(current_setting('kadry.actor',true),'')::int$$;
create function staff() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from employees where id=actor() and active and role in ('hr','admin'))$$;
create function visible(person int) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select person=actor() or staff() or exists(select from employees e join employees m on e.manager_id=m.id
 where e.id=person and m.id=actor() and m.role='manager' and m.active)$$;
do $$declare t text; begin
 foreach t in array array['employees','leave_types','departments','holidays','leave_balances','leave_requests','notifications','audit_log'] loop
 execute format('alter table %I enable row level security',t);
 execute format('grant select on %I to kadry_reader',t);
 end loop;
 foreach t in array array['users','tokens','attempts'] loop
 execute format('alter table private.%I enable row level security',t);
 end loop;
end$$;
create policy directory on employees for select using(visible(id));
create policy types on leave_types for select using(actor() is not null);
create policy units on departments for select using(actor() is not null);
create policy dates on holidays for select using(actor() is not null);
create policy balances on leave_balances for select using(visible(employee_id));
create policy requests on leave_requests for select using(visible(employee_id));
create policy messages on notifications for select using(employee_id=actor());
create policy audit on audit_log for select using(staff() or (entity='request' and exists(select from leave_requests r where r.id=entity_id)));
create function team_absences() returns table(id int,full_name text,department_id int,starts_on date,ends_on date)
 language sql stable security definer set search_path=public,pg_temp as $$
 select r.id,e.full_name,e.department_id,r.starts_on,r.ends_on from leave_requests r join employees e on e.id=r.employee_id
 join employees me on me.id=actor() and me.active
 where r.status='approved' and (e.department_id=me.department_id or visible(e.id))$$;
create view calendar_absences with (security_invoker=true) as select * from team_absences();
grant select on calendar_absences to kadry_reader;
create function absence_report(a date,b date) returns table(person text,department text,kind text,begins date,ends date,days int)
 language sql stable as $$
 select e.full_name,d.name,t.name,greatest(a,r.starts_on),least(b,r.ends_on),
 (select count(*)::int from unnest(work_dates) x where x between a and b)
 from leave_requests r join employees e on e.id=r.employee_id join departments d on d.id=e.department_id
 join leave_types t on t.id=r.leave_type_id where staff() and r.status='approved' and r.starts_on<=b and r.ends_on>=a order by 4,1$$;
create function private.allocate(y int) returns void language sql as $$
 insert into leave_balances(employee_id,leave_type_id,year,days_total)
 select e.id,t.id,y,t.annual_days from employees e cross join leave_types t where t.counts_against_balance and e.active and extract(year from hired_on)<=y
 on conflict do nothing$$;
create function private.daily() returns void language plpgsql as $$
begin
 perform private.allocate(extract(year from today_ua())::int);
 insert into notifications(employee_id,body,reminder)
 select employee_id,'Завтра починається відсутність за заявкою №'||id,'start-'||id from leave_requests where status='approved' and starts_on=today_ua()+1 on conflict do nothing;
 insert into notifications(employee_id,body,reminder)
 select m.id,'Заявка №'||r.id||' чекає на рішення','review-'||r.id||'-'||m.id||'-'||today_ua()
 from leave_requests r join employees e on e.id=r.employee_id join employees m on m.active and m.id<>e.id and
 (m.id=e.manager_id or (e.manager_id is null and m.role in ('admin','hr')))
 where r.status='pending' and r.created_at<now()-interval '2 days' on conflict do nothing;
 delete from private.tokens where expires<now();
 delete from private.attempts where expires<now();
end$$;
create function submit_request(kind int,a date,b date,note text) returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare me employees; t leave_types; dates date[]; part record; available int; rid int;
begin
 select * into me from employees where id=actor() and active for update;
 if me.id is null then raise exception 'FORBIDDEN'; end if;
 if a is null or b is null or a<greatest(today_ua(),me.hired_on) or b-a not between 0 and 59 or length(note)>500 then raise exception 'DATES'; end if;
 select * into t from leave_types where id=kind for share;
 if t.id is null then raise exception 'TYPE'; end if;
 if exists(select from leave_requests where employee_id=me.id and status in ('pending','approved') and starts_on<=b and ends_on>=a) then raise exception 'OVERLAP'; end if;
 select array_agg(a+i order by i) into dates from generate_series(0,b-a) i where extract(isodow from a+i)<6 and not exists(select from holidays where date=a+i);
 if dates is null then raise exception 'EMPTY'; end if;
 if t.counts_against_balance then
 for part in select extract(year from x)::int y,count(*) n from unnest(dates) x group by 1 order by 1 loop
 insert into leave_balances(employee_id,leave_type_id,year,days_total) values(me.id,kind,part.y,t.annual_days) on conflict do nothing;
 select days_total-days_used into available from leave_balances where employee_id=me.id and leave_type_id=kind and year=part.y for update;
 if available<part.n then raise exception 'BALANCE:%',available; end if;
 update leave_balances set days_used=days_used+part.n where employee_id=me.id and leave_type_id=kind and year=part.y;
 end loop;
 end if;
 insert into leave_requests(employee_id,leave_type_id,starts_on,ends_on,working_days,work_dates,comment) values(me.id,kind,a,b,cardinality(dates),dates,note) returning id into rid;
 insert into audit_log(entity,entity_id,action,actor_id) values('request',rid,'pending',me.id);
 insert into notifications(employee_id,body) select id,me.full_name||' подає заявку №'||rid from employees where active and id<>me.id and (id=me.manager_id or (me.manager_id is null and role in ('admin','hr')));
 return rid;
end$$;
create function private.change_status(rid int,next_status text,note text) returns void language plpgsql set search_path=public,pg_temp as $$
declare r leave_requests; m int;
begin
 select * into r from leave_requests where id=rid for update;
 if r.id is null or not visible(r.employee_id) then raise exception 'FORBIDDEN'; end if;
 select manager_id into m from employees where id=r.employee_id;
 if next_status='cancelled' then
 if r.employee_id<>actor() then raise exception 'FORBIDDEN'; end if;
 if r.status not in ('pending','approved') or r.starts_on<=today_ua() then raise exception 'STALE'; end if;
 update leave_requests set status=next_status where id=rid;
 if m is not null then insert into notifications(employee_id,body) values(m,'Скасовано заявку №'||rid); end if;
 else
 if actor()=r.employee_id or not (staff() or (m=actor() and exists(select from employees where id=actor() and role='manager' and active))) then raise exception 'FORBIDDEN'; end if;
 if r.status<>'pending' then raise exception 'STALE'; end if;
 update leave_requests set status=next_status,decision=note,decided_by=actor(),decided_at=now() where id=rid;
 insert into notifications(employee_id,body) values(r.employee_id,'Заявку №'||rid||case next_status when 'approved' then ' погоджено' else ' відхилено' end);
 end if;
 if next_status in ('rejected','cancelled') then
 update leave_balances l set days_used=days_used-(select count(*) from unnest(r.work_dates) x where extract(year from x)=l.year)
 where employee_id=r.employee_id and leave_type_id=r.leave_type_id;
 end if;
 insert into audit_log(entity,entity_id,action,actor_id) values('request',rid,next_status,actor());
end$$;
create function cancel_request(rid int) returns void language sql security definer set search_path=public,pg_temp as $$select private.change_status(rid,'cancelled','')$$;
create function decide_request(rid int,approve boolean,note text) returns void language sql security definer set search_path=public,pg_temp as $$select private.change_status(rid,case when approve then 'approved' else 'rejected' end,note)$$;
create function mark_read() returns void language sql security definer set search_path=public,pg_temp as $$update notifications set seen=true where employee_id=actor() and not seen$$;
grant usage on schema public to kadry_reader;
grant execute on all functions in schema public to kadry_reader;
insert into departments(name) values('Керівництво'),('Дизайн'),('Розробка'),('Маркетинг');
insert into leave_types(name,paid,counts_against_balance,annual_days) values('Щорічна відпустка',true,true,24),('Лікарняний',true,false,0),('За власний рахунок',false,true,15);
insert into holidays select make_date(y,m,d),n from generate_series(2025,2035) y cross join (values
 (1,1,'Новий рік'),(3,8,'Міжнародний жіночий день'),(5,1,'День праці'),(5,8,'День пам’яті та перемоги'),(6,28,'День Конституції України'),(7,15,'День Української Державності'),(8,24,'День Незалежності України'),(10,1,'День захисників і захисниць України'),(12,25,'Різдво Христове')) as h(m,d,n);
insert into holidays select e+i,case i when 0 then 'Великдень' else 'Трійця' end from
 (select make_date(y,3,22)+13+a+((2*(y%4)+4*(y%7)+6*a+6)%7) e from (select y,(19*(y%19)+15)%30 a from generate_series(2025,2035) y) s) p cross join (values(0),(49)) v(i);
