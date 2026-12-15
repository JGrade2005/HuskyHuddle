import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { Client } from 'pg'

// Deliberately ignore DATABASE_URL and server/.env. This creates only a minimal
// Auth schema for group tests, not a replacement for Supabase Auth.
const connectionString = process.env.GROUP_TEST_DATABASE_URL
assert.ok(connectionString, 'Set GROUP_TEST_DATABASE_URL to an empty local test database.')
const url = new URL(connectionString)
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Local database required.')
assert.match(url.pathname, /_(test|review)$/)
const client = new Client({ connectionString })
await client.connect()
try {
  const existing = await client.query("select to_regclass('public.profiles') as profiles")
  assert.equal(
    existing.rows[0].profiles,
    null,
    'Use an empty test database; existing data is never reset.',
  )
  await client.query(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
    end $$;
    create schema if not exists extensions;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key);
  `)
  const directory = new URL('../../supabase/migrations/', import.meta.url)
  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    await client.query('begin')
    try {
      await client.query(await readFile(new URL(filename, directory), 'utf8'))
      await client.query('insert into supabase_migrations.schema_migrations values ($1)', [
        filename.split('_')[0],
      ])
      await client.query('commit')
      console.log(`Applied locally: ${filename}`)
    } catch (error) {
      await client.query('rollback')
      throw error
    }
  }
  // Supabase normally supplies these server-role grants. Browser grants stay revoked.
  await client.query(
    'grant usage on schema public to service_role; grant all on all tables in schema public to service_role',
  )
} finally {
  await client.end()
}
