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
