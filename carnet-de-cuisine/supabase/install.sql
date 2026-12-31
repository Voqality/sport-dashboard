-- FICHIER GÉNÉRÉ par « npm run sql » à partir de supabase/migrations — ne pas modifier à la main.
-- À exécuter UNE seule fois sur un projet Supabase neuf.
begin;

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

-- MON CARNET DE CUISINE — 2/7 : rôles et Row Level Security
-- Principe : tout est interdit, puis chaque droit est ouvert explicitement.
-- Les recettes ne sont modifiables QUE par les fonctions du fichier 3 : aucune
-- politique d'écriture n'existe sur ces tables, le contrôle de version est donc
-- impossible à contourner, même en appelant l'API à la main.

create function private.my_role() returns public.member_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and active
$$;
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_role() is not null
$$;
create function private.can_edit() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('admin', 'contributor'), false)
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'admin', false)
$$;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.my_role(), private.is_member(), private.can_edit(), private.is_admin() to authenticated;

-- ───────────── Droits SQL ─────────────
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on
  public.profiles, public.app_settings, public.categories, public.recipes,
  public.recipe_ingredients, public.recipe_steps, public.recipe_photos,
  public.recipe_categories, public.recipe_versions, public.invitations, public.backups
to authenticated;
-- le rôle et l'état « actif » ne figurent pas ici : impossible de se promouvoir soi-même
grant update (display_name, avatar_path, preferences) on public.profiles to authenticated;
grant update (household_name, default_servings) on public.app_settings to authenticated;
grant delete on public.invitations, public.backups to authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on
  public.ingredient_prices, public.favorites, public.recipe_user_data, public.cook_logs,
  public.cooking_sessions, public.pantry_items, public.collections, public.collection_recipes,
  public.shopping_lists, public.shopping_items, public.meal_plan
to authenticated;
grant all on all tables in schema public to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  -- Lecture du catalogue commun par tout membre actif
  foreach t in array array['profiles','app_settings','categories','recipes','recipe_ingredients',
    'recipe_steps','recipe_photos','recipe_categories','recipe_versions','ingredient_prices','meal_plan'] loop
    execute format('create policy "lecture membres" on public.%I for select to authenticated using ((select private.is_member()))', t);
  end loop;
  -- Données strictement personnelles
  foreach t in array array['favorites','recipe_user_data','cook_logs','cooking_sessions','pantry_items'] loop
    execute format('create policy "proprietaire" on public.%I for all to authenticated
      using (user_id = (select auth.uid()) and (select private.is_member()))
      with check (user_id = (select auth.uid()) and (select private.is_member()))', t);
  end loop;
  -- Écriture par les contributeurs
  foreach t in array array['ingredient_prices','meal_plan'] loop
    execute format('create policy "ajout contributeurs" on public.%I for insert to authenticated with check ((select private.can_edit()))', t);
    execute format('create policy "modification contributeurs" on public.%I for update to authenticated using ((select private.can_edit())) with check ((select private.can_edit()))', t);
    execute format('create policy "suppression contributeurs" on public.%I for delete to authenticated using ((select private.can_edit()))', t);
  end loop;
end $$;

create policy "son propre profil" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_member()))
  with check (id = (select auth.uid()));

create policy "reglages admin" on public.app_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "categories ajout admin" on public.categories for insert to authenticated with check ((select private.is_admin()));
create policy "categories modif admin" on public.categories for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "categories suppr admin" on public.categories for delete to authenticated using ((select private.is_admin()));

create policy "invitations lecture admin" on public.invitations for select to authenticated using ((select private.is_admin()));
create policy "invitations suppr admin" on public.invitations for delete to authenticated using ((select private.is_admin()));
create policy "sauvegardes lecture admin" on public.backups for select to authenticated using ((select private.is_admin()));
create policy "sauvegardes suppr admin" on public.backups for delete to authenticated using ((select private.is_admin()));

