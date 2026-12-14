import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import { Pool } from 'pg'
import { createApp } from '../server/src/app.ts'
import { createGroupRepository } from '../server/src/groups.ts'
import { createLocationRepository } from '../server/src/locations.ts'
import { planTables } from '../src/services/floorPlans.ts'
import { createGroupApiService } from '../src/services/groupApi.ts'

// Opt in only with an isolated, migrated local database. Never read server/.env.
const databaseUrl = process.env.GROUP_TEST_DATABASE_URL

test('shared groups persist across clients and serialize concurrent last-seat requests', {
  skip: !databaseUrl && 'set GROUP_TEST_DATABASE_URL to a migrated local test database',
}, async () => {
  const url = new URL(databaseUrl)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'local database required')
  assert.match(url.pathname, /_(test|review)$/)
  const pool = new Pool({ connectionString: databaseUrl })
  const users = Array.from({ length: 4 }, () => randomUUID())
  let server
  try {
    for (const [index, id] of users.entries()) {
      await pool.query('insert into auth.users (id, email) values ($1, $2)', [
        id,
        `${id}@uconn.edu`,
      ])
      if (index < 3)
        await pool.query('select public.upsert_profile($1, $2, $3, $4)', [
          id,
          `Test student ${index}`,
          'Computer Science',
          2028,
        ])
    }
    server = createApp({
      groups: createGroupRepository(pool),
      locations: createLocationRepository(pool),
      // Authentication itself is unchanged; deterministic test identities replace the provider.
      verifyToken: async (token) =>
        users.includes(token)
          ? {
              id: token,
              email: `${token}@uconn.edu`,
              email_confirmed_at: new Date().toISOString(),
            }
          : null,
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    const request =
      (user) =>
      (path, init = {}) =>
        fetch(base + path, {
          ...init,
          headers: { ...init.headers, authorization: `Bearer ${user}` },
        })
    const client = (user) =>
      createGroupApiService(request(user), async () => {
        const response = await request(user)('/api/locations')
        assert.equal(response.status, 200)
        return response.json()
      })
    const [host, alice, bob] = users.slice(0, 3).map(client)
    const pin = planTables('Student Union', '1')[0]
    const input = {
      title: 'Shared integration test',
      course: 'CSE 4095',
      description: 'Local test only',
      location: 'Student Union',
      markerType: 'quiet',
      capacity: 2,
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      roomSpot: pin.spot,
      floor: '1',
      pinX: pin.x,
      pinY: pin.y,
    }
    await assert.rejects(client(users[3]).createGroup(input), { code: 'profile_required' })
    const created = await host.createGroup(input)
    assert.equal(created.memberCount, 1)
    assert.equal(created.availableSpots, 1)
    const rediscovered = (await bob.listGroups()).find((group) => group.id === created.id)
    assert.equal(rediscovered.floor, '1')
    assert.equal(rediscovered.pinX, pin.x)
    assert.equal(rediscovered.pinY, pin.y)
    assert.equal(rediscovered.roomSpot, pin.spot)
    assert.equal(rediscovered.members, undefined)

    const contenders = [alice, bob]
    const race = await Promise.allSettled(
      contenders.map((service) => service.joinGroup(created.id)),
    )
    assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1)
    const failure = race.find((result) => result.status === 'rejected')
    assert.equal(failure.reason.code, 'group_full')
    const winner = contenders[race.findIndex((result) => result.status === 'fulfilled')]
    const loser = contenders[race.findIndex((result) => result.status === 'rejected')]
    assert.equal((await winner.joinGroup(created.id)).memberCount, 2)
    assert.equal((await winner.getGroupById(created.id)).members.length, 2)
    assert.equal((await loser.getGroupById(created.id)).members, undefined)
    await assert.rejects(host.leaveGroup(created.id), { code: 'organizer_cannot_leave' })
    await assert.rejects(loser.updateGroup(created.id, { title: 'Unauthorized' }), {
      code: 'forbidden',
    })
    await assert.rejects(loser.cancelGroup(created.id), { code: 'forbidden' })
    assert.equal((await winner.leaveGroup(created.id)).availableSpots, 1)
    assert.equal((await winner.leaveGroup(created.id)).memberCount, 1)
    // Fresh client simulates a reload or another device, without browser-local group state.
    assert.equal((await client(users[0]).getGroupById(created.id)).availableSpots, 1)
    const updated = await host.updateGroup(created.id, {
      title: 'Updated shared group',
      capacity: 3,
    })
    assert.equal(updated.floor, '1')
    await alice.joinGroup(created.id)
    await bob.joinGroup(created.id)
    await assert.rejects(host.updateGroup(created.id, { capacity: 2 }), {
      code: 'capacity_below_members',
    })
    await host.cancelGroup(created.id)
    assert.equal((await bob.getGroupById(created.id)).status, 'cancelled')
    assert.ok(!(await alice.listGroups()).some((group) => group.id === created.id))
    await assert.rejects(alice.joinGroup(created.id), { code: 'group_cancelled' })
    await assert.rejects(alice.leaveGroup(created.id), { code: 'group_cancelled' })
    assert.ok((await bob.getMyGroups()).some((group) => group.id === created.id))

    const past = await host.createGroup(input)
    await alice.joinGroup(past.id)
    await pool.query(
      "update public.study_groups set starts_at = now() - interval '1 hour' where id = $1",
      [past.id],
    )
    await assert.rejects(alice.joinGroup(past.id), { code: 'group_expired' })
    await assert.rejects(alice.leaveGroup(past.id), { code: 'group_expired' })
    await assert.rejects(bob.getGroupById(past.id), { code: 'not_found' })

    const booking = {
      ...input,
      title: 'Concurrent table booking',
      startsAt: new Date(Date.now() + 4 * 86400000).toISOString(),
      endsAt: new Date(Date.now() + 4 * 86400000 + 3600000).toISOString(),
    }
    const bookings = await Promise.allSettled([
      host.createGroup(booking),
      host.createGroup(booking),
    ])
    assert.equal(bookings.filter((result) => result.status === 'fulfilled').length, 1)
    assert.equal(bookings.find((result) => result.status === 'rejected').reason.code, 'table_taken')
    const saved = await pool.query(
      'select count(*)::integer as count from public.study_groups where organizer_id=$1 and title=$2',
      [users[0], booking.title],
    )
    assert.equal(saved.rows[0].count, 1, 'failed table booking leaves no partial group')
    await host.cancelGroup(bookings.find((result) => result.status === 'fulfilled').value.id)
    assert.equal((await host.createGroup(booking)).floor, '1', 'cancellation releases a table')
  } finally {
    if (server) {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    }
    await pool.query('delete from auth.users where id = any($1::uuid[])', [users])
    await pool.end()
  }
})

