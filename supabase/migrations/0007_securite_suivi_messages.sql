-- ==============================================================================
-- MIGRATION 0007 — SÉCURITÉ DES COMMANDES, SUIVI DES COLIS, MESSAGES CLIENTS
-- ------------------------------------------------------------------------------
-- 1. Sécurité :
--    * Un client ne crée plus de commande en écrivant directement dans `orders`
--      (il pouvait fixer lui-même le statut ou le montant). Les commandes passent
--      uniquement par l'Edge Function create_payment_intent (service_role).
--    * Garde de colonnes (trigger) : la RLS ne sait pas limiter les colonnes.
--      - client : seulement l'adresse, la position et les notes, tant que la
--        commande est « pending » ;
--      - livreur : seulement le statut (en livraison / livrée) ;
--      - admin et service_role : tout.
-- 2. Suivi des colis :
--    * Historique des statuts (order_status_events), rempli automatiquement.
--    * Position du livreur (driver_positions) : envoyée par le livreur lui-même,
--      seulement pendant une livraison qui lui est assignée ; effacée dès que la
--      commande est livrée ou annulée.
--    * RPC public track_order(numéro, téléphone) : le client voit sa commande
--      s'il donne le bon numéro ET le téléphone de la commande. Limité à
--      20 essais par commande et par 10 minutes (anti-devinette). La fonction
--      répond {found:false} au lieu d'échouer, sinon l'annulation de la
--      transaction effacerait aussi le compteur d'essais.
-- 3. Messages clients : journal des messages préparés par l'admin (WhatsApp ou
--    SMS) vers le numéro du client de la commande. Le journal dit « préparé »,
--    jamais « envoyé » : l'envoi réel est fait par l'admin dans WhatsApp.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. Téléphone du client sur la commande (nécessaire au suivi et aux messages)
-- ------------------------------------------------------------------------------
alter table public.orders
  add column if not exists customer_phone text;

comment on column public.orders.customer_phone is
  'Téléphone donné par le client à la commande (suivi du colis et messages sur SA commande).';

-- Chiffres seulement, 9 derniers (format local RDC sans indicatif : 8XX XXX XXX).
create or replace function public.phone_key(p_phone text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);
$$;

-- ------------------------------------------------------------------------------
-- 1. SÉCURITÉ — plus d'insertion directe de commande par un client
-- ------------------------------------------------------------------------------
drop policy if exists "Un client crée ses propres commandes" on public.orders;
revoke insert on public.orders from authenticated, anon;
revoke insert, update, delete on public.order_items from anon;

-- Correctif : les politiques UPDATE/SELECT de orders lisent driver_zones. Sans ce
-- droit, toute mise à jour d'une commande par un utilisateur connecté (admin
-- compris) échouait avec « permission denied for table driver_zones ».
-- La RLS de driver_zones limite toujours chaque livreur à ses propres zones.
grant select on public.driver_zones to authenticated;

-- Livreur : l'affectation par l'admin (driver_id) suffit pour mettre à jour le
-- statut de SA livraison ; plus besoin d'être aussi inscrit sur la zone. Les
-- colonnes modifiables sont limitées par la garde ci-dessous.
drop policy if exists "Un livreur met à jour les commandes assignées (statuts de livraison)" on public.orders;
create policy "Un livreur met à jour les commandes qui lui sont assignées"
  on public.orders for update to authenticated
  using (public.is_driver() and driver_id = auth.uid())
  with check (public.is_driver() and driver_id = auth.uid()
              and status in ('out_for_delivery', 'delivered'));

