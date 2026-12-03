import { useEffect, useMemo, useRef, useState } from 'react'
import {
  type Requirement,
  type Supplier,
  canCompare,
  displayValue,
  evaluateSupplier,
  extractGrade,
  nextSequentialId,
  normalizeSupplier,
  parseQuantityUnit,
  productKeyword,
  resolveRequirement,
  upsertRecord,
  upsertRequirement,
} from './discovery'

export type WorkspaceView = 'dashboard' | 'requirements' | 'requirement' | 'discovery' | 'comparison' | 'rfqs' | 'rfq-builder' | 'quotes' | 'decision' | 'profile'

function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const apiParam = new URLSearchParams(window.location.search).get('api')?.trim()
    if (apiParam) {
      const normalized = apiParam.replace(/\/+$/, '')
      try {
        window.localStorage.setItem('procureai-api-base', normalized)
      } catch {
        // Ignore storage write failures
      }
      return normalized
    }
  }
  const envBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')
  if (envBase) return envBase
  if (typeof window !== 'undefined') {
    try {
      const storedBase = (window.localStorage.getItem('procureai-api-base') || '').trim().replace(/\/+$/, '')
      if (storedBase) return storedBase
    } catch {
      // Ignore storage read failures
    }
    const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:'
    if (isHttp && window.location.port !== '5173' && !window.location.hostname.endsWith('github.io')) {
      return window.location.origin.replace(/\/+$/, '')
    }
  }
  return 'http://127.0.0.1:8765'
}

const API_BASE = resolveApiBase()
const PAGE_SIZE = 50

type CatalogItem = {
  score: number
  code: string
  record: {
    source_type?: string
    source_label?: string
    source_reference?: string
    source_language?: string
    english_title?: string
    english_description?: string
    source_record?: Record<string, unknown>
  }
}

type RfqRecord = {
  id: string
  title: string
  requirementId: string
  product: string
  specification: string
  quantity: number
  unit: string
  destination: string
  deadline: string
  currency: string
  subPolicy: string
  freightNotes: string
  recipients: Array<{ id: string; name: string; country: string | null; sourceLabel: string }>
  status: 'Draft' | 'Prepared'
  updated: string
  sourceLabel: 'Simulated'
}

type QuoteTotalResult = { subtotal: string; total: string | null; missing: string[] }

type QuoteReviewReport = {
  schema_version: string
  decision_at: string
  status: string
  purchase_authorized: boolean
  risk_status: string
  provenance_status: string
  ranking_basis: string
  currency: string
  decision_timezone: string
  eligible_quotes: number
  quotes: Array<{
    quote_id: string
    supplier_id: string
    eligible: boolean
    reasons: string[]
    currency: string
    quoted_total: string
    cost_rank: number | null
  }>
}

const seedRequirements: Requirement[] = [
  { id: 'REQ-1028', product: 'Industrial bearings', specification: 'Deep groove · Grade 100Cr6', quantity: 100, unit: 'units', destination: 'Mumbai, India', status: 'Sourcing', updated: 'Just now' },
  { id: 'REQ-1029', product: 'Industrial bearings', specification: 'Deep groove · Grade 101Cr7', quantity: 600, unit: 'units', destination: 'Delhi, India', status: 'Sourcing', updated: 'Just now' },
]

const seedRfqs: RfqRecord[] = [
  {
    id: 'RFQ-2048',
    title: 'Industrial bearings — Q2 2026',
    requirementId: 'REQ-1028',
    product: 'Industrial bearings',
    specification: 'Deep groove · Grade 100Cr6',
    quantity: 100,
    unit: 'units',
    destination: 'Mumbai, India',
    deadline: '2026-06-12',
    currency: 'INR',
    subPolicy: 'No substitutions without approval',
    freightNotes: 'Quote freight separately or clearly state that freight is included.',
    recipients: [
      { id: 'SIM-201', name: 'Atlas Industrial', country: 'India', sourceLabel: 'Simulated' },
      { id: 'SIM-202', name: 'Nova Supply Co.', country: 'Singapore', sourceLabel: 'Simulated' },
    ],
    status: 'Prepared',
    updated: '28 May 2026',
    sourceLabel: 'Simulated',
  },
]

function loadRequirements(): Requirement[] {
  try {
    const parsed = JSON.parse(localStorage.getItem('procureai-requirements') || '')
    if (Array.isArray(parsed)) {
      if (parsed.length === 1 && parsed[0]?.id === 'REQ-1028') return [parsed[0], seedRequirements[1]]
      return parsed
    }
  } catch { /* first run */ }
  return seedRequirements
}

type SavedDecision = {
  requirementId: string
  rfqId: string
  supplier: string
  quoteRevision: string
  totalPayable: string
  atlasTotal: number | null
  novaTotal: number
  freight: number | null
  reason: string
  sourceLabel: 'Simulated'
  date: string
}

type ProfileSettings = { name: string; company: string; role: string; currency: string; timezone: string }

const defaultProfile: ProfileSettings = {
  name: 'Alex Morgan',
  company: 'Northstar Procurement',
  role: 'Strategic Buyer',
  currency: 'INR — Indian Rupee',
  timezone: 'Asia/Kolkata (GMT+5:30)',
}

function loadSelectedReqId(reqs: Requirement[]): string | null {
  try {
    const raw = localStorage.getItem('procureai-selected-req-id')
    if (raw === '__NONE__') return null
    if (raw !== null) return raw
  } catch { /* ignore */ }
  return reqs[0]?.id ?? null
}

function loadRfqs(): RfqRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem('procureai-rfqs') || '')
    if (Array.isArray(parsed) && parsed.length > 0) return parsed
  } catch { /* first run */ }
  return seedRfqs
}

function loadFreight(): number | null {
  try {
    const raw = localStorage.getItem('procureai-quote-freight')
    if (raw === 'null') return null
    if (raw !== null) {
      const n = Number(raw)
      if (Number.isFinite(n) && n >= 0) return n
    }
  } catch { /* ignore */ }
  return 1500
}

function loadSavedDecision(): SavedDecision | null {
  try {
    const parsed = JSON.parse(localStorage.getItem('procureai-decision') || '')
    if (parsed && typeof parsed.supplier === 'string' && typeof parsed.reason === 'string') return parsed as SavedDecision
  } catch { /* none yet */ }
  return null
}

function loadProfile(): ProfileSettings {
  try {
    const parsed = JSON.parse(localStorage.getItem('procureai-profile') || '')
    if (parsed && typeof parsed.name === 'string') return { ...defaultProfile, ...parsed }
  } catch { /* first run */ }
  return defaultProfile
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ? `HTTP ${res.status}: ${body.error}` : `HTTP ${res.status}`)
  return body as T
}

function buildValidReviewFixture() {
  const now = Date.now()
  const iso = (days: number) => new Date(now + days * 86400000).toISOString()
  const day = (days: number) => new Date(now + days * 86400000).toISOString().slice(0, 10)
  return {
    schema_version: '1.0',
    sources: [{
      id: 'src-pilot', data_kind: 'real', permission_confirmed: true, source_type: 'quotation_pdf',
      reference: 'Operator-declared sample fixture for /api/quotes/review schema validation', reviewed_by: 'buyer', reviewed_at: iso(-1),
    }],
    products: [{ id: 'bearing-100cr6', source_id: 'src-pilot', source_record_id: 'prod-1', name: 'Industrial bearings', specification: 'Deep groove · Grade 100Cr6', unit: 'units' }],
    suppliers: [
      { id: 'SIM-201', source_id: 'src-pilot', source_record_id: 's-1', name: 'Atlas Industrial', country: 'India' },
      { id: 'SIM-202', source_id: 'src-pilot', source_record_id: 's-2', name: 'Nova Supply Co.', country: 'Singapore' },
    ],
    quotes: [
      { id: 'q-a', supplier_id: 'SIM-201', source_id: 'src-pilot', source_record_id: 'qa-1', product_id: 'bearing-100cr6', currency: 'INR', unit: 'units', quantity: '100', total_amount: '11500.00', destination_id: 'Mumbai, India', issued_at: iso(-3), received_at: iso(-2), reviewed_at: iso(-1), reviewed_by: 'buyer', valid_until: iso(5), promised_delivery_date: day(12), specification_confirmed: true, all_costs_included: true, terms_reference: 'Standard Net 30 (Fixture)' },
      { id: 'q-b', supplier_id: 'SIM-202', source_id: 'src-pilot', source_record_id: 'qb-1', product_id: 'bearing-100cr6', currency: 'INR', unit: 'units', quantity: '100', total_amount: '10800.00', destination_id: 'Mumbai, India', issued_at: iso(-3), received_at: iso(-2), reviewed_at: iso(-1), reviewed_by: 'buyer', valid_until: iso(5), promised_delivery_date: day(9), specification_confirmed: true, all_costs_included: false, terms_reference: 'Freight excluded (Fixture)' },
    ],
    request: { product_id: 'bearing-100cr6', currency: 'INR', unit: 'units', quantity: '100', total_budget: '15000', needed_by: day(20), destination_id: 'Mumbai, India', supplier_country: null, decision_timezone: 'Asia/Kolkata' },
  }
}

