import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canCompare,
  displayValue,
  evaluateSupplier,
  extractGrade,
  nextSequentialId,
  normalizeSupplier,
  parseQuantityUnit,
  resolveRequirement,
  upsertRecord,
  upsertRequirement,
} from '../src/discovery.ts'

const req100 = { id: 'REQ-1028', product: 'Industrial bearings', specification: 'Deep groove · Grade 100Cr6', quantity: 100, unit: 'units', destination: 'Mumbai', status: 'Sourcing', updated: '' }
const req600 = { ...req100, id: 'REQ-1029', specification: 'Deep groove · Grade 100Cr6', quantity: 600 }
const reqOther = { ...req100, id: 'REQ-1030', specification: 'Deep groove · Grade 101Cr7', quantity: 600 }
const requirements = [req100, reqOther]

const supplier = (evidence, min_order) => normalizeSupplier({ id: 'S', name: 'S', evidence, min_order })

test('resolveRequirement: switches by ID; missing/stale ID returns null', () => {
  assert.equal(resolveRequirement(requirements, 'REQ-1028')?.specification, 'Deep groove · Grade 100Cr6')
  assert.equal(resolveRequirement(requirements, 'REQ-1030')?.quantity, 600)
  assert.equal(resolveRequirement(requirements, null), null)
  assert.equal(resolveRequirement(requirements, 'REQ-9999'), null)
  assert.equal(resolveRequirement([], 'REQ-1028'), null)
})

test('extractGrade reads the grade from the specification', () => {
  assert.equal(extractGrade('Deep groove · Grade 100Cr6'), '100Cr6')
  assert.equal(extractGrade('Deep groove · Grade 101Cr7'), '101Cr7')
  assert.equal(extractGrade('Deep groove ball bearing'), null)
})

test('grade confirmed only when one evidence entry ties grade to the product', () => {
  const ok = supplier([{ title: 'Deep groove bearings grade 100Cr6', description: '' }])
  assert.equal(evaluateSupplier(ok, req100).grade, 'confirmed')

  const split = supplier([
    { title: '100Cr6 steel shaft listing', description: 'Ground shafts' },
    { title: 'Industrial bearing catalogue', description: 'General bearings' },
  ])
  assert.equal(evaluateSupplier(split, req100).grade, 'needs-confirmation')

  const negated = supplier([{ title: 'Steel shafts in grade 100Cr6', description: 'no bearing assembly' }])
  assert.equal(evaluateSupplier(negated, req100).grade, 'needs-confirmation')

  const missingGrade = supplier([{ title: 'Standard bearings', description: 'No grade given' }])
  assert.equal(evaluateSupplier(missingGrade, req100).grade, 'needs-confirmation')

  const noDescription = normalizeSupplier({ id: 'S', name: 'S', evidence: [{ title: 'Bearings 100Cr6' }] })
  assert.equal(evaluateSupplier(noDescription, req100).grade, 'confirmed')
})

test('500-unit minimum: conflict at 100 units, clears at 600 units', () => {
  const bulk = supplier([{ title: 'Deep groove bearings grade 100Cr6', description: '' }], 500)
  const at100 = evaluateSupplier(bulk, req100)
  const at600 = evaluateSupplier(bulk, req600)
  assert.equal(at100.quantity, 'conflict')
  assert.equal(at600.quantity, 'ok')
  assert.equal(at100.grade, 'confirmed') // grade match does not hide the quantity conflict
})

test('minimum order missing from data stays unknown (not invented)', () => {
  const s = normalizeSupplier({ id: 'S', name: 'S', evidence: [] })
  assert.equal(s.minOrder, null)
  assert.equal(evaluateSupplier(s, req100).quantity, 'unknown')
})

test('missing delivery/country display as Unavailable', () => {
  const s = normalizeSupplier({ id: 'S', name: 'S', evidence: [] })
  assert.equal(displayValue(s.delivery), 'Unavailable')
  assert.equal(displayValue(s.country), 'Unavailable')
  assert.equal(displayValue('12 days'), '12 days')
})

test('compare requires 2 to 5 suppliers', () => {
  assert.deepEqual([0, 1, 2, 5, 6].map(canCompare), [false, false, true, true, false])
})

