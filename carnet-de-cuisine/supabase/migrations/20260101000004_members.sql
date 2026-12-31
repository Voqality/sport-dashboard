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
