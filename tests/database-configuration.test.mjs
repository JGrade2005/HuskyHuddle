import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabasePool, databaseOptions } from '../server/src/database.ts'

test('hosted database connections verify certificates even if URL options disable SSL', () => {
  const options = databaseOptions(
    'postgresql://test:test@db.example.com:5432/postgres?sslmode=disable&ssl=0',
  )
  assert.equal(options.ssl.rejectUnauthorized, true)
  const url = new URL(options.connectionString)
  assert.equal(url.searchParams.has('sslmode'), false)
  assert.equal(url.searchParams.has('ssl'), false)
  assert.equal(options.max, 5)
  assert.equal(options.connectionTimeoutMillis, 10000)
})

test('loopback database development does not require a hosted certificate', () => {
  assert.equal(databaseOptions('postgresql://postgres:local@127.0.0.1:55322/postgres').ssl, false)
})

test('malformed URLs produce a safe error without credentials', () => {
  assert.throws(() => databaseOptions('invalid-password-in-url'), {
    message: 'DATABASE_URL must be a valid PostgreSQL connection URL.',
  })
})

test('missing database config leaves the health/auth-only server usable without opening a pool', () => {
  assert.equal(createDatabasePool(), undefined)
})

test('explicit missing CA fails without falling back to unverified TLS', () => {
  assert.throws(
    () =>
      databaseOptions('postgresql://test:test@db.example.com/postgres', 'certs/not-present.crt'),
    {
      message: 'DATABASE_SSL_CA_FILE could not be read.',
    },
  )
})