-- ------------------------------------------------------------------------------
-- 1bis. Garde de colonnes sur orders (complète la RLS, qui filtre les lignes)
-- ------------------------------------------------------------------------------
create or replace function public.guard_order_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Rôles serveur (Edge Functions, migrations) et admins : pas de restriction.
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;

  -- Colonnes que personne d'autre ne touche.
  if new.id is distinct from old.id
     or new.order_number is distinct from old.order_number
     or new.user_id is distinct from old.user_id
     or new.items_total is distinct from old.items_total
     or new.delivery_fee is distinct from old.delivery_fee
     or new.total_amount is distinct from old.total_amount
     or new.currency is distinct from old.currency
     or new.payment_method is distinct from old.payment_method
     or new.payment_reference is distinct from old.payment_reference
     or new.delivery_zone_id is distinct from old.delivery_zone_id
     or new.driver_id is distinct from old.driver_id
     or new.delivery_message is distinct from old.delivery_message
     or new.customer_phone is distinct from old.customer_phone
     or new.created_at is distinct from old.created_at then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  -- Livreur assigné : seulement le statut, vers « en livraison » ou « livrée ».
  if public.is_driver() and old.driver_id = auth.uid() then
    if new.delivery_address is distinct from old.delivery_address
       or new.delivery_lat is distinct from old.delivery_lat
       or new.delivery_lng is distinct from old.delivery_lng
       or new.delivery_notes is distinct from old.delivery_notes then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
    if new.status is distinct from old.status
       and new.status not in ('out_for_delivery', 'delivered') then
      raise exception 'ORDER_STATUS_FORBIDDEN' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Client : seulement la livraison, tant que la commande est en attente.
  if old.user_id = auth.uid() then
    if old.status <> 'pending' or new.status is distinct from old.status then
      raise exception 'ORDER_STATUS_FORBIDDEN' using errcode = '42501';
    end if;
    return new;
  end if;

  raise exception 'ORDER_UPDATE_FORBIDDEN' using errcode = '42501';
end;
$$;

drop trigger if exists trg_orders_guard on public.orders;
create trigger trg_orders_guard
  before update on public.orders
  for each row execute function public.guard_order_update();

-- ------------------------------------------------------------------------------
-- 2. SUIVI — historique des statuts
-- ------------------------------------------------------------------------------
create table if not exists public.order_status_events (
  id          bigint generated always as identity primary key,
  order_id    uuid        not null references public.orders (id) on delete cascade,
  status      public.order_status not null,
  created_at  timestamptz not null default now()
);

create index if not exists order_status_events_order_idx
  on public.order_status_events (order_id, created_at);

alter table public.order_status_events enable row level security;

create policy "Historique visible par le client, le livreur et l'admin"
  on public.order_status_events for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin())
    )
  );

grant select on public.order_status_events to authenticated;
grant all on public.order_status_events to service_role;

create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_events (order_id, status) values (new.id, new.status);
    if tg_op = 'UPDATE' then
      new.status_changed_at := now();
    end if;
  end if;
  return new;
end;
$$;

-- BEFORE UPDATE pour pouvoir dater status_changed_at ; AFTER INSERT (la ligne doit exister).
drop trigger if exists trg_orders_status_log_upd on public.orders;
create trigger trg_orders_status_log_upd
  before update of status on public.orders
  for each row execute function public.log_order_status();

drop trigger if exists trg_orders_status_log_ins on public.orders;
create trigger trg_orders_status_log_ins
  after insert on public.orders
  for each row execute function public.log_order_status();

-- ------------------------------------------------------------------------------
-- 3. SUIVI — position du livreur (une ligne par commande en cours de livraison)
-- ------------------------------------------------------------------------------
create table if not exists public.driver_positions (
  order_id    uuid primary key references public.orders (id) on delete cascade,
  driver_id   uuid not null references auth.users (id) on delete cascade,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  accuracy_m  numeric(8,1),
  updated_at  timestamptz not null default now()
);

alter table public.driver_positions enable row level security;

-- Lecture directe : admin et livreur concerné. Le client passe par track_order.
create policy "Position visible par l'admin et le livreur"
  on public.driver_positions for select to authenticated
  using (driver_id = auth.uid() or public.is_admin());

grant select on public.driver_positions to authenticated;
grant all on public.driver_positions to service_role;