-- ───────────── Collections et listes : personnelles ou partagées ─────────────
do $$
declare t text;
begin
  foreach t in array array['collections','shopping_lists'] loop
    execute format('create policy "lecture" on public.%I for select to authenticated
      using ((select private.is_member()) and (is_shared or owner_id = (select auth.uid())))', t);
    execute format('create policy "creation" on public.%I for insert to authenticated
      with check (owner_id = (select auth.uid()) and (select private.can_edit()))', t);
    -- l'administrateur ne gère que ce qui est partagé : le contenu privé reste privé
    execute format('create policy "modification" on public.%I for update to authenticated
      using ((select private.can_edit()) and (owner_id = (select auth.uid()) or (is_shared and (select private.is_admin()))))
      with check ((select private.can_edit()) and (owner_id = (select auth.uid()) or (is_shared and (select private.is_admin()))))', t);
    execute format('create policy "suppression" on public.%I for delete to authenticated
      using ((select private.can_edit()) and (owner_id = (select auth.uid()) or (is_shared and (select private.is_admin()))))', t);
  end loop;
end $$;

-- La sous-requête est elle-même filtrée par RLS : on ne voit que les éléments des listes visibles.
create policy "lecture" on public.collection_recipes for select to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id));
create policy "ecriture" on public.collection_recipes for all to authenticated
  using ((select private.can_edit()) and exists (select 1 from public.collections c where c.id = collection_id))
  with check ((select private.can_edit()) and exists (select 1 from public.collections c where c.id = collection_id));
create policy "lecture" on public.shopping_items for select to authenticated
  using (exists (select 1 from public.shopping_lists l where l.id = list_id));
create policy "ecriture" on public.shopping_items for all to authenticated
  using ((select private.can_edit()) and exists (select 1 from public.shopping_lists l where l.id = list_id))
  with check ((select private.can_edit()) and exists (select 1 from public.shopping_lists l where l.id = list_id));

-- MON CARNET DE CUISINE — 3/7 : enregistrement des recettes, versions, synchronisation

-- Recette complète (ingrédients, étapes, photos, catégories) en un seul document JSON
create function private.recipe_doc(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(r) - 'last_mutation_id' || jsonb_build_object(
    'category_ids', coalesce((select jsonb_agg(c.category_id order by c.category_id) from public.recipe_categories c where c.recipe_id = r.id), '[]'),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path, 'thumb_path', p.thumb_path) order by p.position) from public.recipe_photos p where p.recipe_id = r.id), '[]'),
    'ingredients', coalesce((select jsonb_agg(to_jsonb(i) - 'recipe_id' - 'position' order by i.position) from public.recipe_ingredients i where i.recipe_id = r.id), '[]'),
    'steps', coalesce((select jsonb_agg(to_jsonb(s) - 'recipe_id' - 'position' order by s.position) from public.recipe_steps s where s.recipe_id = r.id), '[]'))
  from public.recipes r where r.id = p_id
$$;

create function private.text_array(p jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(trim(v) order by o), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]' end) with ordinality as x(v, o)
  where trim(v) <> ''
$$;