test('switching between requirements updates grade match and min-order check together', () => {
  const s = supplier([{ title: 'Deep groove bearings grade 100Cr6', description: '' }], 500)
  const first = resolveRequirement(requirements, 'REQ-1028')
  const second = resolveRequirement(requirements, 'REQ-1030')
  assert.ok(first && second)

  const evalFirst = evaluateSupplier(s, first)
  const evalSecond = evaluateSupplier(s, second)
  assert.equal(evalFirst.grade, 'confirmed')
  assert.equal(evalFirst.quantity, 'conflict')
  assert.equal(evalSecond.grade, 'needs-confirmation')
  assert.equal(evalSecond.quantity, 'ok')
})

test('normalizeSupplier keeps missing/null fields as null without inventing values', () => {
  const empty = normalizeSupplier({})
  assert.equal(empty.country, null)
  assert.equal(empty.delivery, null)
  assert.equal(empty.minOrder, null)
  assert.deepEqual(empty.evidence, [])
  assert.equal(displayValue(empty.delivery), 'Unavailable')
  assert.equal(displayValue(''), 'Unavailable')
})

test('normalizeSupplier preserves Public source vs Simulated provenance and risk metrics', () => {
  const pub = normalizeSupplier({
    id: 'uk-contracts-finder:GB-CFS-1',
    name: 'Public Co',
    source_type: 'public',
    source_label: 'Public source',
    source_reference: 'UK Contracts Finder',
    evidence: [],
  })
  assert.equal(pub.sourceType, 'public')
  assert.equal(pub.sourceLabel, 'Public source')
  assert.equal(pub.riskEstimate, null)
  assert.equal(pub.unitPrice, null)

  const sim = normalizeSupplier({
    id: 'SIM-201',
    name: 'Atlas Industrial',
    country: 'India',
    delivery: '12 days',
    min_order: 50,
    unit_price: 100,
    currency: 'INR',
    completed_orders: 184,
    risk_estimate: 8.1,
    source_type: 'simulated',
    source_label: 'Simulated',
    evidence: [],
  })
  assert.equal(sim.sourceType, 'simulated')
  assert.equal(sim.sourceLabel, 'Simulated')
  assert.equal(sim.riskEstimate, 8.1)
  assert.equal(sim.completedOrders, 184)
  assert.equal(sim.unitPrice, 100)
})

test('upsertRequirement creates unique sequential IDs and updates existing records in place on reopen/edit', () => {
  const { list: createdList, saved: created } = upsertRequirement(
    requirements,
    { product: 'Control valves', specification: 'PN40 · Grade 100Cr6', quantity: 250, unit: 'units', destination: 'Pune', status: 'Draft' },
    null
  )
  assert.equal(created.id, 'REQ-1031')
  assert.equal(createdList.length, 3)

  const { list: editedList, saved: edited } = upsertRequirement(
    createdList,
    { product: 'Control valves', specification: 'PN40 · Grade 101Cr7', quantity: 400, unit: 'kilograms', destination: 'Chennai', status: 'Sourcing' },
    created.id
  )
  assert.equal(edited.id, 'REQ-1031')
  assert.equal(editedList.length, 3)
  assert.equal(resolveRequirement(editedList, 'REQ-1031')?.quantity, 400)
  assert.equal(nextSequentialId('RFQ-', 2048, ['RFQ-2048', 'RFQ-2050']), 'RFQ-2051')
})

test('parseQuantityUnit and upsertRecord preserve edits without duplicating RFQs', () => {
  assert.deepEqual(parseQuantityUnit('350 kilograms', 100, 'units'), { quantity: 350, unit: 'kilograms' })
  assert.deepEqual(parseQuantityUnit('250', 100, 'units'), { quantity: 250, unit: 'units' })
  assert.deepEqual(parseQuantityUnit('invalid', 100, 'units'), { quantity: 100, unit: 'units' })

  const rfqs = [{ id: 'RFQ-2048', title: 'Initial' }]
  const afterEdit = upsertRecord(rfqs, { id: 'RFQ-2048', title: 'Updated' })
  assert.equal(afterEdit.length, 1)
  assert.equal(afterEdit[0].title, 'Updated')
})
