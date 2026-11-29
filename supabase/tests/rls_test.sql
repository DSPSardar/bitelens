-- Proves user A cannot read or change user B's rows, and that public and server-managed
-- tables behave as the spec says. Any failed check raises an exception and stops the run.
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.test');

create function pg_temp.act_as(p_user text) returns void language plpgsql as $$
begin
  if p_user is null then
    perform set_config('request.jwt.claims', '{}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

create function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok - %', p_what;
end $$;

-- True when the statement is blocked: it raises a permission/RLS error or changes no rows.
create function pg_temp.blocked(p_sql text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n = 0;
exception when insufficient_privilege or check_violation then
  return true;
end $$;

-- ---- user B creates one row in every user table (and a server row is added for B)
begin;
select pg_temp.act_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.profiles (id, sex) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'female');
insert into public.weights (kg) values (70);
insert into public.goals (start_kg, goal_kg, daily_target_kcal) values (70, 60, 1200);
insert into public.meal_logs (source, total_kcal) values ('manual', 400);
insert into public.day_plans (date, meals) values ('2026-12-01', '[]');
insert into storage.objects (bucket_id, name) values ('meal-photos', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/meal.jpg');
commit;

insert into public.scan_usage (user_id, date, count) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', current_date, 1);
insert into public.subscriptions (user_id, tier) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pro');
insert into public.scan_cache (user_id, image_hash, result) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'h', '{}');

-- ---- user B sees their own rows
begin;
select pg_temp.act_as('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select pg_temp.expect((select count(*) from public.profiles) = 1, 'B reads own profile');
select pg_temp.expect((select count(*) from public.weights) = 1, 'B reads own weights');
select pg_temp.expect((select count(*) from public.goals) = 1, 'B reads own goals');
select pg_temp.expect((select count(*) from public.meal_logs) = 1, 'B reads own meal logs');
select pg_temp.expect((select count(*) from public.day_plans) = 1, 'B reads own day plans');
select pg_temp.expect((select count(*) from public.scan_usage) = 1, 'B reads own scan usage');
select pg_temp.expect((select count(*) from public.subscriptions) = 1, 'B reads own subscription');
select pg_temp.expect((select count(*) from storage.objects) = 1, 'B reads own meal photo');
select pg_temp.expect(pg_temp.blocked('update public.scan_usage set count = 0'), 'B cannot reset own scan usage');
select pg_temp.expect(pg_temp.blocked($$update public.subscriptions set tier = 'pro'$$), 'B cannot change own subscription');
select pg_temp.expect(pg_temp.blocked('select 1 from public.scan_cache'), 'B cannot read the scan cache');
select pg_temp.expect(pg_temp.blocked($$select public.take_scan('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null)$$), 'B cannot call take_scan');
select pg_temp.expect(pg_temp.blocked($$insert into public.goals (start_kg, goal_kg, daily_target_kcal) values (70, 60, 900)$$), 'a target under 1,200 kcal cannot be stored');
commit;

-- ---- user A cannot read B's rows
begin;
select pg_temp.act_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select pg_temp.expect((select count(*) from public.profiles) = 0, 'A cannot read B profile');
select pg_temp.expect((select count(*) from public.weights) = 0, 'A cannot read B weights');
select pg_temp.expect((select count(*) from public.goals) = 0, 'A cannot read B goals');
select pg_temp.expect((select count(*) from public.meal_logs) = 0, 'A cannot read B meal logs');
select pg_temp.expect((select count(*) from public.day_plans) = 0, 'A cannot read B day plans');
select pg_temp.expect((select count(*) from public.scan_usage) = 0, 'A cannot read B scan usage');
select pg_temp.expect((select count(*) from public.subscriptions) = 0, 'A cannot read B subscription');
select pg_temp.expect((select count(*) from storage.objects) = 0, 'A cannot read B meal photo');

-- ---- user A cannot change or delete B's rows
select pg_temp.expect(pg_temp.blocked($$update public.profiles set sex = 'male'$$), 'A cannot update B profile');
select pg_temp.expect(pg_temp.blocked('update public.weights set kg = 99'), 'A cannot update B weights');
select pg_temp.expect(pg_temp.blocked('delete from public.goals'), 'A cannot delete B goals');
select pg_temp.expect(pg_temp.blocked('delete from public.meal_logs'), 'A cannot delete B meal logs');
select pg_temp.expect(pg_temp.blocked('delete from public.day_plans'), 'A cannot delete B day plans');
select pg_temp.expect(pg_temp.blocked('delete from storage.objects'), 'A cannot delete B meal photo');

-- ---- user A cannot write rows that claim to be B's
select pg_temp.expect(pg_temp.blocked($$insert into public.profiles (id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$), 'A cannot insert a profile as B');
select pg_temp.expect(pg_temp.blocked($$insert into public.weights (user_id, kg) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50)$$), 'A cannot insert weights as B');
select pg_temp.expect(pg_temp.blocked($$insert into public.meal_logs (user_id, source, total_kcal) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'manual', 1)$$), 'A cannot insert meal logs as B');
select pg_temp.expect(pg_temp.blocked($$insert into storage.objects (bucket_id, name) values ('meal-photos', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/x.jpg')$$), 'A cannot upload into B folder');

-- ---- recipes, ingredients and config: everyone reads, only the service role writes
select pg_temp.expect((select count(*) from public.recipes) > 0, 'signed-in user reads recipes');
select pg_temp.expect((select count(*) from public.ingredients) > 0, 'signed-in user reads ingredients');
select pg_temp.expect((select count(*) from public.recipe_nutrition) > 0, 'signed-in user reads computed nutrition');
select pg_temp.expect(pg_temp.blocked($$update public.recipes set reviewed = true$$), 'user cannot mark recipes reviewed');
select pg_temp.expect(pg_temp.blocked($$update public.ingredients set kcal = 0$$), 'user cannot edit ingredients');
select pg_temp.expect(pg_temp.blocked($$update public.app_config set value = '{}'$$), 'user cannot edit limits config');
select pg_temp.expect(pg_temp.blocked($$delete from public.recipes$$), 'user cannot delete recipes');
commit;

-- ---- signed-out visitors
begin;
select pg_temp.act_as(null);
select pg_temp.expect((select count(*) from public.recipes) > 0, 'visitor reads recipes');
select pg_temp.expect((select count(*) from public.app_config) > 0, 'visitor reads limits config');
select pg_temp.expect(pg_temp.blocked('select 1 from public.weights'), 'visitor cannot read weights');
select pg_temp.expect(pg_temp.blocked('select 1 from public.profiles'), 'visitor cannot read profiles');
select pg_temp.expect(pg_temp.blocked('select 1 from public.meal_logs'), 'visitor cannot read meal logs');
commit;

-- ---- service role
begin;
set local role service_role;
select pg_temp.expect((select count(*) from public.weights) = 1, 'service role reads all rows');
select pg_temp.expect(public.take_scan('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 2), 'free scan 1 of 2 allowed');
select pg_temp.expect(public.take_scan('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 2), 'free scan 2 of 2 allowed');
select pg_temp.expect(not public.take_scan('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 2), 'free scan 3 refused');
select pg_temp.expect((select count from public.scan_usage where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') = 2, 'refused scan is not counted');
select pg_temp.expect(public.take_scan('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null), 'pro scan allowed past the free limit');
select public.refund_scan('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select pg_temp.expect((select count from public.scan_usage where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') = 2, 'failed scan is refunded');
select pg_temp.expect(not public.take_scan('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0), 'limit of zero refuses');
commit;

-- ---- deleting the account removes all of the user's data (rule 10)
delete from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select pg_temp.expect(
  (select count(*) from public.profiles) + (select count(*) from public.weights)
  + (select count(*) from public.goals) + (select count(*) from public.meal_logs)
  + (select count(*) from public.day_plans) + (select count(*) from public.subscriptions)
  + (select count(*) from public.scan_cache)
  + (select count(*) from public.scan_usage where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') = 0,
  'deleting the account removes every row the user owned');

\echo ALL RLS CHECKS PASSED