-- Écrit la recette et son contenu, puis archive la nouvelle version. Usage interne.
create function private.write_recipe(p jsonb, p_user uuid, p_mutation uuid, p_summary text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_version int;
  v_main uuid;
  v_doc jsonb;
begin
  if coalesce(trim(p ->> 'title'), '') = '' then
    raise exception 'Le nom de la recette est obligatoire.' using errcode = '22023';
  end if;
  -- une catégorie supprimée entre-temps ne doit pas bloquer l'enregistrement
  select id into v_main from public.categories where id = nullif(p ->> 'main_category_id', '')::uuid;

  insert into public.recipes as r (id, title, description, main_category_id, cuisine, servings, difficulty,
    prep_minutes, cook_minutes, rest_minutes, oven_temp, cooking_mode, equipment, tips, variants, storage,
    allergens, tags, source_url, version, last_mutation_id, created_by, updated_by, updated_at)
  values (v_id, trim(p ->> 'title'), coalesce(p ->> 'description', ''), v_main, coalesce(trim(p ->> 'cuisine'), ''),
    coalesce((p ->> 'servings')::int, 4), nullif(p ->> 'difficulty', ''),
    coalesce((p ->> 'prep_minutes')::int, 0), coalesce((p ->> 'cook_minutes')::int, 0), coalesce((p ->> 'rest_minutes')::int, 0),
    (p ->> 'oven_temp')::int, coalesce(p ->> 'cooking_mode', ''), private.text_array(p -> 'equipment'),
    coalesce(p ->> 'tips', ''), coalesce(p ->> 'variants', ''), coalesce(p ->> 'storage', ''),
    private.text_array(p -> 'allergens'), private.text_array(p -> 'tags'), coalesce(p ->> 'source_url', ''),
    1, p_mutation, p_user, p_user, clock_timestamp())
  on conflict (id) do update set
    title = excluded.title, description = excluded.description, main_category_id = excluded.main_category_id,
    cuisine = excluded.cuisine, servings = excluded.servings, difficulty = excluded.difficulty,
    prep_minutes = excluded.prep_minutes, cook_minutes = excluded.cook_minutes, rest_minutes = excluded.rest_minutes,
    oven_temp = excluded.oven_temp, cooking_mode = excluded.cooking_mode, equipment = excluded.equipment,
    tips = excluded.tips, variants = excluded.variants, storage = excluded.storage, allergens = excluded.allergens,
    tags = excluded.tags, source_url = excluded.source_url, version = r.version + 1,
    last_mutation_id = excluded.last_mutation_id, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  returning version into v_version;

  delete from public.recipe_ingredients where recipe_id = v_id;
  insert into public.recipe_ingredients (id, recipe_id, position, name, quantity, unit, optional, note)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), v_id, o, trim(x ->> 'name'), (x ->> 'quantity')::numeric,
    coalesce(trim(x ->> 'unit'), ''), coalesce((x ->> 'optional')::boolean, false), coalesce(x ->> 'note', '')
  from jsonb_array_elements(coalesce(p -> 'ingredients', '[]')) with ordinality as e(x, o);

  delete from public.recipe_steps where recipe_id = v_id;
  insert into public.recipe_steps (id, recipe_id, position, title, body, photo_path, duration_minutes, temperature, timer_minutes)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), v_id, o, coalesce(x ->> 'title', ''), x ->> 'body', nullif(x ->> 'photo_path', ''),
    (x ->> 'duration_minutes')::int, (x ->> 'temperature')::int, (x ->> 'timer_minutes')::numeric
  from jsonb_array_elements(coalesce(p -> 'steps', '[]')) with ordinality as e(x, o);

  delete from public.recipe_photos where recipe_id = v_id;
  insert into public.recipe_photos (id, recipe_id, position, path, thumb_path)
  select coalesce((x ->> 'id')::uuid, gen_random_uuid()), v_id, o - 1, x ->> 'path', coalesce(x ->> 'thumb_path', x ->> 'path')
  from jsonb_array_elements(coalesce(p -> 'photos', '[]')) with ordinality as e(x, o);

  delete from public.recipe_categories where recipe_id = v_id;
  insert into public.recipe_categories (recipe_id, category_id)
  select v_id, c.id from public.categories c
  where c.id = v_main or c.id::text in (select jsonb_array_elements_text(coalesce(p -> 'category_ids', '[]')));

  v_doc := private.recipe_doc(v_id);
  insert into public.recipe_versions (recipe_id, version, snapshot, summary, changed_by, changed_at)
  values (v_id, v_version, v_doc, coalesce(p_summary, ''), p_user, clock_timestamp());
  return v_doc;
end $$;

