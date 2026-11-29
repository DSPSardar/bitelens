-- BiteLens schema (spec section 8).
-- Row-level security is enabled on every table. A user can read and write only their own
-- rows. Recipes, ingredients and app config are readable by everyone and writable only by
-- the service role (which bypasses RLS; no write policy exists for other roles).

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  sex text check (sex in ('male', 'female')),
  birth_date date,
  height_cm numeric(5, 1) check (height_cm between 120 and 230),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'very_active')),
  deficit_level text not null default 'standard'
    check (deficit_level in ('gentle', 'standard', 'faster')),
  -- flags
  pregnant_or_breastfeeding boolean not null default false,
  medical_conditions text[] not null default '{}'
    check (medical_conditions <@ array['diabetes', 'heart', 'kidney', 'eating_disorder']),
  doctor_acknowledged_at timestamptz,
  -- 'lose' = weight-loss plan; 'log_only' = photo logging without a deficit
  mode text not null default 'lose' check (mode in ('lose', 'log_only')),
  vegetarian boolean not null default false,
  -- units and locale
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  height_unit text not null default 'cm' check (height_unit in ('cm', 'ft')),
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- weights
create table public.weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kg numeric(5, 1) not null check (kg between 30 and 300),
  measured_at timestamptz not null default now()
);
create index weights_user_time on public.weights (user_id, measured_at desc);

-- ---------------------------------------------------------------- goals
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_kg numeric(5, 1) not null check (start_kg between 30 and 300),
  goal_kg numeric(5, 1) not null check (goal_kg between 30 and 300),
  -- Defence in depth for rule 3: no target below the lowest calorie floor can be stored.
  daily_target_kcal integer not null check (daily_target_kcal between 1200 and 6000),
  created_at timestamptz not null default now(),
  check (goal_kg < start_kg)
);
create index goals_user_time on public.goals (user_id, created_at desc);

-- ---------------------------------------------------------------- ingredients and recipes
create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  -- per 100 g
  kcal numeric(7, 2) not null check (kcal >= 0),
  protein_g numeric(6, 2) not null check (protein_g >= 0),
  carbs_g numeric(6, 2) not null check (carbs_g >= 0),
  fat_g numeric(6, 2) not null check (fat_g >= 0),
  fibre_g numeric(6, 2) not null check (fibre_g >= 0),
  -- USDA FoodData Central
  source_id bigint not null,
  source_description text not null,
  source_dataset text not null
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  servings integer not null check (servings > 0),
  prep_minutes integer not null check (prep_minutes between 1 and 30),
  steps text[] not null,
  tags text[] not null default '{}' check (tags <@ array['halal', 'vegetarian', 'high-protein']),
  -- False until a registered dietitian signs off.
  reviewed boolean not null default false,
  -- Optional food photo (public URL). Null shows a placeholder.
  image_url text,
  -- The first N recipes in this order are open on the free tier.
  sort_order integer not null default 0
);

create table public.recipe_ingredients (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  grams numeric(7, 1) not null check (grams > 0),
  primary key (recipe_id, ingredient_id)
);

-- Recipe values are computed from ingredient quantities, never typed in.
create view public.recipe_nutrition with (security_invoker = true) as
select
  r.id as recipe_id,
  round(sum(i.kcal * ri.grams / 100) / r.servings) as kcal,
  round(sum(i.protein_g * ri.grams / 100) / r.servings, 1) as protein_g,
  round(sum(i.carbs_g * ri.grams / 100) / r.servings, 1) as carbs_g,
  round(sum(i.fat_g * ri.grams / 100) / r.servings, 1) as fat_g,
  round(sum(i.fibre_g * ri.grams / 100) / r.servings, 1) as fibre_g
from public.recipes r
join public.recipe_ingredients ri on ri.recipe_id = r.id
join public.ingredients i on i.id = ri.ingredient_id
group by r.id, r.servings;

-- ---------------------------------------------------------------- logs and plans
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_at timestamptz not null default now(),
  source text not null check (source in ('scan', 'recipe', 'manual')),
  slot text check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  items jsonb not null default '[]',
  total_kcal integer not null check (total_kcal between 0 and 20000),
  photo_path text,
  created_at timestamptz not null default now()
);
create index meal_logs_user_time on public.meal_logs (user_id, eaten_at desc);

create table public.day_plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  meals jsonb not null,
  primary key (user_id, date)
);

-- ---------------------------------------------------------------- server-managed tables
-- Users can read their own rows; only the service role writes, so limits cannot be reset
-- from the app.
create table public.scan_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, date)
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Scan results cached by image hash (cost control). Service role only.
create table public.scan_cache (
  user_id uuid not null references auth.users (id) on delete cascade,
  image_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, image_hash)
);

-- One remote config object for limits (spec section 10).
create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- row-level security
alter table public.profiles enable row level security;
alter table public.weights enable row level security;
alter table public.goals enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.meal_logs enable row level security;
alter table public.day_plans enable row level security;
alter table public.scan_usage enable row level security;
alter table public.subscriptions enable row level security;
alter table public.scan_cache enable row level security;
alter table public.app_config enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own weights" on public.weights for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own goals" on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own meal logs" on public.meal_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own day plans" on public.day_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "read own scan usage" on public.scan_usage for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read own subscription" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
-- scan_cache: no policies, so only the service role can touch it.

create policy "ingredients are public" on public.ingredients for select to anon, authenticated
  using (true);
create policy "recipes are public" on public.recipes for select to anon, authenticated
  using (true);
create policy "recipe ingredients are public" on public.recipe_ingredients for select
  to anon, authenticated using (true);
create policy "config is public" on public.app_config for select to anon, authenticated
  using (true);

-- Table privileges: RLS decides which rows; these decide which verbs.
grant select on public.ingredients, public.recipes, public.recipe_ingredients,
  public.recipe_nutrition, public.app_config to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.weights, public.goals,
  public.meal_logs, public.day_plans to authenticated;
grant select on public.scan_usage, public.subscriptions to authenticated;
grant all on all tables in schema public to service_role;
revoke all on public.scan_cache from anon, authenticated;

-- ---------------------------------------------------------------- functions
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Counts one scan for a user today if they are under the limit. Returns true when the scan
-- may go ahead. `p_limit` null means unlimited. Atomic, so parallel requests cannot slip past.
create function public.take_scan(p_user uuid, p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_count integer;
begin
  insert into public.scan_usage as u (user_id, date, count)
  values (p_user, v_today, 1)
  on conflict (user_id, date) do update
    set count = u.count + 1
    where p_limit is null or u.count < p_limit
  returning u.count into v_count;
  if v_count is null then
    return false; -- already at the limit
  end if;
  if p_limit is not null and v_count > p_limit then
    -- only reachable when the limit is 0 and this was the first row
    update public.scan_usage set count = count - 1 where user_id = p_user and date = v_today;
    return false;
  end if;
  return true;
end $$;

-- Gives a scan back when the AI call failed, so errors do not use up the allowance.
create function public.refund_scan(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.scan_usage set count = greatest(count - 1, 0)
  where user_id = p_user and date = (now() at time zone 'utc')::date;
$$;

revoke all on function public.take_scan(uuid, integer) from public, anon, authenticated;
revoke all on function public.refund_scan(uuid) from public, anon, authenticated;
grant execute on function public.take_scan(uuid, integer) to service_role;
grant execute on function public.refund_scan(uuid) to service_role;
