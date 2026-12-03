import { test } from 'node:test'
import assert from 'node:assert/strict'
import apiHandler from '../netlify/functions/api.mjs'

async function callApi(path, body = null) {
  const init = body === null
    ? { method: 'GET' }
    : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
  const res = await apiHandler(new Request(`https://procureai.netlify.app${path}`, init))
  return { status: res.status, data: await res.json() }
}

test('netlify/functions/api.mjs serves health, 361 mixed-source suppliers, catalog, compare, demo, and quote totals', async () => {
  const health = await callApi('/api/health')
  assert.equal(health.status, 200)
  assert.deepEqual(health.data, { status: 'ok' })

  const allSuppliers = await callApi('/api/suppliers?limit=5')
  assert.equal(allSuppliers.status, 200)
  assert.equal(allSuppliers.data.total, 361)

  const pub = await callApi('/api/suppliers?source=public&limit=2')
  const sim = await callApi('/api/suppliers?source=simulated&limit=2')
  assert.equal(pub.data.total, 248)
  assert.equal(sim.data.total, 113)
  assert.ok(pub.data.suppliers.every((s) => s.source_label === 'Public source'))
  assert.ok(sim.data.suppliers.every((s) => s.source_label === 'Simulated'))

  const confirmed = await callApi('/api/suppliers?product=bearing&grade=100Cr6&match=confirmed&limit=50')
  assert.equal(confirmed.status, 200)
  const confirmedIds = new Set(confirmed.data.suppliers.map((s) => s.id))
  assert.ok(confirmedIds.has('SIM-201'))
  assert.ok(confirmedIds.has('SUP-038'))
  assert.ok(!confirmedIds.has('SIM-207'))

  const cmp = await callApi(`/api/compare?id=${encodeURIComponent(pub.data.suppliers[0].id)}&id=SIM-201`)
  assert.equal(cmp.status, 200)
  assert.deepEqual(cmp.data.suppliers.map((s) => s.source_label), ['Public source', 'Simulated'])

  const catSim = await callApi('/api/catalog?q=bearing')
  const catPub = await callApi('/api/catalog?q=207085')
  assert.equal(catSim.status, 200)
  assert.equal(catPub.status, 200)
  assert.ok(catSim.data.items.some((item) => item.record.source_label === 'Simulated'))
  assert.ok(catPub.data.items.some((item) => item.record.source_label === 'Public source'))

  const demo = await callApi('/api/quotes/demo')
  assert.equal(demo.status, 200)
  assert.equal(demo.data.eligible_quotes, 1)

  const total = await callApi('/api/quotes/total', {
    quantity: '100',
    unit_price: '100',
    freight: '1500',
    tax: '0',
    other_costs: '0',
  })
  assert.equal(total.status, 200)
  assert.equal(total.data.total, '11500')
})