/*
  Enregistre une recette avec contrôle de version.
  p_expected_version : version affichée quand la personne a commencé à modifier (null = création).
  p_mutation_id      : identifiant unique de l'enregistrement ; si le réseau coupe avant la réponse,
                       le renvoi est reconnu et n'est ni appliqué deux fois, ni signalé comme conflit.
  Retour : { status: 'ok', recipe } ou { status: 'conflict', recipe: <version actuelle> }.
*/
create function public.save_recipe(p_recipe jsonb, p_expected_version int, p_mutation_id uuid, p_summary text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_recipe ->> 'id')::uuid;
  v_cur public.recipes;
begin
  if not private.can_edit() then
    raise exception 'Votre rôle ne permet pas de modifier les recettes.' using errcode = '42501';
  end if;
  if v_id is null or p_mutation_id is null then
    raise exception 'Identifiant manquant.' using errcode = '22023';
  end if;
  -- sérialise les enregistrements d'une même recette, y compris deux créations avec le même id
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select * into v_cur from public.recipes where id = v_id;
  if found then
    if v_cur.last_mutation_id = p_mutation_id then
      return jsonb_build_object('status', 'ok', 'recipe', private.recipe_doc(v_id));
    end if;
    if p_expected_version is distinct from v_cur.version or v_cur.deleted_at is not null then
      return jsonb_build_object('status', 'conflict', 'recipe', private.recipe_doc(v_id));
    end if;
  elsif p_expected_version is not null then
    raise exception 'Cette recette a été supprimée définitivement par un administrateur.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('status', 'ok', 'recipe',
    private.write_recipe(p_recipe, (select auth.uid()), p_mutation_id, p_summary));
end $$;

