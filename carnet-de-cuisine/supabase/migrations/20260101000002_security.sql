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