test('browser roles cannot read or mutate group tables or execute membership functions', {
  skip: !databaseUrl && 'set GROUP_TEST_DATABASE_URL to a migrated local test database',
}, async () => {
  const url = new URL(databaseUrl)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  assert.match(url.pathname, /_(test|review)$/)
  const pool = new Pool({ connectionString: databaseUrl })
  try {
    for (const role of ['anon', 'authenticated']) {
      for (const table of ['profiles', 'study_groups', 'memberships', 'study_group_summaries']) {
        const result = await pool.query('select has_table_privilege($1,$2,$3) as allowed', [
          role,
          `public.${table}`,
          'SELECT,INSERT,UPDATE,DELETE',
        ])
        assert.equal(result.rows[0].allowed, false, `${role} must not access ${table}`)
      }
      for (const name of ['join_study_group', 'leave_study_group']) {
        const result = await pool.query('select has_function_privilege($1,$2,$3) as allowed', [
          role,
          `public.${name}(uuid,uuid)`,
          'EXECUTE',
        ])
        assert.equal(result.rows[0].allowed, false)
      }
    }
    const rls = await pool.query(
      'select bool_and(relrowsecurity) as enabled from pg_class where oid=any($1::regclass[])',
      [['public.profiles', 'public.study_groups', 'public.memberships']],
    )
    assert.equal(rls.rows[0].enabled, true)
  } finally {
    await pool.end()
  }
})