-- Archiver / désarchiver (contributeurs) ; corbeille / restaurer (administrateurs)
create function public.set_recipe_state(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_version int;
begin
  if p_action in ('archive', 'unarchive') then
    if not private.can_edit() then raise exception 'Votre rôle ne permet pas d''archiver une recette.' using errcode = '42501'; end if;
  elsif p_action in ('trash', 'restore') then
    if not private.is_admin() then raise exception 'Seul un administrateur peut supprimer ou restaurer une recette.' using errcode = '42501'; end if;
  else
    raise exception 'Action inconnue.' using errcode = '22023';
  end if;
  update public.recipes set
    archived_at = case p_action when 'archive' then now() when 'unarchive' then null else archived_at end,
    deleted_at = case p_action when 'trash' then now() when 'restore' then null else deleted_at end,
    version = version + 1, last_mutation_id = null, updated_by = (select auth.uid()), updated_at = clock_timestamp()
  where id = p_id returning version into v_version;
  if not found then raise exception 'Recette introuvable.' using errcode = 'P0002'; end if;
  insert into public.recipe_versions (recipe_id, version, snapshot, summary, changed_by)
  values (p_id, v_version, private.recipe_doc(p_id),
    case p_action when 'archive' then 'Recette archivée' when 'unarchive' then 'Recette sortie des archives'
      when 'trash' then 'Recette mise à la corbeille' else 'Recette restaurée' end, (select auth.uid()));
  return private.recipe_doc(p_id);
end $$;

-- Suppression définitive, seulement depuis la corbeille
create function public.purge_recipe(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  delete from public.recipes where id = p_id and deleted_at is not null;
  if not found then raise exception 'La recette doit d''abord être dans la corbeille.' using errcode = '22023'; end if;
end $$;

-- Synchronisation du catalogue : tout, ou seulement ce qui a changé depuis p_since.
-- « ids » liste les recettes existantes, pour repérer les suppressions définitives.
create function public.sync_recipes(p_since timestamptz default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'server_time', now(),
    'ids', coalesce((select jsonb_agg(id) from public.recipes), '[]'),
    'recipes', coalesce((select jsonb_agg(private.recipe_doc(id)) from public.recipes where p_since is null or updated_at >= p_since), '[]'))
$$;

-- Popularité : des totaux seulement, jamais qui a cuisiné ou aimé quoi
create function public.recipe_stats() returns table (recipe_id uuid, cooks bigint, favs bigint)
language sql stable security definer set search_path = '' as $$
  select r.id, (select count(*) from public.cook_logs l where l.recipe_id = r.id),
         (select count(*) from public.favorites f where f.recipe_id = r.id)
  from public.recipes r where private.is_member() and r.deleted_at is null
$$;

-- Supprimer une catégorie modifie les recettes concernées : on les signale à la synchronisation
create function private.touch_category_recipes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.recipes set updated_at = clock_timestamp()
  where main_category_id = old.id or id in (select recipe_id from public.recipe_categories where category_id = old.id);
  return old;
end $$;
create trigger categories_touch before delete on public.categories
  for each row execute function private.touch_category_recipes();

revoke execute on all functions in schema private from public;
grant execute on function private.recipe_doc(uuid) to authenticated;
revoke execute on function public.save_recipe, public.set_recipe_state, public.purge_recipe, public.sync_recipes, public.recipe_stats from public, anon;
grant execute on function public.save_recipe, public.set_recipe_state, public.purge_recipe, public.sync_recipes, public.recipe_stats to authenticated;

-- MON CARNET DE CUISINE — 4/7 : comptes, invitations et rôles

/*
  Verrou d'inscription, DANS la base : même si « Allow new users to sign up » reste activé
  dans Supabase, un compte sans invitation valide est refusé.
  Le tout premier compte (créé depuis le tableau de bord Supabase) devient administrateur.
*/
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_name text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 60);
begin
  perform pg_advisory_xact_lock(424242);
  if not exists (select 1 from public.profiles) then
    insert into public.profiles (id, display_name, role) values (new.id, v_name, 'admin');
    return new;
  end if;
  select * into v_inv from public.invitations
    where email = lower(new.email) and accepted_at is null and expires_at > now();
  if not found then
    raise exception 'Inscription refusée : cette adresse n''a pas été invitée.' using errcode = '42501';
  end if;
  insert into public.profiles (id, display_name, role) values (new.id, v_name, v_inv.role);
  update public.invitations set accepted_at = now() where id = v_inv.id;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Il doit toujours rester au moins un administrateur actif
create function private.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.active and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) then
    perform pg_advisory_xact_lock(424242);
    if not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
      raise exception 'Impossible : il doit rester au moins un administrateur.' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'DELETE' then
    -- le contenu partagé d'un membre supprimé est confié à un administrateur, jamais effacé avec lui
    update public.collections set owner_id = a.id from (select id from public.profiles where role = 'admin' and active and id <> old.id order by created_at limit 1) a
      where owner_id = old.id and is_shared;
    update public.shopping_lists set owner_id = a.id from (select id from public.profiles where role = 'admin' and active and id <> old.id order by created_at limit 1) a
      where owner_id = old.id and is_shared;
    return old;
  end if;
  return new;
end $$;
create trigger protect_last_admin before update or delete on public.profiles
  for each row execute function private.protect_last_admin();

create function public.set_member(p_user uuid, p_role public.member_role, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  update public.profiles set role = p_role, active = p_active where id = p_user;
end $$;

-- Les adresses e-mail ne sont visibles que des administrateurs
create function public.list_members()
returns table (id uuid, email text, display_name text, role public.member_role, active boolean, confirmed boolean, last_sign_in_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.display_name, p.role, p.active, u.last_sign_in_at is not null, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where private.is_admin() order by p.created_at
$$;

revoke execute on all functions in schema private from public;
revoke execute on function public.set_member, public.list_members from public, anon;
grant execute on function public.set_member, public.list_members to authenticated;

-- MON CARNET DE CUISINE — 5/7 : photos (Storage) et temps réel

-- Espace privé : les photos ne s'ouvrent qu'avec un lien signé, délivré aux membres
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "photos lecture membres" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select private.is_member()));
create policy "photos ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'recipes' and (select private.can_edit()))
    or ((storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = (select auth.uid())::text and (select private.is_member()))));