function Glyph({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
    file: <><path d="M6 3h9l3 3v15H6z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></>,
    chart: <><path d="M4 20V9M10 20V4M16 20v-7M22 20H2" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></>,
    arrow: <><path d="M5 12h14" /><path d="m14 7 5 5-5 5" /></>,
    check: <path d="m5 12 4 4L19 7" />,
    spark: <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" />,
  }
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function Logo() {
  return <div className="ws-logo"><span><i /><i /><i /></span><b>Procure</b><em>AI</em></div>
}

function PageHead({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: React.ReactNode }) {
  return <div className="ws-page-head"><div><span>{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>{action}</div>
}

const badge = (color: string): React.CSSProperties => ({ fontSize: 8, padding: '3px 7px', borderRadius: 4, border: `1px solid ${color}55`, background: `${color}1f`, color })
const sourceTag = (isSim: boolean): React.CSSProperties => ({ fontSize: 7, padding: '2px 6px', borderRadius: 4, border: `1px solid ${isSim ? '#8b7bd855' : '#26d7ee55'}`, background: isSim ? '#8b7bd81a' : '#26d7ee1a', color: isSim ? '#b9a8f7' : '#6ae4f5', letterSpacing: '.5px' })

function SelectRequirement({ onOpen }: { onOpen: () => void }) {
  return <section className="ws-card" style={{ padding: 40, textAlign: 'center' }}>
    <h2>Select a requirement</h2>
    <p style={{ color: '#7c869b', fontSize: 11, margin: '12px 0 20px' }}>Open a saved requirement to see suppliers for its product, grade, and quantity.</p>
    <button className="ws-primary" onClick={onOpen}>View requirements <Glyph name="arrow" /></button>
  </section>
}

export default function Workspace({ close, initialView = 'dashboard' }: { close: () => void; initialView?: WorkspaceView }) {
  const [view, setView] = useState<WorkspaceView>(initialView)
  const [requirements, setRequirements] = useState<Requirement[]>(loadRequirements)
  const [selectedReqId, setSelectedReqId] = useState<string | null>(() => loadSelectedReqId(loadRequirements()))
  const [editingReqId, setEditingReqId] = useState<string | null>(null)
  const activeReq = resolveRequirement(requirements, selectedReqId)
  const editingReq = resolveRequirement(requirements, editingReqId)
  const grade = activeReq ? extractGrade(activeReq.specification) : null
  const formRef = useRef<HTMLFormElement>(null)

  // Dashboard supplier counts from backend
  const [directoryCounts, setDirectoryCounts] = useState<{ total: number; publicCount: number; simCount: number } | null>(null)

  // Requirements table filters
  const [reqQuery, setReqQuery] = useState('')
  const [reqStatus, setReqStatus] = useState<'All' | 'Draft' | 'Sourcing' | 'Decision recorded'>('All')

  // Discovery filters (sent to the API before pagination)
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [gradeMatch, setGradeMatch] = useState<'' | 'confirmed' | 'unconfirmed'>('')
  const [sourceFilter, setSourceFilter] = useState<'' | 'public' | 'simulated'>('')
  const [countryFilter, setCountryFilter] = useState('')
  const [offset, setOffset] = useState(0)

  // Supplier page from API
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [expanded, setExpanded] = useState<string | null>(null)

  // Catalog search from API
  const [catalogInput, setCatalogInput] = useState('bearing')
  const [catalogQuery, setCatalogQuery] = useState('bearing')
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([])
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogKey, setCatalogKey] = useState(0)

  // Selection for comparison (kept by ID, survives paging)
  const [selected, setSelected] = useState<Map<string, Supplier>>(new Map())

  // Comparison results
  const [compared, setCompared] = useState<Supplier[]>([])
  const [compareLoading, setCompareLoading] = useState(false)
  const [compareError, setCompareError] = useState<string | null>(null)
  const [compareKey, setCompareKey] = useState(0)

  // RFQs & RFQ builder state
  const [rfqs, setRfqs] = useState<RfqRecord[]>(loadRfqs)
  const [editingRfqId, setEditingRfqId] = useState<string | null>(null)
  const [rfqTitle, setRfqTitle] = useState('Industrial bearings — June 2026')
  const [rfqDeadline, setRfqDeadline] = useState('2026-06-12')
  const [rfqProduct, setRfqProduct] = useState('Industrial bearings')
  const [rfqSpec, setRfqSpec] = useState('Deep groove · Grade 100Cr6')
  const [rfqQty, setRfqQty] = useState('100 units')
  const [rfqDest, setRfqDest] = useState('Mumbai, India')
  const [rfqCurrency, setRfqCurrency] = useState('INR')
  const [rfqSubPolicy, setRfqSubPolicy] = useState('No substitutions without approval')
  const [rfqFreightNotes, setRfqFreightNotes] = useState('Quote freight separately or clearly state that freight is included.')
  const [rfqCandidateRecipients, setRfqCandidateRecipients] = useState<RfqRecord['recipients']>(seedRfqs[0].recipients)
  const [rfqSelectedRecipientIds, setRfqSelectedRecipientIds] = useState<string[]>(() => seedRfqs[0].recipients.map((r) => r.id))
  const [rfqStep, setRfqStep] = useState(0)

  // Quotation API states
  const [freight, setFreight] = useState<number | null>(loadFreight)
  const [quoteTotalRes, setQuoteTotalRes] = useState<QuoteTotalResult | null>(null)
  const [quoteTotalLoading, setQuoteTotalLoading] = useState(false)
  const [quoteTotalError, setQuoteTotalError] = useState<string | null>(null)
  const [quoteTotalKey, setQuoteTotalKey] = useState(0)

  const [reviewReport, setReviewReport] = useState<QuoteReviewReport | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewMode, setReviewMode] = useState<'demo' | 'sample' | 'invalid'>('demo')

  // Decision & profile state
  const [savedDecision, setSavedDecision] = useState<SavedDecision | null>(loadSavedDecision)
  const [reason, setReason] = useState(() => loadSavedDecision()?.reason ?? '')
  const [decisionSaved, setDecisionSaved] = useState(() => Boolean(loadSavedDecision()))
  const [toast, setToast] = useState('')
  const [profile, setProfile] = useState<ProfileSettings>(loadProfile)

  // Load dashboard supplier pool summary counts from backend
  useEffect(() => {
    if (view !== 'dashboard') return
    Promise.all([
      fetchJson<{ total: number }>(`${API_BASE}/api/suppliers?source=public&limit=1`),
      fetchJson<{ total: number }>(`${API_BASE}/api/suppliers?source=simulated&limit=1`),
    ])
      .then(([pub, sim]) => setDirectoryCounts({ total: pub.total + sim.total, publicCount: pub.total, simCount: sim.total }))
      .catch(() => { /* dashboard remains usable if backend is offline */ })
  }, [view])

  // Sync new RFQ defaults only when not editing a saved RFQ
  useEffect(() => {
    if (!activeReq || editingRfqId || view === 'rfq-builder') return
    setRfqTitle(`${activeReq.product} — June 2026`)
    setRfqProduct(activeReq.product)
    setRfqSpec(activeReq.specification)
    setRfqQty(`${activeReq.quantity} ${activeReq.unit}`)
    setRfqDest(activeReq.destination)
    if (activeReq.currency) setRfqCurrency(activeReq.currency)
  }, [activeReq?.id, editingRfqId, view])

  // Reset discovery pagination/selection when switching requirement
  useEffect(() => { setOffset(0); setGradeMatch(''); setSelected(new Map()); setExpanded(null) }, [activeReq?.id])

  // Debounce supplier search box -> query
  useEffect(() => { const t = window.setTimeout(() => { setQuery(searchInput.trim()); setOffset(0) }, 300); return () => clearTimeout(t) }, [searchInput])

  // Fetch paginated suppliers from backend (ranking by product+grade and filtering before pagination)
  useEffect(() => {
    if (view !== 'discovery' || !activeReq) return
    const params = new URLSearchParams({
      q: query,
      offset: String(offset),
      limit: String(PAGE_SIZE),
      product: productKeyword(activeReq.product),
    })
    if (grade) params.set('grade', grade)
    if (gradeMatch && grade) params.set('match', gradeMatch)
    if (sourceFilter) params.set('source', sourceFilter)
    if (countryFilter) params.set('country', countryFilter)

    const controller = new AbortController()
    setLoading(true); setError(null)
    fetchJson<{ total: number; suppliers: unknown[] }>(`${API_BASE}/api/suppliers?${params}`, { signal: controller.signal })
      .then((data) => { setSuppliers((data.suppliers ?? []).map(normalizeSupplier)); setTotal(Number(data.total ?? 0)); setLoading(false) })
      .catch((err) => { if (err.name === 'AbortError') return; setSuppliers([]); setTotal(0); setError(err.message || 'Request failed'); setLoading(false) })
    return () => controller.abort()
  }, [view, activeReq?.id, query, gradeMatch, sourceFilter, countryFilter, offset, reloadKey])

  // Fetch reference catalog items from backend
  useEffect(() => {
    if (view !== 'discovery' || !activeReq) return
    const q = catalogQuery.trim()
    if (!q) { setCatalogItems([]); setCatalogError(null); setCatalogLoading(false); return }
    const controller = new AbortController()
    setCatalogLoading(true); setCatalogError(null)
    fetchJson<{ items: CatalogItem[] }>(`${API_BASE}/api/catalog?${new URLSearchParams({ q })}`, { signal: controller.signal })
      .then((data) => { setCatalogItems(data.items ?? []); setCatalogLoading(false) })
      .catch((err) => { if (err.name === 'AbortError') return; setCatalogItems([]); setCatalogError(err.message || 'Catalog request failed'); setCatalogLoading(false) })
    return () => controller.abort()
  }, [view, activeReq?.id, catalogQuery, catalogKey])

  const selectedList = useMemo(() => Array.from(selected.values()), [selected])

  // Fetch supplier comparison from backend
  useEffect(() => {
    if (view !== 'comparison' || !canCompare(selectedList.length)) return
    const params = new URLSearchParams()
    selectedList.forEach((s) => params.append('id', s.id))
    setCompareLoading(true); setCompareError(null)
    fetchJson<{ suppliers: unknown[] }>(`${API_BASE}/api/compare?${params}`)
      .then((data) => { setCompared((data.suppliers ?? []).map(normalizeSupplier)); setCompareLoading(false) })
      .catch((err) => { setCompared([]); setCompareError(err.message || 'Request failed'); setCompareLoading(false) })
  }, [view, selectedList, compareKey])

  // Calculate Atlas quote total via POST /api/quotes/total
  useEffect(() => {
    if (view !== 'quotes') return
    const payload = { quantity: '100', unit_price: '100', freight: freight === null || Number.isNaN(freight) || freight < 0 ? null : String(freight), tax: '0', other_costs: '0' }
    const controller = new AbortController()
    setQuoteTotalLoading(true); setQuoteTotalError(null)
    fetchJson<QuoteTotalResult>(`${API_BASE}/api/quotes/total`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal,
    })
      .then((data) => { setQuoteTotalRes(data); setQuoteTotalLoading(false) })
      .catch((err) => { if (err.name === 'AbortError') return; setQuoteTotalRes(null); setQuoteTotalError(err.message || 'Total calculation failed'); setQuoteTotalLoading(false) })
    return () => controller.abort()
  }, [view, freight, quoteTotalKey])

  const loadDemoReview = () => {
    setReviewMode('demo'); setReviewLoading(true); setReviewError(null)
    fetchJson<QuoteReviewReport>(`${API_BASE}/api/quotes/demo`)
      .then((data) => { setReviewReport(data); setReviewLoading(false) })
      .catch((err) => { setReviewReport(null); setReviewError(err.message || 'Failed to load quotation evaluation'); setReviewLoading(false) })
  }

  const runBundleReview = (invalid: boolean) => {
    setReviewMode(invalid ? 'invalid' : 'sample'); setReviewLoading(true); setReviewError(null)
    const payload = invalid ? { schema_version: '1.0', sources: [{ id: 'bad', data_kind: 'synthetic' }] } : buildValidReviewFixture()
    fetchJson<QuoteReviewReport>(`${API_BASE}/api/quotes/review`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
      .then((data) => { setReviewReport(data); setReviewLoading(false) })
      .catch((err) => { setReviewReport(null); setReviewError(err.message || 'Validation failed'); setReviewLoading(false) })
  }

  useEffect(() => { if (view === 'quotes' && !reviewReport && !reviewError && !reviewLoading) loadDemoReview() }, [view])

  const atlasTotal = quoteTotalRes?.total !== null && quoteTotalRes?.total !== undefined ? Number(quoteTotalRes.total) : null
  const novaTotal = 10800

  const toggleSelect = (s: Supplier) => setSelected((current) => {
    const next = new Map(current)
    if (next.has(s.id)) next.delete(s.id)
    else if (next.size < 5) next.set(s.id, s)
    return next
  })

  useEffect(() => { try { localStorage.setItem('procureai-requirements', JSON.stringify(requirements)) } catch { /* preview */ } }, [requirements])
  useEffect(() => { try { localStorage.setItem('procureai-selected-req-id', selectedReqId ?? '__NONE__') } catch { /* preview */ } }, [selectedReqId])
  useEffect(() => { try { localStorage.setItem('procureai-rfqs', JSON.stringify(rfqs)) } catch { /* preview */ } }, [rfqs])
  useEffect(() => { try { localStorage.setItem('procureai-quote-freight', freight === null ? 'null' : String(freight)) } catch { /* preview */ } }, [freight])
  useEffect(() => { try { localStorage.setItem('procureai-profile', JSON.stringify(profile)) } catch { /* preview */ } }, [profile])
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])

  const nav = [['dashboard', 'home', 'Command center'], ['requirements', 'file', 'Requirements'], ['discovery', 'search', 'Supplier discovery'], ['rfqs', 'chart', 'RFQs & quotes']] as const
  const title = nav.find((item) => item[0] === view)?.[2] || ({ requirement: editingReq ? `Edit ${editingReq.id}` : 'New requirement', comparison: 'Supplier comparison', 'rfq-builder': editingRfqId ? `Edit ${editingRfqId}` : 'RFQ builder', quotes: 'Quote evaluation', decision: 'Decision summary', profile: 'Profile & organization' } as Record<string, string>)[view]

  const openRequirement = (id: string) => { setSelectedReqId(id); setView('discovery') }
  const openRequirementEditor = (req: Requirement | null) => { setEditingReqId(req?.id ?? null); setView('requirement') }

  const addRequirementFromForm = (form: HTMLFormElement, status: 'Draft' | 'Sourcing') => {
    const data = new FormData(form)
    const { list, saved } = upsertRequirement(
      requirements,
      {
        product: String(data.get('product') || 'Untitled product').trim(),
        specification: String(data.get('specification') || '').trim(),
        quantity: Math.max(1, Number(data.get('quantity') || 1)),
        unit: String(data.get('unit') || 'units'),
        destination: String(data.get('destination') || '').trim(),
        deliveryDate: String(data.get('deliveryDate') || '').trim() || undefined,
        currency: String(data.get('currency') || 'INR'),
        maxUnitPrice: String(data.get('maxUnitPrice') || '').trim() || undefined,
        status,
      },
      editingReqId
    )
    const wasEdit = Boolean(editingReqId && requirements.some((r) => r.id === editingReqId))
    setRequirements(list)
    setSelectedReqId(saved.id)
    setEditingReqId(saved.id)
    if (status === 'Draft') {
      setToast(`${saved.id} ${wasEdit ? 'updated' : 'saved as draft'} on this device`)
      setView('requirements')
    } else {
      setToast(`${saved.id} ${wasEdit ? 'updated' : 'saved'} on this device`)
      openRequirement(saved.id)
    }
  }

  const saveRequirement = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    addRequirementFromForm(event.currentTarget, 'Sourcing')
  }

  const startNewRfq = () => {
    const candidates = selectedList.length > 0
      ? selectedList.map((s) => ({ id: s.id, name: s.name, country: s.country, sourceLabel: s.sourceLabel }))
      : seedRfqs[0].recipients
    setEditingRfqId(null)
    setRfqTitle(`${activeReq?.product || 'Industrial bearings'} — June 2026`)
    setRfqDeadline('2026-06-12')
    setRfqProduct(activeReq?.product || 'Industrial bearings')
    setRfqSpec(activeReq?.specification || 'Deep groove · Grade 100Cr6')
    setRfqQty(`${activeReq?.quantity ?? 100} ${activeReq?.unit || 'units'}`)
    setRfqDest(activeReq?.destination || 'Mumbai, India')
    setRfqCurrency(activeReq?.currency || 'INR')
    setRfqSubPolicy('No substitutions without approval')
    setRfqFreightNotes('Quote freight separately or clearly state that freight is included.')
    setRfqCandidateRecipients(candidates)
    setRfqSelectedRecipientIds(candidates.map((c) => c.id))
    setRfqStep(0)
    setView('rfq-builder')
  }

  const openRfqEditor = (rec: RfqRecord) => {
    setEditingRfqId(rec.id)
    setRfqTitle(rec.title)
    setRfqDeadline(rec.deadline)
    setRfqProduct(rec.product)
    setRfqSpec(rec.specification)
    setRfqQty(`${rec.quantity} ${rec.unit}`)
    setRfqDest(rec.destination)
    setRfqCurrency(rec.currency)
    setRfqSubPolicy(rec.subPolicy)
    setRfqFreightNotes(rec.freightNotes)
    setRfqCandidateRecipients(rec.recipients)
    setRfqSelectedRecipientIds(rec.recipients.map((c) => c.id))
    setRfqStep(0)
    setView('rfq-builder')
  }

  const rfqRecipients = useMemo(
    () => rfqCandidateRecipients.filter((r) => rfqSelectedRecipientIds.includes(r.id)),
    [rfqCandidateRecipients, rfqSelectedRecipientIds]
  )

  const previewRfqId = useMemo(
    () => editingRfqId ?? nextSequentialId('RFQ-', 2048, rfqs.map((r) => r.id)),
    [editingRfqId, rfqs]
  )

  const saveRfqRecord = (status: 'Draft' | 'Prepared') => {
    const existingRfq = editingRfqId ? rfqs.find((r) => r.id === editingRfqId) : undefined
    const parsedQty = parseQuantityUnit(rfqQty, existingRfq?.quantity ?? activeReq?.quantity ?? 100, existingRfq?.unit ?? activeReq?.unit ?? 'units')
    const rec: RfqRecord = {
      id: existingRfq ? existingRfq.id : previewRfqId,
      title: rfqTitle.trim() || `${rfqProduct} RFQ`,
      requirementId: existingRfq?.requirementId || activeReq?.id || 'REQ-1028',
      product: rfqProduct.trim() || 'Industrial bearings',
      specification: rfqSpec.trim(),
      quantity: parsedQty.quantity,
      unit: parsedQty.unit,
      destination: rfqDest.trim(),
      deadline: rfqDeadline,
      currency: rfqCurrency,
      subPolicy: rfqSubPolicy,
      freightNotes: rfqFreightNotes,
      recipients: rfqRecipients,
      status,
      updated: 'Just now',
      sourceLabel: 'Simulated',
    }
    setRfqs((current) => upsertRecord(current, rec))
    setEditingRfqId(rec.id)
    setToast(`${rec.id} ${existingRfq ? 'updated' : status === 'Draft' ? 'saved as draft' : 'prepared'} on this device`)
    if (status === 'Prepared') setView('rfqs')
  }

  const downloadRfqPreview = () => {
    const payload = {
      rfq_id: previewRfqId,
      source_label: 'Simulated',
      provenance_note: 'Generated locally in ProcureAI prototype; not transmitted to suppliers.',
      requirement_id: editingRfqId ? (rfqs.find((r) => r.id === editingRfqId)?.requirementId || 'REQ-1028') : (activeReq?.id || 'REQ-1028'),
      title: rfqTitle,
      product: rfqProduct,
      specification: rfqSpec,
      quantity: rfqQty,
      destination: rfqDest,
      deadline: rfqDeadline,
      currency: rfqCurrency,
      substitution_policy: rfqSubPolicy,
      freight_instructions: rfqFreightNotes,
      recipients: rfqRecipients,
    }
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href; a.download = `${payload.rfq_id}.json`; a.click()
      URL.revokeObjectURL(href)
    } catch { /* fallback to toast */ }
    setToast('RFQ export package downloaded')
  }

  const recordDecision = () => {
    if (!reason.trim()) { setToast('Add a reason before recording the selection'); return }
    setDecisionSaved(true)
    const atlasWins = atlasTotal !== null && atlasTotal < novaTotal
    const chosen = atlasWins ? 'Atlas Industrial' : 'Nova Supply Co.'
    const quoteRevision = atlasWins ? 'A-448 · Rev 2' : 'N-127 · Rev 1'
    const totalPayable = atlasWins && atlasTotal !== null ? `₹${atlasTotal.toLocaleString('en-IN')}` : '₹10,800'
    const nextDecision: SavedDecision = {
      requirementId: activeReq?.id || 'REQ-1028',
      rfqId: latestRfq.id,
      supplier: chosen,
      quoteRevision,
      totalPayable,
      atlasTotal,
      novaTotal,
      freight,
      reason: reason.trim(),
      sourceLabel: 'Simulated',
      date: new Date().toISOString(),
    }
    setSavedDecision(nextDecision)
    if (activeReq) {
      setRequirements((current) => current.map((r) => (r.id === activeReq.id ? { ...r, status: 'Decision recorded', updated: 'Just now' } : r)))
    }
    try { localStorage.setItem('procureai-decision', JSON.stringify(nextDecision)) } catch { /* preview */ }
    setToast('Decision recorded on this device'); setView('decision')
  }

  const filteredRequirements = useMemo(() => {
    const q = reqQuery.trim().toLowerCase()
    return requirements.filter((r) => {
      if (reqStatus !== 'All' && r.status !== reqStatus) return false
      if (q && !`${r.id} ${r.product} ${r.specification}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [requirements, reqQuery, reqStatus])

  const pageEnd = Math.min(offset + suppliers.length, total)
  const latestRfq = rfqs[0] ?? seedRfqs[0]

  return <div className="ws">
    {toast && <div className="ws-toast" role="status"><Glyph name="check" />{toast}</div>}
    <aside className="ws-sidebar">
      <button className="ws-brand" onClick={close} aria-label="Back to ProcureAI website"><Logo /></button>
      <nav aria-label="Workspace navigation">{nav.map(([id, icon, label]) => <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}><Glyph name={icon} /><span>{label}</span></button>)}</nav>
      <div className="ws-side-bottom"><button className={view === 'profile' ? 'active' : ''} onClick={() => setView('profile')}><Glyph name="user" /><span>Profile & settings</span></button><div><i>{profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'AM'}</i><span><b>{profile.name}</b><small>Workspace · Local</small></span></div></div>
    </aside>
    <main className="ws-main">
      <header className="ws-top"><div><span>WORKSPACE / {title?.toUpperCase()}</span><b>{title}</b></div><div><button aria-label="Search suppliers" onClick={() => setView('discovery')}><Glyph name="search" /></button><button onClick={close}>Exit workspace</button></div></header>

      {view === 'dashboard' && <div className="ws-content">
        <section className="ws-welcome"><div><span>PROCUREMENT OVERVIEW</span><h1>Good morning, {profile.name.split(' ')[0] || 'Alex'}.<br />Let’s move sourcing forward.</h1><p>Everything awaiting your attention, in one connected workspace.</p></div><button className="ws-primary" onClick={() => openRequirementEditor(null)}>Create requirement <Glyph name="arrow" /></button></section>
        <div className="ws-metrics">{[
          [String(requirements.length), 'Active requirements', 'Saved on this device'],
          [directoryCounts ? String(directoryCounts.total) : '361', 'Indexed suppliers', directoryCounts ? `${directoryCounts.publicCount} public · ${directoryCounts.simCount} simulated` : 'Public + Simulated'],
          [String(rfqs.length), 'Active RFQs', `${latestRfq.id} · Simulated`],
          ['₹22,300', 'Evaluated quotes', '2 quotes · Simulated'],
        ].map((item, index) => <button key={item[1]} onClick={() => setView(index === 1 ? 'discovery' : index === 2 ? 'rfqs' : index === 3 ? 'quotes' : 'requirements')}><i><Glyph name={index === 3 ? 'chart' : index === 1 ? 'search' : 'file'} /></i><span>{item[1]}</span><strong>{item[0]}</strong><small>{item[2]}</small></button>)}</div>
        <section className="ws-card"><div className="ws-card-head"><div><span>CONTINUE WORKING</span><h2>Recent procurement</h2></div><button onClick={() => setView('requirements')}>View all <Glyph name="arrow" /></button></div>
          {requirements.slice(0, 3).map((req, index) => <button className="ws-row" key={req.id} onClick={() => openRequirement(req.id)}><i>{index + 1}</i><span><small>{req.id}</small><b>{req.product}</b></span><em>{req.status}</em><time>{req.updated}</time><Glyph name="arrow" /></button>)}
        </section>
      </div>}

      {view === 'requirements' && <div className="ws-content">
        <PageHead eyebrow="PROCUREMENT WORKSPACE" title="Requirements" text="Open a requirement to discover matching public-source and simulated suppliers." action={<button className="ws-primary" onClick={() => openRequirementEditor(null)}>Create requirement <Glyph name="arrow" /></button>} />
        <div className="ws-toolbar">
          <label><Glyph name="search" /><input placeholder="Search by ID or product" value={reqQuery} onChange={(e) => setReqQuery(e.target.value)} /></label>
          <div>{(['All', 'Draft', 'Sourcing', 'Decision recorded'] as const).map((status) => <button key={status} className={reqStatus === status ? 'active' : ''} onClick={() => setReqStatus(status)}>{status}</button>)}</div>
        </div>
        <section className="ws-card ws-register"><div className="ws-table-labels"><span>REQUIREMENT</span><span>QUANTITY</span><span>DESTINATION</span><span>STATUS</span><span>UPDATED</span><span /></div>
          {filteredRequirements.length === 0 && <p style={{ padding: 24, fontSize: 11, color: '#7c869b' }}>No matching requirements found.</p>}
          {filteredRequirements.map((req) => <div className="ws-table-row" key={req.id} data-testid={`open-${req.id}`} onClick={() => openRequirement(req.id)} style={{ cursor: 'pointer' }}><span><small>{req.id}</small><b>{req.product}</b><em>{req.specification}</em></span><span>{req.quantity} {req.unit}</span><span>{req.destination}</span><span><i>{req.status}</i></span><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{req.updated}<button type="button" data-testid={`edit-${req.id}`} onClick={(e) => { e.stopPropagation(); openRequirementEditor(req) }} style={{ color: '#b9a8f7', fontSize: 9, textDecoration: 'underline' }}>Edit</button></span><Glyph name="arrow" /></div>)}
        </section>
      </div>}

      {view === 'requirement' && <div className="ws-content narrow">
        <PageHead eyebrow={editingReq ? `${editingReq.id} / EDIT` : 'REQUIREMENT / NEW'} title={editingReq ? `Edit ${editingReq.id}` : 'Create a requirement'} text="Define what you need. Include a material grade (e.g. “Grade 100Cr6”) to match supplier specifications." />
        <div className="ws-steps"><span className="active"><i>1</i> Requirement</span><span><i>2</i> Discover</span><span><i>3</i> Compare</span><span><i>4</i> RFQ</span></div>
        <form ref={formRef} key={editingReq?.id ?? 'new'} className="ws-form ws-card" onSubmit={saveRequirement}>
          <div className="ws-form-title"><div><span>01</span><h2>Product and specification</h2></div><p>Required fields are marked with an asterisk.</p></div>
          <label>Product or service *<input name="product" required defaultValue={editingReq?.product ?? 'Industrial bearings'} placeholder="What are you sourcing?" /></label>
          <label className="wide">Specification *<textarea name="specification" required defaultValue={editingReq?.specification ?? 'Deep groove · Grade 100Cr6'} rows={3} /></label>
          <label>Quantity *<input name="quantity" type="number" min="1" required defaultValue={String(editingReq?.quantity ?? 100)} /></label>
          <label>Purchasing unit *<select name="unit" defaultValue={editingReq?.unit ?? 'units'}><option>units</option><option>kilograms</option><option>boxes</option><option>litres</option></select></label>
          <label>Delivery destination *<input name="destination" required defaultValue={editingReq?.destination ?? 'Mumbai, India'} /></label>
          <label>Required delivery date<input name="deliveryDate" type="date" defaultValue={editingReq?.deliveryDate ?? '2026-06-30'} /></label>
          <label>Currency<select name="currency" defaultValue={editingReq?.currency ?? 'INR'}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label>
          <label>Maximum unit price<input name="maxUnitPrice" type="number" defaultValue={editingReq?.maxUnitPrice ?? ''} placeholder="Optional" /></label>
          <div className="ws-form-actions"><button type="button" onClick={() => formRef.current && addRequirementFromForm(formRef.current, 'Draft')}>Save draft</button><button className="ws-primary" type="submit">{editingReq ? 'Save and open discovery' : 'Save and start discovery'} <Glyph name="arrow" /></button></div>
        </form>
      </div>}

      {view === 'discovery' && <div className="ws-content">
        {!activeReq ? <SelectRequirement onOpen={() => setView('requirements')} /> : <>
          <PageHead
            eyebrow={`${activeReq.id} / SUPPLIER DISCOVERY`}
            title={loading ? 'Loading suppliers…' : error ? 'Suppliers unavailable' : `${total} supplier ${total === 1 ? 'match' : 'matches'}`}
            text={`Matched for ${activeReq.product} · ${activeReq.specification} · ${activeReq.quantity} ${activeReq.unit}.`}
            action={<button className="ws-primary" disabled={!canCompare(selectedList.length)} onClick={() => setView('comparison')}>{canCompare(selectedList.length) ? `Compare ${selectedList.length} suppliers` : `Select 2–5 to compare (${selectedList.length})`} <Glyph name="arrow" /></button>}
          />
          <div className="ws-requirement-strip" data-testid="requirement-strip">
            <span>
              <small>REQUIREMENT</small>
              <b data-testid="req-product">{activeReq.product}</b>
              <select
                aria-label="Switch saved requirement"
                data-testid="req-select"
                value={selectedReqId ?? ''}
                onChange={(e) => setSelectedReqId(e.target.value || null)}
                style={{ marginTop: 4, background: '#090c1b', border: '1px solid #252b41', borderRadius: 5, color: '#c6b6fb', fontSize: 9, padding: '3px 6px' }}
              >
                <option value="">-- Select a requirement --</option>
                {requirements.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.specification} ({r.quantity} {r.unit})</option>)}
              </select>
            </span>
            <span><small>SPECIFICATION</small><b data-testid="req-spec">{activeReq.specification}</b></span>
            <span><small>QUANTITY</small><b data-testid="req-qty">{activeReq.quantity} {activeReq.unit}</b></span>
            <button onClick={() => openRequirementEditor(activeReq)}>Edit</button>
          </div>
          <div className="ws-discovery-layout">
            <aside className="ws-filters"><span>FILTER RESULTS</span>
              <label>Search suppliers<input placeholder="Name, country, or evidence" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} /></label>
              <label>Data source
                <select aria-label="Filter by data source" value={sourceFilter} onChange={(e) => { setSourceFilter(e.target.value as typeof sourceFilter); setOffset(0) }}>
                  <option value="">All sources</option>
                  <option value="public">Public source</option>
                  <option value="simulated">Simulated</option>
                </select>
              </label>
              <label>Grade evidence
                <select value={gradeMatch} disabled={!grade} onChange={(e) => { setGradeMatch(e.target.value as typeof gradeMatch); setOffset(0) }}>
                  <option value="">All suppliers</option>
                  <option value="confirmed">{grade ? `${grade} confirmed` : 'Grade confirmed'}</option>
                  <option value="unconfirmed">Needs supplier confirmation</option>
                </select>
              </label>
              <label>Supplier country
                <select aria-label="Filter by country" value={countryFilter} onChange={(e) => { setCountryFilter(e.target.value); setOffset(0) }}>
                  <option value="">All countries</option>
                  {['India', 'Singapore', 'Germany', 'United Kingdom', 'Japan', 'Sweden', 'USA', 'China', 'South Korea', 'Mexico', 'Poland', 'Vietnam'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              {!grade && <small style={{ fontSize: 8, color: '#7c869b', marginTop: 6, display: 'block' }}>No grade found in this specification.</small>}
              <button onClick={() => { setSearchInput(''); setQuery(''); setGradeMatch(''); setSourceFilter(''); setCountryFilter(''); setOffset(0) }}>Clear all filters</button>
            </aside>
            <section>
              <div className="ws-results-count">
                <span>{!loading && !error && total > 0 ? <>Showing <b>{offset + 1}–{pageEnd}</b> of <b>{total}</b></> : <b>{loading ? '…' : total}</b>}</span>
                <span style={{ display: 'flex', gap: 8 }}>
                  <button disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} style={{ fontSize: 9, color: '#9b83eb' }}>Previous</button>
                  <button disabled={offset + PAGE_SIZE >= total || loading} onClick={() => setOffset(offset + PAGE_SIZE)} style={{ fontSize: 9, color: '#9b83eb' }}>Next</button>
                </span>
              </div>
              {error && <div className="ws-info" role="alert"><span><b>Could not load suppliers.</b> {error}</span><button className="ws-primary" onClick={() => setReloadKey((k) => k + 1)}>Retry</button></div>}
              {!error && !loading && suppliers.length === 0 && <div className="ws-info"><span><b>No suppliers match these filters.</b> Clear or adjust filters to see more.</span></div>}
              <div className="ws-supplier-grid">{!error && suppliers.map((supplier) => {
                const match = evaluateSupplier(supplier, activeReq)
                const isSelected = selected.has(supplier.id)
                const isSim = supplier.sourceType === 'simulated'
                return <article key={supplier.id} className={isSelected ? 'selected' : ''} data-testid={`supplier-${supplier.id}`}>
                  <div className="ws-supplier-top">
                    <i>{supplier.name[0]}</i>
                    <span style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <small>{supplier.id}</small>
                        <em style={sourceTag(isSim)}>{supplier.sourceLabel}</em>
                      </div>
                      <h2>{supplier.name}</h2>
                      <p>{displayValue(supplier.country)}{supplier.category ? ` · ${supplier.category}` : ''}</p>
                    </span>
                  </div>
                  <div className="ws-evidence">
                    <span><Glyph name="spark" /> EVIDENCE & TERMS</span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
                      {match.grade === 'confirmed' ? <span style={badge('#26d7ee')}>{grade} confirmed</span> : <span style={badge('#ebb436')}>{grade ? `${grade}: needs confirmation` : 'Grade: needs confirmation'}</span>}
                      {match.quantity === 'conflict' && <span style={badge('#eb3664')}>MOQ conflict (min {match.minOrder})</span>}
                      {match.quantity === 'ok' && <span style={badge('#4ed7b6')}>Meets MOQ ({match.minOrder})</span>}
                      {match.quantity === 'unknown' && <span style={badge('#8892b0')}>MOQ unavailable</span>}
                      {supplier.riskEstimate !== null && <span style={badge('#8892b0')}>{supplier.riskEstimate}% late risk</span>}
                    </div>
                    <p>{match.gradeEvidence ? `“${match.gradeEvidence.title}”` : supplier.evidence[0]?.title || 'No evidence title'}</p>
                    <small>Delivery estimate: <b>{displayValue(supplier.delivery)}</b>{supplier.unitPrice !== null ? <> · Indicative unit: <b>{supplier.currency || 'USD'} {supplier.unitPrice}</b></> : ''}</small>
                    {expanded === supplier.id && <div style={{ marginTop: 10, maxHeight: 240, overflow: 'auto', borderTop: '1px solid #1e2438', paddingTop: 8 }}>
                      <p style={{ margin: '0 0 8px', color: '#9ba4b7' }}>
                        <b>Provenance ({supplier.sourceLabel}):</b> {displayValue(supplier.sourceReference)}
                        {supplier.completedOrders !== null && ` · ${supplier.completedOrders} historical orders (${supplier.onTimeRate}% on-time). Simulated records are for evaluation and are not verified commercial offers.`}
                      </p>
                      {supplier.evidence.length === 0 && <p>No evidence records.</p>}
                      {supplier.evidence.map((e, i) => <div key={i} style={{ marginBottom: 8 }}>
                        <p style={{ margin: 0, color: e === match.gradeEvidence ? '#26d7ee' : '#cbd0dc' }}><b>{e.title || 'Untitled evidence'}</b>{e === match.gradeEvidence ? ' — supports grade match' : ''}</p>
                        <p style={{ margin: '4px 0 0' }}>{e.description ? e.description.slice(0, 400) + (e.description.length > 400 ? '…' : '') : 'No description provided.'}</p>
                      </div>)}
                    </div>}
                  </div>
                  <div className="ws-supplier-actions">
                    <button onClick={() => setExpanded(expanded === supplier.id ? null : supplier.id)}>{expanded === supplier.id ? 'Hide evidence' : 'View evidence'}</button>
                    <button className={isSelected ? 'selected' : ''} aria-pressed={isSelected} disabled={!isSelected && selected.size >= 5} onClick={() => toggleSelect(supplier)}>{isSelected ? 'Selected' : 'Select to compare'}</button>
                  </div>
                </article>
              })}</div>

              <div className="ws-info" style={{ marginTop: 16 }}>
                <Glyph name="spark" />
                <span>
                  <b>Source explanation:</b> “Public source” records are historical UK Contracts Finder notices (OGL v3.0); “Simulated” entries combine scenario profiles and synthetic benchmarks (<code>dataset/suppliers.csv</code>) and never represent verified commercial quotations.
                </span>
              </div>

              <section className="ws-card" style={{ marginTop: 18, padding: 20 }}>
                <div className="ws-card-head" style={{ marginBottom: 12 }}>
                  <div><span>CATALOG LOOKUP · PUBLIC + SIMULATED</span><h2>Product catalog reference</h2></div>
                  <small style={{ fontSize: 8, color: '#7c869b' }}>Reference items from CATMAT public catalog and synthetic catalog</small>
                </div>
                <form onSubmit={(e) => { e.preventDefault(); setCatalogQuery(catalogInput) }} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input value={catalogInput} onChange={(e) => setCatalogInput(e.target.value)} placeholder="Search code or item (e.g. bearing, aluminium, office chair, 207085)" style={{ flex: 1, minHeight: 38, border: '1px solid #252b41', borderRadius: 7, background: '#090c1b', padding: '0 10px', fontSize: 10 }} />
                  <button className="ws-primary" type="submit">Search catalog</button>
                  <button type="button" onClick={() => { setCatalogInput(''); setCatalogQuery('') }} style={{ minHeight: 38, padding: '0 12px', border: '1px solid #2b3147', borderRadius: 7, color: '#929caf', fontSize: 9 }}>Clear</button>
                </form>
                {catalogLoading && <p style={{ fontSize: 10, color: '#7c869b' }}>Searching catalog…</p>}
                {catalogError && <div className="ws-info" role="alert"><span><b>Catalog search failed.</b> {catalogError}</span><button className="ws-primary" onClick={() => setCatalogKey((k) => k + 1)}>Retry</button></div>}
                {!catalogLoading && !catalogError && catalogQuery.trim() && catalogItems.length === 0 && <div className="ws-info"><span><b>No catalog entries matched “{catalogQuery}”.</b> Try bearing, steel, office chair, or 207085.</span></div>}
                {!catalogLoading && !catalogError && catalogItems.length > 0 && <div style={{ display: 'grid', gap: 8 }}>
                  {catalogItems.slice(0, 6).map((item) => {
                    const sr = item.record?.source_record ?? {}
                    const label = item.record?.english_title || String(sr.nomePdm || 'Catalog item')
                    const desc = item.record?.english_description || String(sr.descricaoItem || 'No description')
                    const tag = item.record?.source_label || (item.code.startsWith('SIM-') ? 'Simulated' : 'Public source')
                    return <div key={item.code} style={{ padding: 12, border: '1px solid #1e2438', borderRadius: 8, background: '#070a17' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 9, color: '#8d78d8' }}>
                        <b>#{item.code} · {label}</b>
                        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><em style={sourceTag(tag === 'Simulated')}>{tag}</em><span>Score: {item.score.toFixed(2)}</span></span>
                      </div>
                      <p style={{ fontSize: 9, color: '#a1a9b9', margin: '6px 0 0' }}>{desc.slice(0, 200)}{desc.length > 200 ? '…' : ''}</p>
                    </div>
                  })}
                </div>}
              </section>
            </section>
          </div>
        </>}
      </div>}

      {view === 'comparison' && <div className="ws-content">
        {!activeReq ? <SelectRequirement onOpen={() => setView('requirements')} /> : <>
          <PageHead
            eyebrow={`${activeReq.id} / COMPARISON`}
            title="Supplier comparison"
            text={`Side-by-side records for ${activeReq.product} · ${activeReq.specification} · ${activeReq.quantity} ${activeReq.unit}.`}
            action={<div className="ws-head-actions"><button onClick={() => setView('discovery')}>Back to discovery</button><button className="ws-primary" onClick={startNewRfq}>Prepare RFQ <Glyph name="arrow" /></button></div>}
          />
          {!canCompare(selectedList.length) && <div className="ws-info"><span><b>Select 2–5 suppliers to compare.</b> {selectedList.length} selected.</span></div>}
          {compareLoading && <div className="ws-info"><span>Loading comparison…</span></div>}
          {compareError && <div className="ws-info" role="alert"><span><b>Comparison failed.</b> {compareError}</span><button className="ws-primary" onClick={() => setCompareKey((k) => k + 1)}>Retry</button></div>}
          {!compareLoading && !compareError && canCompare(selectedList.length) && compared.length > 0 && <section className="ws-card ws-compare">
            {(() => {
              const cols = { gridTemplateColumns: `1.2fr repeat(${compared.length}, 1fr)` }
              const rows: [string, (s: Supplier) => string][] = [
                ['Data source', (s) => s.sourceLabel],
                ['Country', (s) => displayValue(s.country)],
                ['Delivery estimate', (s) => displayValue(s.delivery)],
                ['Matched specification', (s) => { const m = evaluateSupplier(s, activeReq); return m.gradeEvidence ? `${grade} — “${m.gradeEvidence.title}”` : 'Unavailable (needs supplier confirmation)' }],
                ['Minimum order', (s) => s.minOrder === null ? 'Unavailable' : `${s.minOrder} — ${activeReq.quantity < s.minOrder ? 'conflicts with' : 'fits'} ${activeReq.quantity} ${activeReq.unit}`],
                ['Delivery risk (smoothed)', (s) => s.riskEstimate === null ? 'Unavailable' : `${s.riskEstimate}% late risk (${s.completedOrders ?? 0} orders)`],
                ['Indicative unit price', (s) => s.unitPrice === null ? 'Unavailable' : `${s.currency || 'USD'} ${s.unitPrice}`],
                ['Evidence records', (s) => String(s.evidence.length)],
              ]
              return <>
                <div className="ws-compare-row head" style={cols}><b>Evaluation criteria</b>{compared.map((s) => <div key={s.id}><i>{s.name[0]}</i><span><b>{s.name}</b><small>{s.id} · {s.sourceLabel}</small></span></div>)}</div>
                {rows.map(([label, get]) => <div className="ws-compare-row" key={label} style={cols}><b>{label}</b>{compared.map((s) => <span key={s.id} data-testid={`cmp-${label}-${s.id}`}>{get(s)}</span>)}</div>)}
              </>
            })()}
          </section>}
          <div className="ws-info"><Glyph name="spark" /><span><b>Missing fields render as “Unavailable”.</b> Public-source records omit unpublished prices/MOQ; simulated records contain synthetic benchmark figures for workflow evaluation.</span></div>
        </>}
      </div>}

      {view === 'rfqs' && <div className="ws-content">
        <PageHead eyebrow="RFQS & QUOTES" title="Sourcing events" text="Track prepared RFQs and transition supplier responses into quotation review." action={<div className="ws-head-actions"><button onClick={startNewRfq}>Create RFQ</button><button className="ws-primary" onClick={() => setView('quotes')}>Review quotes <Glyph name="arrow" /></button></div>} />
        <section className="ws-rfq-summary">
          <div><span>{latestRfq.id} · {latestRfq.sourceLabel}</span><h2>{latestRfq.product}</h2><p>Linked to {latestRfq.requirementId} · {latestRfq.status} ({latestRfq.updated})</p></div>
          <i>{latestRfq.recipients.length} {latestRfq.recipients.length === 1 ? 'RECIPIENT' : 'RECIPIENTS'}</i>
        </section>
        <div className="ws-metrics compact">{[[String(rfqs.length), 'Total RFQs'], [String(latestRfq.recipients.length), 'Latest recipients'], [String(latestRfq.quantity), `Quantity (${latestRfq.unit})`], [latestRfq.deadline, 'Quote deadline']].map((item) => <div key={item[1]}><span>{item[1]}</span><strong>{item[0]}</strong></div>)}</div>
        <section className="ws-card ws-register"><div className="ws-table-labels rfq"><span>RFQ / REQUIREMENT</span><span>STATUS</span><span>RECIPIENTS</span><span>SOURCE</span><span>ACTION</span></div>
          {rfqs.map((r) => <div className="ws-table-row rfq" key={r.id}>
            <span><small>{r.id} · {r.requirementId}</small><b>{r.title}</b></span>
            <span><i>{r.status}</i></span>
            <span>{r.recipients.length} suppliers</span>
            <span>{r.sourceLabel}</span>
            <span style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
              <button type="button" data-testid={`edit-${r.id}`} onClick={() => openRfqEditor(r)} style={{ minHeight: 34, padding: '0 10px', border: '1px solid #393054', borderRadius: 6, color: '#b39df5', fontSize: 8 }}>Edit</button>
              <button type="button" onClick={() => setView('quotes')} style={{ minHeight: 34, padding: '0 10px', border: '1px solid #393054', borderRadius: 6, color: '#b39df5', fontSize: 8 }}>View quote</button>
            </span>
          </div>)}
        </section>
      </div>}

      {view === 'rfq-builder' && <div className="ws-content narrow">
        <PageHead eyebrow={`${editingRfqId ?? (activeReq?.id || 'REQ-1028')} / ${editingRfqId ? 'EDIT RFQ' : 'NEW RFQ'}`} title={editingRfqId ? `Edit ${editingRfqId}` : 'Build request for quotation'} text="Prepare specifications, recipients, and commercial instructions." />
        <div className="ws-steps rfq-steps">{['RFQ details', 'Recipients', 'Preview'].map((label, index) => <button key={label} className={rfqStep === index ? 'active' : ''} onClick={() => setRfqStep(index)}><i>{index < rfqStep ? <Glyph name="check" /> : index + 1}</i>{label}</button>)}</div>
        {rfqStep === 0 && <section className="ws-card ws-builder">
          <div className="ws-builder-head"><span>01</span><div><h2>Requirement and commercial terms</h2><p>Fields initialize from the active requirement and save locally.</p></div></div>
          <div className="ws-form builder-form">
            <label>RFQ title<input value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} /></label>
            <label>Quote deadline<input type="date" value={rfqDeadline} onChange={(e) => setRfqDeadline(e.target.value)} /></label>
            <label>Product<input value={rfqProduct} onChange={(e) => setRfqProduct(e.target.value)} /></label>
            <label>Grade / specification<input value={rfqSpec} onChange={(e) => setRfqSpec(e.target.value)} /></label>
            <label>Quantity<input value={rfqQty} onChange={(e) => setRfqQty(e.target.value)} /></label>
            <label>Delivery destination<input value={rfqDest} onChange={(e) => setRfqDest(e.target.value)} /></label>
            <label>Currency<select value={rfqCurrency} onChange={(e) => setRfqCurrency(e.target.value)}><option>INR</option><option>USD</option><option>EUR</option></select></label>
            <label>Substitution policy<select value={rfqSubPolicy} onChange={(e) => setRfqSubPolicy(e.target.value)}><option>No substitutions without approval</option><option>Equivalent products accepted</option></select></label>
            <label className="wide">Freight instructions<textarea rows={3} value={rfqFreightNotes} onChange={(e) => setRfqFreightNotes(e.target.value)} /></label>
          </div>
          <div className="ws-builder-actions"><button type="button" onClick={() => saveRfqRecord('Draft')}>Save draft</button><button className="ws-primary" onClick={() => setRfqStep(1)}>Continue to recipients <Glyph name="arrow" /></button></div>
        </section>}
        {rfqStep === 1 && <section className="ws-card ws-builder">
          <div className="ws-builder-head"><span>02</span><div><h2>Review recipients</h2><p>Includes selected suppliers from Discovery (or scenario recipients if none selected).</p></div></div>
          <div className="ws-recipient-list">
            {rfqCandidateRecipients.map((supplier) => {
              const checked = rfqSelectedRecipientIds.includes(supplier.id)
              return <label key={supplier.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setRfqSelectedRecipientIds((prev) => (prev.includes(supplier.id) ? prev.filter((id) => id !== supplier.id) : [...prev, supplier.id]))}
                />
                <i>{supplier.name[0]}</i>
                <span><b>{supplier.name}</b><small>{displayValue(supplier.country)} · {supplier.id} · {supplier.sourceLabel}</small></span>
                <em><Glyph name="check" /> {checked ? 'Selected' : 'Excluded'}</em>
              </label>
            })}
          </div>
          <div className="ws-builder-actions"><button type="button" onClick={() => saveRfqRecord('Draft')}>Save draft</button><button onClick={() => setRfqStep(0)}>Back to details</button><button className="ws-primary" onClick={() => setRfqStep(2)}>Review RFQ <Glyph name="arrow" /></button></div>
        </section>}
        {rfqStep === 2 && <section className="ws-rfq-preview">
          <div className="ws-preview-toolbar"><span><b>{previewRfqId}</b> · DOCUMENT PREVIEW</span><button type="button" onClick={downloadRfqPreview}>Download preview</button></div>
          <article>
            <div className="preview-brand"><Logo /><span>REQUEST FOR QUOTATION (SIMULATED)<br /><b>{previewRfqId}</b></span></div>
            <h1>{rfqProduct}</h1>
            <p>Please provide a formal quotation for the goods and commercial terms below.</p>
            <div className="preview-meta"><span><small>QUOTE DEADLINE</small><b>{rfqDeadline}</b></span><span><small>DELIVERY LOCATION</small><b>{rfqDest}</b></span><span><small>CURRENCY</small><b>{rfqCurrency}</b></span></div>
            <table><thead><tr><th>Item</th><th>Specification</th><th>Quantity</th></tr></thead><tbody><tr><td>{rfqProduct}</td><td>{rfqSpec}</td><td>{rfqQty}</td></tr></tbody></table>
            <h2>Commercial instructions</h2><p>{rfqFreightNotes} {rfqSubPolicy}.</p>
          </article>
          <div className="ws-builder-actions"><button type="button" onClick={() => saveRfqRecord('Draft')}>Save draft</button><button onClick={() => setRfqStep(1)}>Back to recipients</button><button className="ws-primary" onClick={() => saveRfqRecord('Prepared')}>{editingRfqId ? 'Update RFQ' : 'Prepare RFQ'} <Glyph name="arrow" /></button></div>
        </section>}
      </div>}

      {view === 'quotes' && <div className="ws-content">
        <PageHead eyebrow={`${latestRfq.id} / EVALUATION · SIMULATED SCENARIO + BACKEND TOTAL ENGINE`} title="Quote comparison" text="Normalize total payable amounts via POST /api/quotes/total alongside delivery risk and bundle validation." action={<div className="ws-head-actions">{savedDecision && <button type="button" onClick={() => setView('decision')}>View saved decision</button>}<button className="ws-primary" onClick={recordDecision}>{savedDecision ? 'Update selection' : 'Record selection'} <Glyph name="arrow" /></button></div>} />
        {quoteTotalError && <div className="ws-info" role="alert" style={{ marginBottom: 14 }}><span><b>Total calculation failed (/api/quotes/total).</b> {quoteTotalError}</span><button className="ws-primary" onClick={() => setQuoteTotalKey((k) => k + 1)}>Retry</button></div>}
        <div className="ws-quote-layout"><section className="ws-card ws-quote-table">
          <div className="ws-quote-row head"><b>Cost & risk evaluation</b><span><b>Atlas Industrial</b><small>Quote A-448 · Simulated</small></span><span><b>Nova Supply Co.</b><small>Quote N-127 · Simulated</small></span></div>
          <div className="ws-quote-row"><b>Quantity</b><span>100 units</span><span>100 units</span></div>
          <div className="ws-quote-row"><b>Unit price</b><span>₹100</span><span>₹108</span></div>
          <div className="ws-quote-row"><b>Goods amount</b><span>{quoteTotalRes ? `₹${Number(quoteTotalRes.subtotal).toLocaleString('en-IN')}` : quoteTotalLoading ? 'Calculating…' : 'Unavailable'}</span><span>₹10,800</span></div>
          <div className="ws-quote-row freight"><b>Freight</b><span><input aria-label="Atlas freight charge" type="number" min="0" value={freight ?? ''} placeholder="Unknown" onChange={(e) => setFreight(e.target.value === '' ? null : Number(e.target.value))} /><button onClick={() => setFreight(null)}>Set unknown</button></span><span>Included</span></div>
          <div className="ws-quote-row total"><b>Total payable</b><span className={atlasTotal !== null && atlasTotal < novaTotal ? 'best' : ''}>{quoteTotalLoading ? 'Calculating…' : quoteTotalError ? 'Error' : atlasTotal === null ? 'Unresolved' : `₹${atlasTotal.toLocaleString('en-IN')}`}<small>{quoteTotalRes?.missing.length ? `Missing: ${quoteTotalRes.missing.join(', ')}` : atlasTotal !== null && atlasTotal < novaTotal ? 'Lowest comparable total' : ''}</small></span><span className={atlasTotal === null || novaTotal < atlasTotal ? 'best' : ''}>₹10,800<small>{atlasTotal === null ? 'Only resolved total' : novaTotal < atlasTotal ? 'Lowest comparable total' : ''}</small></span></div>
          <div className="ws-quote-row"><b>Promised delivery</b><span>12 days</span><span>9 days</span></div>
          <div className="ws-quote-row"><b>Delivery risk (smoothed)</b><span>8.1% late risk · 184 orders (Simulated)</span><span>5.2% late risk · 310 orders (Simulated)</span></div>
        </section>
        <aside className="ws-decision-box"><span>DECISION REVIEW · SIMULATED</span><h2>{atlasTotal !== null && atlasTotal < novaTotal ? 'Atlas Industrial' : 'Nova Supply Co.'}</h2><p>{quoteTotalError ? 'Cannot rank until /api/quotes/total succeeds.' : atlasTotal === null ? 'Atlas is excluded from cost ranking until freight is known.' : atlasTotal < novaTotal ? `Atlas is ₹${(novaTotal - atlasTotal).toLocaleString('en-IN')} lower.` : `Nova is ₹${(atlasTotal - novaTotal).toLocaleString('en-IN')} lower and delivers faster.`}</p><label>Reason for selection *<textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the cost, delivery, or risk trade-off..." rows={5} /></label><button className="ws-primary" onClick={recordDecision}>Record selection</button></aside>
        </div>

        <section className="ws-card" style={{ marginTop: 22, padding: 20 }}>
          <div className="ws-card-head" style={{ marginBottom: 14 }}>
            <div><span>QUOTATION VALIDATION ENGINE · /api/quotes/demo & /api/quotes/review</span><h2>Bundle eligibility & provenance review</h2></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={loadDemoReview} style={{ minHeight: 36, padding: '0 12px', border: '1px solid #2d3349', borderRadius: 6, color: '#cbd0dc', fontSize: 9 }}>Load simulated scenario</button>
              <button type="button" className="ws-primary" onClick={() => runBundleReview(false)}>Review sample bundle (/api/quotes/review)</button>
              <button type="button" onClick={() => runBundleReview(true)} style={{ minHeight: 36, padding: '0 12px', border: '1px solid #593654', borderRadius: 6, color: '#f39bb5', fontSize: 9 }}>Test invalid bundle (400)</button>
            </div>
          </div>
          {reviewLoading && <p style={{ fontSize: 10, color: '#7c869b' }}>Running backend quotation evaluation…</p>}
          {reviewError && <div className="ws-info" role="alert"><span><b>Validation error ({reviewMode}):</b> {reviewError}</span><button className="ws-primary" onClick={loadDemoReview}>Retry</button></div>}
          {!reviewLoading && !reviewError && reviewReport && <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <span style={badge(reviewReport.status === 'SYNTHETIC_DEMONSTRATION' ? '#b9a8f7' : '#26d7ee')}>{reviewReport.status}</span>
              <span style={badge('#8892b0')}>Provenance: {reviewReport.provenance_status}</span>
              <span style={badge('#4ed7b6')}>Eligible quotes: {reviewReport.eligible_quotes}</span>
              <span style={badge('#eb3664')}>Purchase authorized: {String(reviewReport.purchase_authorized)}</span>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {reviewReport.quotes.map((q) => <div key={q.quote_id} style={{ padding: 12, border: '1px solid #1e2438', borderRadius: 8, background: '#070a17', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <b style={{ fontSize: 10 }}>{q.quote_id} ({q.supplier_id}) · {q.currency} {q.quoted_total}</b>
                  <p style={{ fontSize: 9, color: q.eligible ? '#51d9ba' : '#f39bb5', margin: '4px 0 0' }}>{q.eligible ? `Eligible · Cost rank #${q.cost_rank}` : `Excluded: ${q.reasons.join('; ')}`}</p>
                </div>
                <span style={badge(q.eligible ? '#4ed7b6' : '#eb3664')}>{q.eligible ? 'ELIGIBLE' : 'EXCLUDED'}</span>
              </div>)}
            </div>
          </>}
        </section>
      </div>}

      {view === 'decision' && <div className="ws-content narrow">
        <PageHead eyebrow="DECISION / LOCAL RECORD" title="Decision summary" text="Traceable snapshot saved on this device." action={<button className="ws-primary" onClick={() => setView('quotes')}>Edit decision <Glyph name="arrow" /></button>} />
        <section className="ws-card ws-decision-summary">
          <div className="decision-check"><Glyph name="check" /></div>
          <span>SELECTED SUPPLIER · SIMULATED SCENARIO</span>
          <h2>{savedDecision?.supplier ?? (atlasTotal !== null && atlasTotal < novaTotal ? 'Atlas Industrial' : 'Nova Supply Co.')}</h2>
          <p>{savedDecision ? `Saved on this device (${savedDecision.date.slice(0, 10)})` : decisionSaved ? 'Recorded just now on this device' : 'Example decision record'}</p>
          <div className="decision-facts">
            <span><small>REQUIREMENT</small><b>{savedDecision?.requirementId ?? (activeReq?.id || 'REQ-1028')}</b></span>
            <span><small>RFQ</small><b>{savedDecision?.rfqId ?? latestRfq.id}</b></span>
            <span><small>QUOTE REVISION</small><b>{savedDecision?.quoteRevision ?? (atlasTotal !== null && atlasTotal < novaTotal ? 'A-448 · Rev 2' : 'N-127 · Rev 1')}</b></span>
            <span><small>TOTAL PAYABLE</small><b>{savedDecision?.totalPayable ?? (atlasTotal !== null && atlasTotal < novaTotal ? `₹${atlasTotal.toLocaleString('en-IN')}` : '₹10,800')}</b></span>
          </div>
          <blockquote>“{savedDecision?.reason || reason || 'Selected for lower total payable and faster promised delivery.'}”</blockquote>
          <div className="decision-timeline"><i /><span><b>Selection recorded on this device</b><small>No purchase executed; simulated quotations used for evaluation.</small></span></div>
        </section>
      </div>}

      {view === 'profile' && <div className="ws-content narrow">
        <PageHead eyebrow="ACCOUNT & ORGANIZATION" title="Profile settings" text="Stored locally in this browser (no backend account persistence)." />
        <form className="ws-card ws-profile" onSubmit={(e) => { e.preventDefault(); setToast('Profile saved on this device') }}><div className="profile-avatar">{profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'AM'}</div><div><h2>Personal details</h2><p>Used for local activity and exports.</p></div><label>Full name<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label><label>Role<input value={profile.role} onChange={(e) => setProfile({ ...profile, role: e.target.value })} /></label><label className="wide">Organization<input value={profile.company} onChange={(e) => setProfile({ ...profile, company: e.target.value })} /></label><label>Default currency<select value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value })}><option>INR — Indian Rupee</option><option>USD — US Dollar</option><option>EUR — Euro</option></select></label><label>Timezone<select value={profile.timezone} onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}><option>Asia/Kolkata (GMT+5:30)</option><option>Europe/London (GMT+0)</option><option>America/New_York (GMT-5)</option></select></label><div className="ws-form-actions"><button type="button" onClick={close}>Sign out</button><button className="ws-primary" type="submit">Save profile</button></div></form>
      </div>}
    </main>
  </div>
}
