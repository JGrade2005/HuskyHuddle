import { expect, test } from '@playwright/test'
import { planTables } from '../../src/services/floorPlans.ts'
import { formatUConnInput } from '../../src/services/groupFormTime.ts'
import { startGroupTestApp } from '../helpers/group-test-app.mjs'

test.skip(
  !process.env.GROUP_TEST_DATABASE_URL,
  'Set GROUP_TEST_DATABASE_URL to a migrated local test database.',
)
let app
test.beforeAll(async () => {
  app = await startGroupTestApp()
})
test.afterAll(async () => {
  await app?.close()
})

async function localContext(browser, actor, viewport, returnTo = '/discover') {
  const context = await browser.newContext({ viewport })
  // External map tiles are cosmetic. No browser request may reach production.
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === app.base
      ? route.continue()
      : route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jOJ0AAAAASUVORK5CYII=',
            'base64',
          ),
        }),
  )
  const page = await context.newPage()
  await page.goto(`${app.base}/#/sign-in?returnTo=${encodeURIComponent(returnTo)}`)
  await page.getByLabel('UConn email').fill(actor.user.email)
  await page.getByLabel('Password', { exact: true }).fill(actor.password)
  await page.locator('form button[type="submit"]').click()
  return { page, context }
}

test('two browser sessions share groups, membership, map pins and organizer changes', async ({
  browser,
}) => {
  const host = await localContext(browser, app.actors[0], { width: 1280, height: 900 })
  const member = await localContext(browser, app.actors[1], { width: 390, height: 844 })
  const errors = []
  host.page.on('pageerror', (error) => errors.push(error.message))
  member.page.on('pageerror', (error) => errors.push(error.message))
  try {
    await expect(host.page).toHaveURL(/#\/discover$/)
    await host.page.goto(`${app.base}/#/groups/new`)
    const title = 'Browser shared group'
    const pin = planTables('Student Union', '1')[0]
    await host.page.getByLabel('Group title').fill(title)
    await host.page.getByLabel('Course code or subject').fill('CSE 4095')
    await host.page.locator('#group-meeting-location').selectOption('Student Union')
    await host.page
      .locator('#group-starts-at')
      .fill(formatUConnInput(new Date(Date.now() + 3600000).toISOString()))
    await host.page
      .locator('#group-ends-at')
      .fill(formatUConnInput(new Date(Date.now() + 7200000).toISOString()))
    await host.page.locator('#group-capacity').fill('2')
    await host.page.locator('#group-floor').selectOption('1')
    await host.page.locator('#group-study-space').selectOption({ label: pin.spot })
    const created = host.page.waitForResponse(
      (response) =>
        response.url() === `${app.base}/api/groups` && response.request().method() === 'POST',
    )
    await host.page.locator('form button[type="submit"]').click()
    expect((await created).status()).toBe(201)
    await expect(host.page.locator('#group-detail-title')).toHaveText(title)
    const details = host.page.url()
    await host.page.reload()
    await expect(host.page.getByText(pin.spot, { exact: false }).first()).toBeVisible()

    await member.page.reload()
    await member.page.getByRole('link', { name: title, exact: true }).click()
    await member.page.getByRole('button', { name: `Join ${title}`, exact: true }).click()
    await expect(
      member.page.getByRole('button', { name: `Leave ${title}`, exact: true }),
    ).toBeVisible()
    await expect(
      member.page.getByRole('img', { name: '2 of 2 spots filled, 0 spots available' }),
    ).toBeVisible()
    await member.page.reload()
    await expect(
      member.page.getByRole('button', { name: `Leave ${title}`, exact: true }),
    ).toBeVisible()
    await member.page.getByRole('button', { name: `Leave ${title}`, exact: true }).click()
    await expect(
      member.page.getByRole('img', { name: '1 of 2 spots filled, 1 spots available' }),
    ).toBeVisible()
    // Rejoin so cancellation history can be checked from a separate account.
    await member.page.getByRole('button', { name: `Join ${title}`, exact: true }).click()
    // Wait for the save. The map loads once, then refreshes only every 30 seconds.
    await expect(
      member.page.getByRole('button', { name: `Leave ${title}`, exact: true }),
    ).toBeVisible()

    await host.page.goto(`${app.base}/#/map`)
    await expect(
      host.page.locator('.hh-leaflet-marker[title*="0 open spots, 1 groups"]'),
    ).toBeVisible()
    await host.page.goto(`${app.base}/#/indoor?building=Student%20Union`)
    await expect(
      host.page.getByRole('button', { name: new RegExp(`${title}, full`) }).first(),
    ).toBeVisible()
    await host.page.goto(details)
    await host.page.getByRole('link', { name: 'Edit group', exact: true }).click()
    await host.page.getByLabel('Group title').fill('Edited browser shared group')
    await host.page.locator('form button[type="submit"]').click()
    await expect(host.page.locator('#group-detail-title')).toHaveText('Edited browser shared group')
    // Another device receives the edit on focus without signing in again.
    await member.page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(member.page.locator('#group-detail-title')).toHaveText(
      'Edited browser shared group',
    )
    await host.page.getByRole('button', { name: 'Cancel group', exact: true }).click()
    await host.page.getByRole('button', { name: 'Confirm cancellation', exact: true }).click()
    await expect(host.page.getByText('This group was cancelled.', { exact: false })).toBeVisible()
    await member.page.reload()
    await expect(member.page.getByText('This group was cancelled.', { exact: false })).toBeVisible()
    await member.page.goto(`${app.base}/#/discover`)
    await expect(
      member.page.getByRole('link', { name: 'Edited browser shared group', exact: true }),
    ).toHaveCount(0)
    await member.page.goto(`${app.base}/#/my-groups`)
    await expect(
      member.page.getByRole('link', { name: 'Edited browser shared group', exact: true }),
    ).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await host.context.close()
    await member.context.close()
  }
})

test('new profile uses metadata and returns to the requested group page', async ({ browser }) => {
  const student = await localContext(
    browser,
    app.actors[2],
    { width: 390, height: 844 },
    '/groups/new',
  )
  try {
    await expect(student.page).toHaveURL(/#\/profile\/edit\?returnTo=/)
    await expect(student.page.getByLabel('Display name', { exact: true })).toHaveValue(
      'Browser New student',
    )
    await student.page.locator('form button[type="submit"]').click()
    await expect(student.page).toHaveURL(/#\/groups\/new$/)
    await student.page.goto(`${app.base}/#/settings`)
    await expect(student.page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  } finally {
    await student.context.close()
  }
})
