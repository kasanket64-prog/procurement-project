// Shared Supplier Discovery logic. Imported by Workspace.tsx and by test/discovery.test.mjs.

export type Requirement = {
  id: string
  product: string
  specification: string
  quantity: number
  unit: string
  destination: string
  status: string
  updated: string
  deliveryDate?: string
  currency?: string
  maxUnitPrice?: string
}

export type Evidence = { title: string; description: string }

export type Supplier = {
  id: string
  name: string
  country: string | null
  evidence: Evidence[]
  delivery: string | null
  minOrder: number | null
  sourceType: 'public' | 'simulated'
  sourceLabel: 'Public source' | 'Simulated'
  sourceReference: string | null
  unitPrice: number | null
  currency: string | null
  onTimeRate: number | null
  completedOrders: number | null
  riskEstimate: number | null
  category: string | null
}

export const UNAVAILABLE = 'Unavailable'

// Resolve the requirement for an ID. Missing or stale IDs return null (UI shows "Select a requirement").
export function resolveRequirement(requirements: Requirement[], selectedId: string | null): Requirement | null {
  if (!selectedId) return null
  return requirements.find((r) => r.id === selectedId) ?? null
}

// "Deep groove · Grade 100Cr6" -> "100Cr6"
export function extractGrade(specification: string): string | null {
  const match = specification.match(/grade\s+([A-Za-z0-9-]+)/i)
  return match ? match[1] : null
}

// "Industrial bearings" -> "bearing" (last word, singular)
export function productKeyword(product: string): string {
  const words = product.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const last = words[words.length - 1] ?? ''
  return last.endsWith('s') ? last.slice(0, -1) : last
}

export type MatchResult = {
  grade: 'confirmed' | 'needs-confirmation'
  gradeEvidence: Evidence | null
  quantity: 'conflict' | 'ok' | 'unknown'
  minOrder: number | null
}

// A grade counts only when ONE evidence entry mentions both the product and the grade.
// A 100Cr6 shaft listing plus a separate bearing listing does not qualify.
export function evaluateSupplier(supplier: Supplier, req: Requirement): MatchResult {
  const product = productKeyword(req.product)
  const grade = extractGrade(req.specification)?.toLowerCase() ?? null

  let gradeEvidence: Evidence | null = null
  if (product && grade) {
    gradeEvidence =
      supplier.evidence.find((e) => {
        const text = `${e.title ?? ''} ${e.description ?? ''}`.toLowerCase()
        if (text.includes(`no ${product}`) || text.includes(`without ${product}`)) return false
        return text.includes(product) && text.includes(grade)
      }) ?? null
  }

  const minOrder = supplier.minOrder
  const quantity = minOrder === null ? 'unknown' : req.quantity < minOrder ? 'conflict' : 'ok'

  return {
    grade: gradeEvidence ? 'confirmed' : 'needs-confirmation',
    gradeEvidence,
    quantity,
    minOrder,
  }
}

export function canCompare(selectedCount: number): boolean {
  return selectedCount >= 2 && selectedCount <= 5
}

// Normalize an API supplier record. Missing fields stay null; nothing is invented.
export function normalizeSupplier(raw: any): Supplier {
  const evidence: Evidence[] = Array.isArray(raw?.evidence)
    ? raw.evidence.map((e: any) => ({ title: String(e?.title ?? ''), description: String(e?.description ?? '') }))
    : []
  const sourceType = raw?.source_type === 'simulated' ? 'simulated' : 'public'
  const sourceLabel = raw?.source_label === 'Simulated' || sourceType === 'simulated' ? 'Simulated' : 'Public source'
  return {
    id: String(raw?.id ?? ''),
    name: String(raw?.name ?? ''),
    country: raw?.country ? String(raw.country) : null,
    evidence,
    delivery: raw?.delivery ? String(raw.delivery) : null,
    minOrder: typeof raw?.min_order === 'number' ? raw.min_order : null,
    sourceType,
    sourceLabel,
    sourceReference: raw?.source_reference ? String(raw.source_reference) : null,
    unitPrice: typeof raw?.unit_price === 'number' ? raw.unit_price : null,
    currency: raw?.currency ? String(raw.currency) : null,
    onTimeRate: typeof raw?.on_time_rate === 'number' ? raw.on_time_rate : null,
    completedOrders: typeof raw?.completed_orders === 'number' ? raw.completed_orders : null,
    riskEstimate: typeof raw?.risk_estimate === 'number' ? raw.risk_estimate : null,
    category: raw?.category ? String(raw.category) : null,
  }
}

export function displayValue(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' ? UNAVAILABLE : String(value)
}

export function nextSequentialId(prefix: string, base: number, existingIds: string[]): string {
  let highest = base - 1
  for (const id of existingIds) {
    if (!id.startsWith(prefix)) continue
    const num = Number.parseInt(id.slice(prefix.length), 10)
    if (Number.isFinite(num) && num > highest) highest = num
  }
  return `${prefix}${highest + 1}`
}

export function upsertRecord<T extends { id: string }>(list: T[], record: T): T[] {
  const idx = list.findIndex((item) => item.id === record.id)
  if (idx === -1) return [record, ...list]
  return list.map((item, i) => (i === idx ? record : item))
}

export function upsertRequirement(
  list: Requirement[],
  draft: Omit<Requirement, 'id' | 'updated'>,
  editingId: string | null
): { list: Requirement[]; saved: Requirement } {
  const existing = editingId ? list.find((r) => r.id === editingId) : undefined
  const id = existing ? existing.id : nextSequentialId('REQ-', 1028, list.map((r) => r.id))
  const saved: Requirement = { ...existing, ...draft, id, updated: 'Just now' }
  return { list: upsertRecord(list, saved), saved }
}

export function parseQuantityUnit(raw: string, fallbackQty: number, fallbackUnit: string): { quantity: number; unit: string } {
  const trimmed = raw.trim()
  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(.*)$/)
  if (!match) return { quantity: Math.max(1, fallbackQty), unit: fallbackUnit }
  const quantity = Math.max(1, Number(match[1]))
  const unit = match[2].trim() || fallbackUnit
  return { quantity: Number.isFinite(quantity) ? quantity : Math.max(1, fallbackQty), unit }
}