-- pas de politique « update » : une photo publiée n'est jamais écrasée, l'historique reste fiable
create policy "photos suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (
    (select private.is_admin())
    or ((storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = (select auth.uid())::text)));

do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['recipes','categories','profiles','app_settings','ingredient_prices','favorites',
    'recipe_user_data','cook_logs','cooking_sessions','pantry_items','collections','collection_recipes',
    'shopping_lists','shopping_items','meal_plan'] loop
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- MON CARNET DE CUISINE — 6/7 : sauvegardes et restauration
-- Contient tout ce qui est partagé. Les notes privées n'y figurent pas (l'administrateur n'a pas
-- à les lire) : elles sont couvertes par la sauvegarde externe complète, voir docs/SAUVEGARDES.md.

create function private.build_backup() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'format', 'mon-carnet-de-cuisine', 'schema_version', 1,
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.parent_id nulls first, c.position, c.id) from public.categories c), '[]'),
    'recipes', coalesce((select jsonb_agg(private.recipe_doc(r.id) order by r.id) from public.recipes r where r.deleted_at is null), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('recipe_ids',
        coalesce((select jsonb_agg(cr.recipe_id order by cr.recipe_id) from public.collection_recipes cr where cr.collection_id = c.id), '[]')) order by c.id)
      from public.collections c where c.is_shared), '[]'),
    'shopping_lists', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('items',
        coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.shopping_items i where i.list_id = l.id), '[]')) order by l.id)
      from public.shopping_lists l where l.is_shared), '[]'),
    'meal_plan', coalesce((select jsonb_agg(to_jsonb(m) order by m.id) from public.meal_plan m), '[]'),
    'ingredient_prices', coalesce((select jsonb_agg(to_jsonb(p) order by p.name_key) from public.ingredient_prices p), '[]'))
$$;