-- Le livreur partage sa position (appelé par la page /livreur, avec son accord).
create or replace function public.driver_share_position(
  p_order_id   uuid,
  p_lat        double precision,
  p_lng        double precision,
  p_accuracy_m numeric default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'INVALID_POSITION';
  end if;

  perform 1 from public.orders o
  where o.id = p_order_id
    and o.driver_id = v_uid
    and o.status = 'out_for_delivery'
    and public.is_driver();
  if not found then
    raise exception 'DELIVERY_NOT_ACTIVE';
  end if;

  insert into public.driver_positions (order_id, driver_id, lat, lng, accuracy_m, updated_at)
  values (p_order_id, v_uid, p_lat, p_lng, p_accuracy_m, now())
  on conflict (order_id) do update
    set lat = excluded.lat, lng = excluded.lng,
        accuracy_m = excluded.accuracy_m, updated_at = now(),
        driver_id = excluded.driver_id;
end;
$$;

-- Le livreur arrête le partage : la position est effacée.
create or replace function public.driver_stop_sharing(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.driver_positions
  where order_id = p_order_id and driver_id = auth.uid();
end;
$$;

revoke execute on function public.driver_share_position(uuid, double precision, double precision, numeric) from public, anon;
grant  execute on function public.driver_share_position(uuid, double precision, double precision, numeric) to authenticated;
revoke execute on function public.driver_stop_sharing(uuid) from public, anon;
grant  execute on function public.driver_stop_sharing(uuid) to authenticated;

-- Fin de livraison ou annulation : on n'a plus besoin de la position.
create or replace function public.clear_driver_position()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status in ('delivered', 'cancelled') and new.status is distinct from old.status then
    delete from public.driver_positions where order_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_clear_position on public.orders;
create trigger trg_orders_clear_position
  after update of status on public.orders
  for each row execute function public.clear_driver_position();

-- ------------------------------------------------------------------------------
-- 4. SUIVI PUBLIC — numéro de commande + téléphone
-- ------------------------------------------------------------------------------
create or replace function public.track_order(p_order_number text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_number  text := upper(trim(coalesce(p_order_number, '')));
  v_key     text := public.phone_key(p_phone);
  v_order   record;
  v_pos     record;
  v_events  jsonb;
begin
  if length(v_number) < 6 or length(v_key) < 9 then
    return jsonb_build_object('found', false);
  end if;

  -- Anti-devinette : 20 essais par numéro de commande et par 10 minutes.
  if not public.acquire_rate_limit('track:' || v_number, 20, 600) then
    return jsonb_build_object('found', false, 'error', 'too_many_attempts');
  end if;

  select o.id, o.order_number, o.status, o.created_at, o.delivery_lat, o.delivery_lng,
         o.delivery_message, o.customer_phone, p.phone as profile_phone
    into v_order
  from public.orders o
  left join public.profiles p on p.id = o.user_id
  where upper(o.order_number) = v_number;

  if not found
     or (public.phone_key(v_order.customer_phone) <> v_key
         and public.phone_key(v_order.profile_phone) <> v_key) then
    -- Même réponse que « commande inconnue » : on ne révèle rien.
    return jsonb_build_object('found', false);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'at', e.created_at) order by e.created_at), '[]'::jsonb)
    into v_events
  from public.order_status_events e
  where e.order_id = v_order.id;

  -- Position du livreur : seulement pendant la livraison et si elle a moins de 30 min.
  select d.lat, d.lng, d.updated_at into v_pos
  from public.driver_positions d
  where d.order_id = v_order.id
    and v_order.status = 'out_for_delivery'
    and d.updated_at > now() - interval '30 minutes';

  return jsonb_build_object(
    'found', true,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'created_at', v_order.created_at,
    'delivery_message', v_order.delivery_message,
    'destination', jsonb_build_object('lat', v_order.delivery_lat, 'lng', v_order.delivery_lng),
    'courier', case when v_pos.lat is null then null
                    else jsonb_build_object('lat', v_pos.lat, 'lng', v_pos.lng, 'updated_at', v_pos.updated_at) end,
    'events', v_events
  );
end;
$$;

revoke execute on function public.track_order(text, text) from public;
grant  execute on function public.track_order(text, text) to anon, authenticated;

-- ------------------------------------------------------------------------------
-- 5. MESSAGES CLIENTS — journal des messages préparés par l'admin
-- ------------------------------------------------------------------------------
create table if not exists public.customer_messages (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  kind        text not null check (kind in ('received', 'paid', 'out_for_delivery', 'delivered', 'cancelled')),
  channel     text not null default 'whatsapp' check (channel in ('whatsapp', 'sms')),
  prepared_by uuid references auth.users (id) on delete set null default auth.uid(),
  prepared_at timestamptz not null default now()
);

create index if not exists customer_messages_order_idx on public.customer_messages (order_id);

alter table public.customer_messages enable row level security;

create policy "Les admins gèrent le journal des messages"
  on public.customer_messages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert on public.customer_messages to authenticated;
grant all on public.customer_messages to service_role;
