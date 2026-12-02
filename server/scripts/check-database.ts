import { readdirSync, readFileSync } from 'node:fs'
import { Client } from 'pg'
import { databaseOptions } from '../src/database.ts'

// This command never applies migrations, calls write functions, or reads user records.
async function main() {
  let client: Client | undefined
  try {
    if (!process.env.DATABASE_URL) throw new Error('missing_configuration')
    client = new Client(databaseOptions(process.env.DATABASE_URL, process.env.DATABASE_SSL_CA_FILE))
    await client.connect()
    await client.query('begin read only')
    const directory = new URL('../../supabase/migrations/', import.meta.url)
    const expected = readdirSync(directory)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => name.split('_')[0])
    const history = await client.query(
      "select to_regclass('supabase_migrations.schema_migrations') is not null as present",
    )
    const applied: string[] = history.rows[0].present
      ? (
          await client.query(
            'select version from supabase_migrations.schema_migrations order by version',
          )
        ).rows.map((row) => row.version)
      : []
    const tables = await client.query(
      "select c.relname, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('profiles','study_locations','study_groups','memberships') and c.relkind='r'",
    )
    const columns = await client.query(
      "select column_name, data_type, is_nullable from information_schema.columns where table_schema='public' and table_name='profiles' order by ordinal_position",
    )
    const fn = await client.query(
      "select prosrc from pg_proc where oid=to_regprocedure('public.upsert_profile(uuid,text,text,integer)')",
    )
    const local = readFileSync(new URL('20261202002731_group_functions.sql', directory), 'utf8')
    const body = local
      .split('create function public.upsert_profile(')[1]
      ?.split('as $$')[1]
      ?.split('$$;')[0]
      ?.trim()
      .replace(/\r\n/g, '\n')
    const permissions = await client.query(
      "select has_table_privilege(current_user,'public.profiles','SELECT') as can_read, has_table_privilege(current_user,'public.profiles','INSERT') as can_insert, has_table_privilege(current_user,'public.profiles','UPDATE') as can_update, has_function_privilege(current_user,'public.upsert_profile(uuid,text,text,integer)','EXECUTE') as can_upsert, has_table_privilege('anon','public.profiles','SELECT') as anon_read, has_table_privilege('authenticated','public.profiles','SELECT') as browser_read",
    )
    await client.query('rollback')
    const missing = expected.filter((version) => !applied.includes(version))
    const functionMatches = fn.rows[0]?.prosrc.trim().replace(/\r\n/g, '\n') === body
    console.log(
      JSON.stringify(
        {
          connected: true,
          expectedMigrations: expected,
          appliedExpectedMigrations: expected.filter((version) => applied.includes(version)),
          missingMigrations: missing,
          additionalMigrationCount: applied.filter((version) => !expected.includes(version)).length,
          tables: tables.rows,
          profileColumns: columns.rows,
          upsertProfileMatchesRepository: functionMatches,
          permissions: permissions.rows[0],
          readOnly: true,
        },
        null,
        2,
      ),
    )
    if (missing.length || !functionMatches) process.exitCode = 1
  } catch (error) {
    // Never print raw driver errors, connection URLs, passwords, or user records.
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'DATABASE_CHECK_FAILED'
    console.error(JSON.stringify({ connected: false, errorCode: code, credentialsHidden: true }))
    process.exitCode = 1
  } finally {
    await client?.end().catch(() => {})
  }
}

await main()
