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
