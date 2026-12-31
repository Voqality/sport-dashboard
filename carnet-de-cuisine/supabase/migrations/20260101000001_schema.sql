-- MON CARNET DE CUISINE — 1/7 : tables
-- Toutes les tables ont RLS activé dans le fichier 2. Rien n'est accessible par défaut.

create schema if not exists private;
revoke all on schema private from public;

create type public.member_role as enum ('admin', 'contributor', 'reader');

-- ───────────── Membres ─────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  avatar_path text,
  role public.member_role not null default 'reader',
  active boolean not null default true,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  role public.member_role not null default 'contributor',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);

create table public.app_settings (
  id boolean primary key default true check (id),
  household_name text not null default 'Notre cuisine' check (char_length(household_name) <= 60),
  default_servings int not null default 4 check (default_servings between 1 and 100)
);
insert into public.app_settings default values;

-- ───────────── Catalogue partagé ─────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique nulls not distinct (parent_id, name)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '',
  main_category_id uuid references public.categories (id) on delete set null,
  cuisine text not null default '',
  servings int not null default 4 check (servings between 1 and 200),
  difficulty text check (difficulty in ('facile', 'moyen', 'difficile')),
  prep_minutes int not null default 0 check (prep_minutes between 0 and 100000),
  cook_minutes int not null default 0 check (cook_minutes between 0 and 100000),
  rest_minutes int not null default 0 check (rest_minutes between 0 and 100000),
  total_minutes int generated always as (prep_minutes + cook_minutes + rest_minutes) stored,
  oven_temp int check (oven_temp between 0 and 500),
  cooking_mode text not null default '',
  equipment text[] not null default '{}',
  tips text not null default '',
  variants text not null default '',
  storage text not null default '',
  allergens text[] not null default '{}',
  tags text[] not null default '{}',
  source_url text not null default '' check (source_url = '' or source_url ~* '^https?://'),
  -- contrôle de version : +1 à chaque enregistrement, comparé dans save_recipe()
  version int not null default 1,
  last_mutation_id uuid,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_updated_at_idx on public.recipes (updated_at);
create index recipes_main_category_idx on public.recipes (main_category_id);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position int not null,
  name text not null check (char_length(trim(name)) between 1 and 200),
  quantity numeric(12, 3) check (quantity >= 0),
  unit text not null default '' check (char_length(unit) <= 40),
  optional boolean not null default false,
  note text not null default ''
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);

create table public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position int not null,
  title text not null default '',
  body text not null check (char_length(trim(body)) > 0),
  photo_path text,
  duration_minutes int check (duration_minutes >= 0),
  temperature int check (temperature between -50 and 500),
  timer_minutes numeric(8, 2) check (timer_minutes > 0)
);
create index recipe_steps_recipe_idx on public.recipe_steps (recipe_id, position);

create table public.recipe_photos (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position int not null, -- 0 = photo principale
  path text not null,
  thumb_path text not null
);
create index recipe_photos_recipe_idx on public.recipe_photos (recipe_id, position);

create table public.recipe_categories (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (recipe_id, category_id)
);
create index recipe_categories_category_idx on public.recipe_categories (category_id);

-- Une photographie complète de la recette à chaque version
create table public.recipe_versions (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  version int not null,
  snapshot jsonb not null,
  summary text not null default '',
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now(),
  primary key (recipe_id, version)
);

create table public.ingredient_prices (
  name_key text primary key, -- nom normalisé (sans accent, singulier)
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  per_quantity numeric(12, 3) not null default 1 check (per_quantity > 0),
  unit text not null default '',
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ───────────── Données personnelles ─────────────
create table public.favorites (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.recipe_user_data (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  note text not null default '',
  -- quantités ajustées à la main : { "<ingredient_id>": quantité pour le nombre de personnes d'origine }
  overrides jsonb not null default '{}'::jsonb,
  last_viewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.cook_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  cooked_at date not null default current_date,
  servings int check (servings between 1 and 200),
  rating int check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);
create index cook_logs_user_idx on public.cook_logs (user_id, cooked_at desc);
create index cook_logs_recipe_idx on public.cook_logs (recipe_id);

create table public.cooking_sessions (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  quantity numeric(12, 3) check (quantity >= 0),
  unit text not null default '',
  created_at timestamptz not null default now()
);
create index pantry_items_user_idx on public.pantry_items (user_id);

-- ───────────── Personnel OU partagé ─────────────
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  is_shared boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.collection_recipes (
  collection_id uuid not null references public.collections (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, recipe_id)
);
create index collection_recipes_recipe_idx on public.collection_recipes (recipe_id);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  is_shared boolean not null default true,
  created_at timestamptz not null default now()
);
-- Une ligne par ajout : l'addition se fait à l'affichage. Deux personnes qui ajoutent
-- « farine » au même moment ne peuvent donc pas écraser la quantité l'une de l'autre.
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  quantity numeric(12, 3) check (quantity >= 0),
  unit text not null default '',
  aisle text not null default 'autres',
  checked boolean not null default false,
  recipe_id uuid references public.recipes (id) on delete set null,
  created_at timestamptz not null default now()
);
create index shopping_items_list_idx on public.shopping_items (list_id);

create table public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  slot text not null check (slot in ('midi', 'soir')),
  recipe_id uuid references public.recipes (id) on delete cascade,
  label text not null default '',
  servings int not null default 4 check (servings between 1 and 200),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (recipe_id is not null or label <> '')
);
create index meal_plan_day_idx on public.meal_plan (day);

-- ───────────── Sauvegardes ─────────────
create table public.backups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('auto', 'manuelle', 'avant_restauration')),
  created_at timestamptz not null default now(),
  recipe_count int not null,
  content_hash text not null,
  data jsonb not null
);
create index backups_created_idx on public.backups (created_at desc);
