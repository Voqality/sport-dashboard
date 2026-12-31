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