-- Une sauvegarde identique à la précédente n'est pas dupliquée ; 14 automatiques conservées.
create function private.store_backup(p_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_data jsonb := private.build_backup(); v_hash text := md5(v_data::text); v_id uuid;
begin
  if p_kind = 'auto' and v_hash = (select content_hash from public.backups order by created_at desc limit 1) then
    return null;
  end if;
  insert into public.backups (kind, recipe_count, content_hash, data)
  values (p_kind, jsonb_array_length(v_data -> 'recipes'), v_hash, v_data || jsonb_build_object('created_at', now()))
  returning id into v_id;
  delete from public.backups where kind <> 'manuelle' and id not in
    (select id from public.backups where kind <> 'manuelle' order by created_at desc limit 14);
  return v_id;
end $$;

create function public.create_backup() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  return private.store_backup('manuelle');
end $$;

-- Lecture seule, réservée à la clé secrète : utilisée par la sauvegarde externe (scripts/sauvegarde-externe.mjs).
create function public.export_backup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.build_backup() || jsonb_build_object('created_at', now())
$$;

/*
  Restaure un export. Ne supprime jamais rien.
  p_overwrite = false : ajoute seulement ce qui manque.
  p_overwrite = true  : remet aussi les recettes existantes dans l'état de la sauvegarde ;
                        l'état remplacé reste dans l'historique de chaque recette.
  Une sauvegarde de sécurité est créée avant toute modification.
*/
create function public.restore_backup(p_data jsonb, p_overwrite boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_map jsonb := '{}';
  x jsonb; v_id uuid; v_parent uuid; v_cur jsonb;
  n_added int := 0; n_updated int := 0; n_same int := 0;
  k_meta constant text[] := array['version','created_by','updated_by','created_at','updated_at','archived_at','deleted_at','total_minutes'];
begin
  if not private.is_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  if p_data ->> 'format' is distinct from 'mon-carnet-de-cuisine' or jsonb_typeof(p_data -> 'recipes') is distinct from 'array' then
    raise exception 'Ce fichier n''est pas une sauvegarde de Mon Carnet de Cuisine.' using errcode = '22023';
  end if;
  perform private.store_backup('avant_restauration');

  -- Rubriques d'abord, puis sous-catégories ; même nom = même catégorie
  for x in select value from jsonb_array_elements(coalesce(p_data -> 'categories', '[]')) order by (value ->> 'parent_id') is not null loop
    v_parent := (v_map ->> (x ->> 'parent_id'))::uuid;
    if x ->> 'parent_id' is not null and v_parent is null then continue; end if;
    v_id := null;
    select id into v_id from public.categories where id = (x ->> 'id')::uuid;
    if v_id is null then
      select id into v_id from public.categories where name = x ->> 'name' and parent_id is not distinct from v_parent;
    end if;
    if v_id is null then
      insert into public.categories (id, parent_id, name, position)
      values ((x ->> 'id')::uuid, v_parent, x ->> 'name', coalesce((x ->> 'position')::int, 0)) returning id into v_id;
    end if;
    v_map := v_map || jsonb_build_object(x ->> 'id', v_id);
  end loop;

  for x in select value from jsonb_array_elements(p_data -> 'recipes') loop
    v_id := (x ->> 'id')::uuid;
    x := x || jsonb_build_object(
      'main_category_id', v_map ->> (x ->> 'main_category_id'),
      'category_ids', coalesce((select jsonb_agg(v_map -> c order by v_map ->> c) from jsonb_array_elements_text(coalesce(x -> 'category_ids', '[]')) c where v_map ? c), '[]'));
    v_cur := private.recipe_doc(v_id);
    if v_cur is null then
      perform private.write_recipe(x, v_me, null, 'Restaurée depuis une sauvegarde');
      update public.recipes set
        created_by = (select id from public.profiles where id = (x ->> 'created_by')::uuid),
        created_at = coalesce((x ->> 'created_at')::timestamptz, now()),
        archived_at = (x ->> 'archived_at')::timestamptz where id = v_id;
      n_added := n_added + 1;
    elsif p_overwrite and (v_cur ->> 'deleted_at' is not null or v_cur - k_meta <> x - k_meta) then
      update public.recipes set deleted_at = null where id = v_id;
      perform private.write_recipe(x, v_me, null, 'Restaurée depuis une sauvegarde');
      n_updated := n_updated + 1;
    else
      n_same := n_same + 1;
    end if;
  end loop;

  for x in select value from jsonb_array_elements(coalesce(p_data -> 'collections', '[]')) loop
    insert into public.collections (id, owner_id, name, is_shared)
    values ((x ->> 'id')::uuid, coalesce((select id from public.profiles where id = (x ->> 'owner_id')::uuid), v_me), x ->> 'name', true)
    on conflict (id) do nothing;
    insert into public.collection_recipes (collection_id, recipe_id)
    select (x ->> 'id')::uuid, r.id from public.recipes r where r.id::text in (select jsonb_array_elements_text(x -> 'recipe_ids'))
    on conflict do nothing;
  end loop;
  for x in select value from jsonb_array_elements(coalesce(p_data -> 'shopping_lists', '[]')) loop
    insert into public.shopping_lists (id, owner_id, name, is_shared)
    values ((x ->> 'id')::uuid, coalesce((select id from public.profiles where id = (x ->> 'owner_id')::uuid), v_me), x ->> 'name', true)
    on conflict (id) do nothing;
    insert into public.shopping_items (id, list_id, name, quantity, unit, aisle, checked, recipe_id)
    select (i ->> 'id')::uuid, (x ->> 'id')::uuid, i ->> 'name', (i ->> 'quantity')::numeric, i ->> 'unit', i ->> 'aisle', (i ->> 'checked')::boolean,
      (select id from public.recipes where id = (i ->> 'recipe_id')::uuid)
    from jsonb_array_elements(x -> 'items') i on conflict (id) do nothing;
  end loop;
  insert into public.meal_plan (id, day, slot, recipe_id, label, servings, created_by)
  select (m ->> 'id')::uuid, (m ->> 'day')::date, m ->> 'slot', r.id, m ->> 'label', (m ->> 'servings')::int, v_me
  from jsonb_array_elements(coalesce(p_data -> 'meal_plan', '[]')) m
  left join public.recipes r on r.id = (m ->> 'recipe_id')::uuid
  where r.id is not null or m ->> 'label' <> '' on conflict (id) do nothing;
  insert into public.ingredient_prices (name_key, name, price, per_quantity, unit, updated_by)
  select p ->> 'name_key', p ->> 'name', (p ->> 'price')::numeric, (p ->> 'per_quantity')::numeric, p ->> 'unit', v_me
  from jsonb_array_elements(coalesce(p_data -> 'ingredient_prices', '[]')) p on conflict (name_key) do nothing;

  return jsonb_build_object('added', n_added, 'updated', n_updated, 'unchanged', n_same);
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.create_backup, public.restore_backup from public, anon;
revoke execute on function public.export_backup from public, anon, authenticated;
grant execute on function public.export_backup to service_role;
grant execute on function public.create_backup, public.restore_backup to authenticated;

-- Sauvegarde automatique chaque nuit à 3 h 17 UTC (pg_cron, inclus dans l'offre gratuite)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('carnet-sauvegarde-quotidienne', '17 3 * * *', $c$select private.store_backup('auto')$c$);
exception when others then
  raise warning 'Sauvegarde automatique non programmée (%). Activez pg_cron dans Database > Extensions puis relancez ce bloc.', sqlerrm;
end $$;

-- MON CARNET DE CUISINE — 7/7 : rubriques et sous-catégories de départ
-- Identifiants dérivés du nom : identiques d'une installation à l'autre, ce qui facilite les restaurations.
with src (rubrique, pos, enfants) as (values
  ('Entrées', 0, array['Salades', 'Soupes et veloutés', 'Entrées froides', 'Entrées chaudes', 'Verrines', 'Feuilletés', 'Apéritifs', 'Entrées festives']),
  ('Plats', 1, array['Viandes', 'Poissons et fruits de mer', 'Poulet et volailles', 'Pâtes et riz', 'Gratins', 'Lasagnes', 'Tartes et quiches', 'Plats mijotés', 'Plats végétariens', 'Accompagnements', 'Plats familiaux']),
  ('Desserts', 2, array['Gâteaux', 'Tartes', 'Entremets', 'Mousses et crèmes', 'Desserts au chocolat', 'Desserts fruités', 'Cheesecakes', 'Desserts individuels', 'Desserts glacés', 'Desserts traditionnels']),
  ('Sucré et pâtisserie', 3, array['Biscuits', 'Cookies', 'Brioches', 'Viennoiseries', 'Crêpes et pancakes', 'Confiseries', 'Confitures', 'Recettes de fêtes']),
  ('Salé', 4, array['Apéritifs salés', 'Cakes salés', 'Feuilletés', 'Tartes salées', 'Plats rapides', 'Snacks maison']),
  ('Boulangerie', 5, array['Pains', 'Pains spéciaux', 'Pizzas', 'Pâtes à pain', 'Focaccias']),
  ('Autres', 6, array['Sauces et condiments', 'Marinades', 'Recettes express', 'Recettes économiques', 'Recettes pour recevoir', 'Recettes de saison', 'Recettes du quotidien'])
), parents as (
  insert into public.categories (id, name, position) select md5(rubrique)::uuid, rubrique, pos from src returning id
)
insert into public.categories (id, parent_id, name, position)
select md5(rubrique || '/' || e.nom)::uuid, md5(rubrique)::uuid, e.nom, e.o
from src, unnest(enfants) with ordinality as e(nom, o);

commit;
