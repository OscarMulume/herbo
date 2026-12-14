// ==============================================================================
// tests/sql/harness.ts — Base PostgreSQL en mémoire (PGlite) pour tester la RLS
// ------------------------------------------------------------------------------
// Reproduit le minimum de Supabase : rôles anon / authenticated / service_role,
// schéma auth avec auth.users et auth.uid() (lu dans un réglage de session).
// Puis applique toutes les migrations du dossier supabase/migrations dans l'ordre.
// ==============================================================================

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS_DIR = join(__dirname, '..', '..', 'supabase', 'migrations');

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.uid', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;
`;

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
  }
  return db;
}

/** Exécute fn « en tant que » un rôle Supabase (et un utilisateur si donné). */
export async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  uid: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec(`select set_config('test.uid', '${uid ?? ''}', false); set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('test.uid', '', false);`);
  }
}
