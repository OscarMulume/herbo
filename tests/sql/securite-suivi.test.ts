// ==============================================================================
// tests/sql/securite-suivi.test.ts — Migration 0007 (sécurité, suivi, messages)
// ==============================================================================

import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asRole, createTestDb } from './harness';

const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const DRIVER = '33333333-3333-4333-8333-333333333333';
const ADMIN = '44444444-4444-4444-8444-444444444444';

let db: PGlite;
let orderId: string;
let zoneId: string;

async function newOrder(phone = '+243 812 345 678'): Promise<{ id: string; number: string }> {
  const res = await db.query<{ r: { order_id: string; order_number: string } }>(
    `select public.create_order_from_cart($1, $2::jsonb, $3, 2, -4.32, 15.31, 'Gombe, avenue X', null, 'cash_on_delivery') as r`,
    [CUSTOMER, JSON.stringify([{ product_id: productId, quantity: 1 }]), zoneId],
  );
  const r = res.rows[0].r;
  await db.query('update public.orders set customer_phone = $1 where id = $2', [phone, r.order_id]);
  return { id: r.order_id, number: r.order_number };
}

let productId: string;

beforeAll(async () => {
  db = await createTestDb();
  for (const [id, email] of [[CUSTOMER, 'c@test'], [OTHER, 'o@test'], [DRIVER, 'd@test'], [ADMIN, 'a@test']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  }
  await db.query(`update public.profiles set role = 'driver' where id = $1`, [DRIVER]);
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [ADMIN]);
  await db.query(`update public.profiles set phone = '0899999999' where id = $1`, [CUSTOMER]);

  const cat = await db.query<{ id: string }>(`insert into public.categories (name, slug) values ('Plantes', 'plantes') returning id`);
  const prod = await db.query<{ id: string }>(
    `insert into public.products (category_id, name, slug, price, stock_quantity) values ($1, 'Moringa', 'moringa', 5, 50) returning id`,
    [cat.rows[0].id],
  );
  productId = prod.rows[0].id;
  const zone = await db.query<{ id: string }>(
    `insert into public.delivery_zones (name, city, country, zone_type, center_lat, center_lng, radius_km)
     values ('Gombe', 'Kinshasa', 'CD', 'radius', -4.30, 15.30, 10) returning id`,
  );
  zoneId = zone.rows[0].id;
  await db.query('insert into public.driver_zones (driver_id, zone_id) values ($1, $2)', [DRIVER, zoneId]);
  orderId = (await newOrder()).id;
});

