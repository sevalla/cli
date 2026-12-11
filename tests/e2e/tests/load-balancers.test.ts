import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { sevalla, refusedOnStateOnly } from '../helpers/cli.ts'
import { safeDelete } from '../helpers/cleanup.ts'

const RESOURCE = 'load-balancers'
describe(RESOURCE, () => {
  let createdId: string | undefined
  let projectId: string

  before(async () => {
    const projName = `e2e-lb-proj-${Date.now()}`
    const projRes = await sevalla(['projects', 'create', '--name', projName])
    assert.equal(projRes.exitCode, 0, `Failed to create project: ${projRes.stderr}`)
    projectId = projRes.json<{ id: string }>().id
  })

  after(async () => {
    if (createdId) {
      await safeDelete([RESOURCE], createdId)
    }
    if (projectId) {
      await safeDelete(['projects'], projectId)
    }
  })

  // ---------------------------------------------------------------------------
  // List
  // ---------------------------------------------------------------------------
  it('should list load balancers', async () => {
    const res = await sevalla([RESOURCE, 'list'])
    assert.equal(res.exitCode, 0, `list failed: ${res.stderr}`)
    assert.ok(Array.isArray(res.json<unknown[]>()))
  })

  // ---------------------------------------------------------------------------
  // Create
  // ---------------------------------------------------------------------------
  it('should create a load balancer', async () => {
    const name = `e2e-lb-${Date.now()}`
    const res = await sevalla([
      RESOURCE, 'create',
      '--name', name,
      '--project', projectId,
    ], { timeout: 60_000 })
    assert.equal(res.exitCode, 0, `create failed: ${res.stderr}`)
    const created = res.json<{ id: string }>()
    assert.ok(created.id)
    createdId = created.id
  })

  // ---------------------------------------------------------------------------
  // Read
  // ---------------------------------------------------------------------------
  it('should get a load balancer by id', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([RESOURCE, 'get', createdId])
    assert.equal(res.exitCode, 0, `get failed: ${res.stderr}`)
    assert.equal(res.json<{ id: string }>().id, createdId)
  })

  it('should return exit code 1 for non-existent load balancer', async () => {
    const res = await sevalla([RESOURCE, 'get', '00000000-0000-0000-0000-000000000000'])
    assert.equal(res.exitCode, 1)
  })

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  it('should update a load balancer display-name', async () => {
    assert.ok(createdId, 'No LB was created')
    const updatedName = `e2e-lb-updated-${Date.now()}`
    const res = await sevalla([RESOURCE, 'update', createdId, '--display-name', updatedName])
    assert.equal(res.exitCode, 0, `update failed: ${res.stderr}`)
    assert.equal(res.json<{ id: string }>().id, createdId)
  })

  // ---------------------------------------------------------------------------
  // Domains
  // ---------------------------------------------------------------------------
  it('should list load balancer domains', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([RESOURCE, 'domains', 'list', '--lb-id', createdId])
    assert.equal(res.exitCode, 0, `domains list failed: ${res.stderr}`)
    const data = res.json<unknown[]>()
    assert.ok(Array.isArray(data))
  })

  it('should add and delete a custom domain', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([RESOURCE, 'domains', 'add', createdId, '--name', `e2e-lb-${Date.now()}.sevalla.com`])
    // Custom domains can be refused for account or environment reasons, so only the request shape is asserted
    assert.ok(refusedOnStateOnly(res), `domains add failed on request shape, auth or crash: ${res.stderr}`)
    if (res.exitCode !== 0) return

    const domain = res.json<{ id: string }>()
    const delRes = await sevalla([RESOURCE, 'domains', 'delete', createdId, domain.id, '--confirm'])
    assert.equal(delRes.exitCode, 0, `domains delete failed: ${delRes.stderr}`)
  })

  it('should rename the system domain', async () => {
    assert.ok(createdId, 'No LB was created')
    const listRes = await sevalla([RESOURCE, 'domains', 'list', '--lb-id', createdId])
    assert.equal(listRes.exitCode, 0, `domains list failed: ${listRes.stderr}`)
    const system = listRes.json<{ id: string; type: string }[]>().find((d) => d.type === 'SYSTEM')
    assert.ok(system, 'LB should have a system domain')

    const res = await sevalla([
      RESOURCE, 'domains', 'update', system.id,
      '--lb-id', createdId,
      '--name', `e2e-lb-${Date.now()}`,
    ])
    assert.equal(res.exitCode, 0, `domains update failed: ${res.stderr}`)
  })

  // ---------------------------------------------------------------------------
  // Destinations
  // ---------------------------------------------------------------------------
  it('should list load balancer destinations', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([RESOURCE, 'destinations', 'list', '--lb-id', createdId])
    assert.equal(res.exitCode, 0, `destinations list failed: ${res.stderr}`)
    const data = res.json<unknown[]>()
    assert.ok(Array.isArray(data))
  })

  it('should create and delete an external destination', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([
      RESOURCE, 'destinations', 'create', createdId,
      '--service-type', 'EXTERNAL',
      '--url', 'https://example.com',
      '--weight', '10',
    ])
    assert.equal(res.exitCode, 0, `destinations create failed: ${res.stderr}`)
    const destination = res.json<{ id: string }>()
    assert.ok(destination.id)

    const updRes = await sevalla([
      RESOURCE, 'destinations', 'update', createdId, destination.id,
      '--backup', 'true',
      '--weight', '20',
    ])
    assert.equal(updRes.exitCode, 0, `destinations update failed: ${updRes.stderr}`)

    const getRes = await sevalla([RESOURCE, 'destinations', 'get', createdId, destination.id])
    assert.equal(getRes.exitCode, 0, `destinations get failed: ${getRes.stderr}`)
    const updated = getRes.json<{ is_backup: boolean; weight: number; url: string }>()
    assert.equal(updated.is_backup, true)
    assert.equal(updated.weight, 20)
    assert.equal(updated.url, 'https://example.com')

    const delRes = await sevalla([RESOURCE, 'destinations', 'delete', createdId, destination.id, '--confirm'])
    assert.equal(delRes.exitCode, 0, `destinations delete failed: ${delRes.stderr}`)
  })

  // ---------------------------------------------------------------------------
  // Failover
  // ---------------------------------------------------------------------------
  it('should save failover rules, show the health and list health events', async () => {
    assert.ok(createdId, 'No LB was created')
    const failover = {
      enabled: false,
      rules: [{ mode: 'OBSERVE', metric: 'STATUS_SHARE', match: ['unreachable'], above_pct: 90, window_s: 60 }],
    }
    const updRes = await sevalla([RESOURCE, 'update', createdId, '--failover', JSON.stringify(failover)])
    assert.equal(updRes.exitCode, 0, `update --failover failed: ${updRes.stderr}`)
    assert.equal(updRes.json<{ failover: { enabled: boolean } }>().failover.enabled, false)

    const healthRes = await sevalla([RESOURCE, 'health', '--lb-id', createdId])
    assert.equal(healthRes.exitCode, 0, `health failed: ${healthRes.stderr}`)
    assert.deepEqual(healthRes.json<unknown[]>(), [])

    const eventsRes = await sevalla([RESOURCE, 'health-events', '--lb-id', createdId])
    assert.equal(eventsRes.exitCode, 0, `health-events failed: ${eventsRes.stderr}`)
    assert.ok(Array.isArray(eventsRes.json<unknown[]>()))
  })

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------
  it('should delete a load balancer with --confirm', async () => {
    assert.ok(createdId, 'No LB was created')
    const res = await sevalla([RESOURCE, 'delete', createdId, '--confirm'], { timeout: 60_000 })
    assert.equal(res.exitCode, 0, `delete failed: ${res.stderr}`)
    const data = res.json<{ deleted: boolean; id: string }>()
    assert.equal(data.deleted, true)
    assert.equal(data.id, createdId)
    createdId = undefined
  })
})