describe('Sécurité des commandes', () => {
  it('un client ne peut plus créer une commande directement', async () => {
    await expect(
      asRole(db, 'authenticated', CUSTOMER, () =>
        db.query(
          `insert into public.orders (order_number, user_id, status, items_total, total_amount, delivery_address, delivery_lat, delivery_lng)
           values ('CMD-PIRATE', $1, 'paid', 0, 0, 'x', 0, 0)`,
          [CUSTOMER],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('un client ne peut pas baisser le montant de sa commande en attente', async () => {
    await expect(
      asRole(db, 'authenticated', CUSTOMER, () =>
        db.query('update public.orders set total_amount = 0 where id = $1', [orderId]),
      ),
    ).rejects.toThrow(/ORDER_FIELD_FORBIDDEN/);
  });

  it('un client ne peut pas se déclarer payé', async () => {
    await expect(
      asRole(db, 'authenticated', CUSTOMER, () =>
        db.query(`update public.orders set status = 'paid' where id = $1`, [orderId]),
      ),
    ).rejects.toThrow();
  });

  it('un client peut corriger son adresse tant que la commande est en attente', async () => {
    await asRole(db, 'authenticated', CUSTOMER, () =>
      db.query(`update public.orders set delivery_address = 'Gombe, avenue Y' where id = $1`, [orderId]),
    );
    const res = await db.query<{ delivery_address: string }>('select delivery_address from public.orders where id = $1', [orderId]);
    expect(res.rows[0].delivery_address).toBe('Gombe, avenue Y');
  });

  it('un livreur ne change que le statut de sa livraison', async () => {
    const o = await newOrder();
    await db.query(`update public.orders set driver_id = $1, status = 'processing' where id = $2`, [DRIVER, o.id]);
    await expect(
      asRole(db, 'authenticated', DRIVER, () =>
        db.query('update public.orders set total_amount = 1 where id = $1', [o.id]),
      ),
    ).rejects.toThrow(/ORDER_FIELD_FORBIDDEN/);
    await asRole(db, 'authenticated', DRIVER, () =>
      db.query(`update public.orders set status = 'out_for_delivery' where id = $1`, [o.id]),
    );
    const res = await db.query<{ status: string }>('select status from public.orders where id = $1', [o.id]);
    expect(res.rows[0].status).toBe('out_for_delivery');
  });

  it("l'admin garde la main sur tout", async () => {
    await asRole(db, 'authenticated', ADMIN, () =>
      db.query(`update public.orders set delivery_message = 'Entre 14 h et 17 h' where id = $1`, [orderId]),
    );
    const res = await db.query<{ delivery_message: string }>('select delivery_message from public.orders where id = $1', [orderId]);
    expect(res.rows[0].delivery_message).toBe('Entre 14 h et 17 h');
  });
});

describe('Suivi des colis', () => {
  it("garde l'historique des statuts", async () => {
    const o = await newOrder();
    await db.query(`update public.orders set status = 'paid' where id = $1`, [o.id]);
    const res = await db.query<{ status: string }>(
      'select status from public.order_status_events where order_id = $1 order by id',
      [o.id],
    );
    expect(res.rows.map((r) => r.status)).toEqual(['pending', 'paid']);
  });

  it('refuse le suivi avec un mauvais téléphone, sans rien révéler', async () => {
    const o = await newOrder('+243812345678');
    const wrong = await asRole(db, 'anon', null, () =>
      db.query<{ t: unknown }>('select public.track_order($1, $2) as t', [o.number, '0811111111']),
    );
    const unknown = await asRole(db, 'anon', null, () =>
      db.query<{ t: unknown }>('select public.track_order($1, $2) as t', ['CMD-INCONNUE', '0812345678']),
    );
    expect(wrong.rows[0].t).toEqual({ found: false });
    expect(unknown.rows[0].t).toEqual({ found: false });
  });

  it('accepte le téléphone de la commande ou du profil, quel que soit le format', async () => {
    const o = await newOrder('+243 812-345-678');
    const viaOrder = await asRole(db, 'anon', null, () =>
      db.query<{ t: { status: string; courier: unknown } }>('select public.track_order($1, $2) as t', [o.number.toLowerCase(), '0812345678']),
    );
    expect(viaOrder.rows[0].t.status).toBe('pending');
    expect(viaOrder.rows[0].t.courier).toBeNull();
    const viaProfile = await asRole(db, 'anon', null, () =>
      db.query<{ t: { status: string } }>('select public.track_order($1, $2) as t', [o.number, '+243899999999']),
    );
    expect(viaProfile.rows[0].t.status).toBe('pending');
  });

  it('bloque après 20 essais sur la même commande', async () => {
    const o = await newOrder('+243812345678');
    for (let i = 0; i < 20; i += 1) {
      await asRole(db, 'anon', null, () => db.query('select public.track_order($1, $2)', [o.number, '0800000000']));
    }
    const blocked = await asRole(db, 'anon', null, () =>
      db.query<{ t: unknown }>('select public.track_order($1, $2) as t', [o.number, '0812345678']),
    );
    expect(blocked.rows[0].t).toEqual({ found: false, error: 'too_many_attempts' });
  });

  it('le livreur partage sa position seulement pendant sa livraison, puis elle est effacée', async () => {
    const o = await newOrder('+243812345678');
    await db.query(`update public.orders set driver_id = $1, status = 'processing' where id = $2`, [DRIVER, o.id]);

    await expect(
      asRole(db, 'authenticated', DRIVER, () => db.query('select public.driver_share_position($1, -4.31, 15.30)', [o.id])),
    ).rejects.toThrow(/DELIVERY_NOT_ACTIVE/);

    await db.query(`update public.orders set status = 'out_for_delivery' where id = $1`, [o.id]);
    await expect(
      asRole(db, 'authenticated', OTHER, () => db.query('select public.driver_share_position($1, -4.31, 15.30)', [o.id])),
    ).rejects.toThrow(/DELIVERY_NOT_ACTIVE/);

    await asRole(db, 'authenticated', DRIVER, () => db.query('select public.driver_share_position($1, -4.31, 15.30, 12)', [o.id]));
    const tracked = await asRole(db, 'anon', null, () =>
      db.query<{ t: { courier: { lat: number; lng: number } | null } }>('select public.track_order($1, $2) as t', [o.number, '0812345678']),
    );
    expect(tracked.rows[0].t.courier).toMatchObject({ lat: -4.31, lng: 15.3 });

    await asRole(db, 'authenticated', DRIVER, () => db.query(`update public.orders set status = 'delivered' where id = $1`, [o.id]));
    const left = await db.query('select 1 from public.driver_positions where order_id = $1', [o.id]);
    expect(left.rows).toHaveLength(0);
  });

  it("un client ne lit pas directement la position d'un livreur", async () => {
    const res = await asRole(db, 'authenticated', CUSTOMER, () => db.query('select * from public.driver_positions'));
    expect(res.rows).toHaveLength(0);
  });
});

describe('Journal des messages clients', () => {
  it("seul l'admin peut noter un message préparé", async () => {
    await expect(
      asRole(db, 'authenticated', CUSTOMER, () =>
        db.query(`insert into public.customer_messages (order_id, kind) values ($1, 'paid')`, [orderId]),
      ),
    ).rejects.toThrow();
    await asRole(db, 'authenticated', ADMIN, () =>
      db.query(`insert into public.customer_messages (order_id, kind) values ($1, 'paid')`, [orderId]),
    );
    const res = await db.query<{ prepared_by: string }>('select prepared_by from public.customer_messages where order_id = $1', [orderId]);
    expect(res.rows[0].prepared_by).toBe(ADMIN);
  });
});
