// A Job is one client enquiry from the first call to handover. Before the
// advance is paid (presale) the site visit, design and quotes can be done in
// any order; once it's paid the job is confirmed and the work (materials,
// installation, handover) can start.
//
// What a job stores: the client, what they want, site visits (with their
// measurements, photos, problems and the client's signature), design files
// and a planned materials list. Quotes point to their job (quote.jobId).
// Status, progress and the next step are always worked out from those, never
// stored.

import { invoicesForQuote, amountPaid, invoiceStatus, invoiceBalance, quoteBilling } from '../data/links.js'
import { latestPhoto } from '../utils/photos.js'
import { quoteTotals } from '../quotations/quoteFields.js'
import { ALL_BRANCHES } from '../modules.js'
import { formatDate, todayIso } from '../utils/format.js'

export const VISIT_STATUSES = ['Booked', 'Done', 'Cancelled']
export const PHOTO_KINDS = ['Before', 'Problem', 'Reference']
export const DESIGN_FILE_KINDS = ['Plan', '3D render', 'Photo', 'Other']
export const ROOM_NAMES = ['Living room', 'Dining room', 'Kitchen', 'Pantry', 'Bedroom 1', 'Bedroom 2', 'Bathroom', 'Office', 'Reception', 'Balcony', 'Shop floor']

let counter = 0
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function nextJobId(jobs) {
  const highest = jobs.reduce((max, j) => Math.max(max, Number(j.id.slice(4)) || 0), 0)
  return `JOB-${String(highest + 1).padStart(4, '0')}`
}

export function emptyJob(id, today, createdById) {
  return {
    id,
    clientId: '',
    title: '',
    wants: '',
    site: null,
    createdOn: today,
    createdById,
    lost: null,
    visits: [],
    design: { files: [], notes: '' },
    materials: [],
  }
}

export function emptyVisit(today, teamIds = []) {
  return {
    id: newId('visit'),
    date: today,
    time: '10:00',
    teamIds,
    status: 'Booked',
    access: '',
    brief: { budget: '', style: '', timeline: '', keep: '' },
    rooms: [],
    photos: [],
    problems: [],
    notes: '',
    signature: null,
  }
}

export const emptyRoom = (name = '') => ({ id: newId('room'), name, length: '', width: '', height: '', windows: [], notes: '' })

// --- Measurements -------------------------------------------------------------

const num = (v) => Number(v) || 0
export const roomArea = (r) => Math.round(num(r.length) * num(r.width) * 10) / 10
export const roomPerimeterFt = (r) => (num(r.length) && num(r.width) ? 2 * (num(r.length) + num(r.width)) : 0)
export const ftToM = (ft) => Math.round(ft * 0.3048 * 10) / 10

export function visitTotals(visit) {
  return {
    rooms: visit.rooms.length,
    area: Math.round(visit.rooms.reduce((s, r) => s + roomArea(r), 0)),
    perimeterM: Math.round(visit.rooms.reduce((s, r) => s + ftToM(roomPerimeterFt(r)), 0)),
    windows: visit.rooms.reduce((s, r) => s + r.windows.length, 0),
  }
}

// What's still missing on a visit, in plain words. Nothing here blocks saving.
export function visitMissing(visit) {
  const out = []
  if (!visit.date) out.push('No date set')
  if (!visit.teamIds.length) out.push('No one assigned to go')
  if (visit.status === 'Done') {
    if (!visit.rooms.length) out.push('No rooms measured')
    visit.rooms.forEach((r) => {
      if (!num(r.length) || !num(r.width)) out.push(`${r.name || 'A room'} has no length or width`)
      else if (!num(r.height)) out.push(`${r.name || 'A room'} has no ceiling height`)
    })
    if (!visit.photos.length) out.push('No photos')
    if (!visit.signature) out.push('Client hasn’t signed')
  }
  return out
}

// --- Links ------------------------------------------------------------------------

export const clientForJob = (data, job) => data.clients.find((c) => c.id === job.clientId)
export const jobBranch = (data, job) => clientForJob(data, job)?.branch

// Oldest first, so versions read v1, v2, v3.
export function quotesForJob(data, jobId) {
  return data.quotations.filter((q) => q.jobId === jobId).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

// The quote that counts now: the approved one, or else the latest that
// hasn't been replaced by a revision.
export function currentQuote(data, jobId) {
  const quotes = quotesForJob(data, jobId)
  return quotes.find((q) => q.status === 'Approved') ?? [...quotes].reverse().find((q) => !q.replacedBy) ?? null
}

export const jobForQuote = (data, quote) => data.jobs.find((j) => j.id === quote?.jobId)

// The quote the job's planned materials follow: the current quote, unless the
// client turned it down. While there is one, the materials are its lines.
export function linkedQuote(data, jobId) {
  const quote = currentQuote(data, jobId)
  return quote && quote.status !== 'Rejected' ? quote : null
}

// The planned materials list made from a quote's lines: Inventory items by
// SKU, anything else as custom-made. Materials already on the job keep their
// id and who added them.
export function materialsFromQuote(data, quote, current = []) {
  const left = [...current]
  return quote.items
    .filter((line) => Number(line.qty) > 0 && (line.sku || line.product?.trim()))
    .map((line) => {
      const isStock = !!line.sku && data.inventory.some((i) => i.sku === line.sku)
      const at = left.findIndex((m) => (isStock ? m.sku === line.sku : !m.sku && m.name === line.product))
      const was = at >= 0 ? left.splice(at, 1)[0] : null
      const base = { id: was?.id ?? newId('mat'), addedById: was?.addedById ?? quote.preparedById, ...(line.addedInWork ? { addedInWork: true } : {}) }
      return isStock
        ? { ...base, sku: line.sku, qty: Number(line.qty) }
        : { ...base, sku: '', name: line.product.trim(), unit: line.unit, price: Number(line.price) || 0, qty: Number(line.qty) }
    })
}

// The advance for the job's approved quote, and how much of it is paid.
export function jobAdvance(data, jobId) {
  const quote = quotesForJob(data, jobId).find((q) => q.status === 'Approved')
  if (!quote) return null
  const invoice = invoicesForQuote(data, quote.id).find((i) => i.type === 'Advance' && !i.cancelled)
  if (!invoice) return { quote, invoice: null, amount: 0, paid: 0, isPaid: false }
  return {
    quote,
    invoice,
    amount: invoice.amount,
    paid: amountPaid(invoice),
    isPaid: !invoice.draft && invoice.amount > 0 && invoiceStatus(invoice) === 'Paid',
  }
}

// The job's planned materials as they stand: the linked quote's lines while
// there is one, otherwise the list kept on the job.
export const jobMaterials = (data, job) => {
  const quote = linkedQuote(data, job.id)
  return quote ? materialsFromQuote(data, quote, job.materials) : job.materials
}

// Marks a job lost. An approved quote on it stops being approved and its
// unpaid invoices are cancelled, so nothing stays owed on a lost job; once
// the client has paid towards it, it can't be marked lost.
export function markLost(data, job, userId, fallbackReason) {
  const approved = quotesForJob(data, job.id).find((q) => q.status === 'Approved')
  const unpaid = approved ? data.invoices.filter((i) => i.quoteId === approved.id && !i.cancelled && i.payments.length === 0) : []
  const note = approved
    ? `

${approved.id} will no longer be approved${unpaid.length ? ` and ${unpaid.map((i) => i.id).join(', ')} will be cancelled` : ''}.`
    : ''
  const reason = window.prompt(`Why was this job lost? (e.g. went with another studio, postponed)${note}`)
  if (reason === null) return
  const problem = data.markJobLost(job, { on: todayIso(), reason: reason.trim() || fallbackReason, byId: userId })
  if (problem) window.alert(`This job can’t be marked lost: ${problem}`)
}

// --- Work: after the advance ---------------------------------------------------

export const HANDOVER_CHECKS = ['Site cleaned', 'Client walked through the work', 'Snags fixed']

// The job's work record, with every part filled in. Stored on the job as
// `work`: per material (by SKU, or name for custom-made) how much is issued
// or where the order is, and what it cost; the installation team, dates,
// notes, photos and cost; and the handover.
export function workOf(job) {
  const w = job.work ?? {}
  return {
    materials: w.materials ?? {},
    installation: { teamIds: [], start: '', finish: '', notes: [], photos: [], finishedOn: '', cost: '', ...w.installation },
    handover: { checks: [], photos: [], signature: null, on: '', ...w.handover },
  }
}

export const materialKey = (m) => (m.sku ? m.sku : `custom:${m.name}`)

// The approved quote's materials, including any added during the work, and
// how far each has got. The same item on more than one line is one row with
// the quantities added up. Inventory items are issued from stock; custom-made
// ones are ordered, then received, or need no order (work done on site).
export function workMaterials(data, job) {
  const w = workOf(job)
  const rows = new Map()
  jobMaterials(data, job).forEach((m) => {
    const key = materialKey(m)
    const row = rows.get(key)
    if (row) {
      row.qty += Number(m.qty)
      row.added = row.added && !!m.addedInWork
    } else rows.set(key, { m, key, qty: Number(m.qty), added: !!m.addedInWork })
  })
  return [...rows.values()].map(({ m, key, qty, added }) => {
    const item = m.sku ? data.inventory.find((i) => i.sku === m.sku) : null
    const issued = w.materials[key]?.issued ?? 0
    const status = item ? (issued >= qty ? 'Issued' : issued > 0 ? 'Part issued' : 'To issue') : (w.materials[key]?.status ?? 'To order')
    // What it cost the studio: stock at its cost price when issued; custom-made
    // as entered when ordered (null until then).
    const recorded = w.materials[key]?.cost
    const cost = item ? (recorded ?? issued * (Number(item.costPrice) || 0)) : recorded ?? null
    return { key, added, item, name: item?.name ?? m.name, unit: item?.unit ?? m.unit, qty, issued, status, cost, ready: item ? issued >= qty : status === 'Received' || status === 'Not needed' }
  })
}

// A material added during the work goes onto the approved quote, so the
// client is billed for it on the final invoice. More of an item already on
// the quote adds to that line; anything else is a new line, at the Inventory
// selling price or the price entered.
export function quoteWithMaterial(data, quote, m) {
  const item = m.sku ? data.inventory.find((i) => i.sku === m.sku) : null
  const same = (l) => (item ? l.sku === m.sku : !l.sku && l.product.trim() === m.name)
  const at = quote.items.findIndex(same)
  if (at >= 0) return { ...quote, items: quote.items.map((l, i) => (i === at ? { ...l, qty: Number(l.qty) + m.qty } : l)) }
  const line = item
    ? { sku: item.sku, product: item.name, description: 'Added during the work', qty: m.qty, unit: item.unit, price: item.sellingPrice, discount: 0, addedInWork: true }
    : { sku: '', product: m.name, description: 'Added during the work', qty: m.qty, unit: m.unit, price: m.price, discount: 0, addedInWork: true }
  return { ...quote, items: [...quote.items, line] }
}

// What a change to the approved quote would take away from work already
// done: Inventory items can't go below what's been issued, and custom-made
// items that are ordered or received can't be taken off.
export function workConflicts(data, job, quote) {
  const qty = {}
  materialsFromQuote(data, quote).forEach((m) => {
    qty[materialKey(m)] = (qty[materialKey(m)] ?? 0) + Number(m.qty)
  })
  return workMaterials(data, job).flatMap((m) => {
    const left = qty[m.key] ?? 0
    if (m.item && m.issued > left) return [`${m.name} (${m.issued} ${m.unit} issued)`]
    if (!m.item && (m.status === 'Ordered' || m.status === 'Received') && !left) return [`${m.name} (${m.status.toLowerCase()})`]
    return []
  })
}

// What's left on the approved quote: still to bill, and still owed on its
// invoices. Settled when both are nothing.
export function jobMoney(data, jobId) {
  const quote = quotesForJob(data, jobId).find((q) => q.status === 'Approved')
  if (!quote) return null
  const billing = quoteBilling(data, quote.id)
  const owed = invoicesForQuote(data, quote.id).reduce((s, i) => s + invoiceBalance(i), 0)
  return { quote, billing, owed, settled: billing.remaining <= 0 && owed <= 0 }
}

// Where the work stands, step by step.
export function workState(data, job) {
  const w = workOf(job)
  const materials = workMaterials(data, job)
  const i = w.installation
  const started =
    materials.some((m) => m.issued > 0 || m.status === 'Ordered' || m.status === 'Received' || m.status === 'Not needed') ||
    i.teamIds.length > 0 ||
    !!i.start ||
    i.notes.length > 0 ||
    i.photos.length > 0 ||
    !!i.finishedOn
  return { w, materials, materialsDone: materials.every((m) => m.ready), installed: !!i.finishedOn, handedOver: !!w.handover.on, started }
}

// --- Status and progress ------------------------------------------------------------

// Where the job is, in one phrase, plus which half it's in.
export function jobStatus(data, job) {
  const advance = jobAdvance(data, job.id)
  const quote = currentQuote(data, job.id)
  if (job.lost) return { key: 'lost', label: 'Lost', phase: 'closed' }
  if (advance?.isPaid) {
    const work = workState(data, job)
    if (work.handedOver) {
      return jobMoney(data, job.id)?.settled
        ? { key: 'done', label: 'Completed', phase: 'confirmed' }
        : { key: 'final', label: 'Handed over: final payment due', phase: 'confirmed' }
    }
    if (work.started) return { key: 'work', label: 'Work in progress', phase: 'confirmed' }
    return { key: 'confirmed', label: 'Confirmed: ready to start work', phase: 'confirmed' }
  }
  if (advance) return { key: 'advance', label: 'Waiting for the advance', phase: 'presale' }
  if (quote?.status === 'Sent') return { key: 'answer', label: 'Waiting for the client’s answer', phase: 'presale' }
  if (quote) return { key: 'quoting', label: 'Quoting', phase: 'presale' }
  const visits = job.visits.filter((v) => v.status !== 'Cancelled')
  if (visits.some((v) => v.status === 'Booked')) return { key: 'visit', label: 'Site visit booked', phase: 'presale' }
  if (visits.length) return { key: 'visited', label: 'Site visit done', phase: 'presale' }
  return { key: 'new', label: 'New enquiry', phase: 'presale' }
}

export const isConfirmed = (data, job) => jobStatus(data, job).phase === 'confirmed'

// The steps of the progress bar, each done, current, to do or locked.
export const STEPS = [
  { key: 'visit', label: 'Site visit', section: 'visit' },
  { key: 'design', label: 'Design', section: 'design' },
  { key: 'quote', label: 'Quote', section: 'quotes' },
  { key: 'advance', label: 'Advance', section: 'payment' },
  { key: 'materials', label: 'Materials', section: 'work' },
  { key: 'installation', label: 'Installation', section: 'work' },
  { key: 'handover', label: 'Handover', section: 'work' },
  { key: 'final', label: 'Final payment', section: 'payment' },
]

export function jobProgress(data, job) {
  const advance = jobAdvance(data, job.id)
  const quotes = quotesForJob(data, job.id)
  const visits = job.visits.filter((v) => v.status !== 'Cancelled')
  const status = jobStatus(data, job)
  const confirmed = status.phase === 'confirmed'
  const work = confirmed ? workState(data, job) : null
  const state = {
    visit: visits.some((v) => v.status === 'Done') ? 'done' : visits.length ? 'current' : 'todo',
    design: job.design.files.length || jobMaterials(data, job).length ? 'done' : 'todo',
    quote: advance ? 'done' : quotes.length ? 'current' : 'todo',
    advance: advance?.isPaid || confirmed ? 'done' : advance ? 'current' : 'todo',
    materials: !confirmed ? 'locked' : work.materialsDone ? 'done' : 'current',
    installation: !confirmed ? 'locked' : work.installed ? 'done' : work.materialsDone ? 'current' : 'todo',
    handover: !confirmed ? 'locked' : work.handedOver ? 'done' : work.installed ? 'current' : 'todo',
    final: !confirmed || !work.handedOver ? 'locked' : status.key === 'done' ? 'done' : 'current',
  }
  return STEPS.map((s) => ({ ...s, state: state[s.key], lockedNote: s.key === 'final' ? 'Unlocks at handover' : 'Unlocks when the advance is paid' }))
}

// The one thing to do next, with the section it happens in.
export function nextStep(data, job) {
  const status = jobStatus(data, job)
  const quote = currentQuote(data, job.id)
  const advance = jobAdvance(data, job.id)
  const booked = job.visits.find((v) => v.status === 'Booked')
  switch (status.key) {
    case 'new':
      return { text: 'Book a site visit, or press Make a quote at the top if the client already knows the sizes.', action: 'visit' }
    case 'visit':
      return { text: `Site visit booked for ${formatDate(booked.date)} at ${booked.time}. Mark it done and add the measurements when you’re back.`, action: 'visit' }
    case 'visited':
      return { text: 'The site visit is done. Press Make a quote at the top: it’s filled in from the measurements and the planned materials.', action: 'quote' }
    case 'quoting':
      return { text: `${quote.id} is a draft. Finish it and send it to the client.`, action: 'quotes' }
    case 'answer':
      return { text: `${quote.id} has been sent. Record the client’s answer when they reply.`, action: 'quotes' }
    case 'advance':
      return !advance.invoice
        ? { text: `${advance.quote.id} is approved. Take the advance in Payment: choose the quote, then Advance payment.`, action: 'payment' }
        : advance.invoice.draft
        ? { text: `${advance.quote.id} is approved. Enter the advance amount on invoice ${advance.invoice.id}.`, action: 'payment' }
        : { text: `Waiting for the advance: ${advance.paid.toLocaleString('en-LK')} of ${advance.amount.toLocaleString('en-LK')} LKR paid.`, action: 'payment' }
    case 'confirmed':
      return { text: 'The advance is paid. Start the work: issue the materials.', action: 'work' }
    case 'work': {
      const work = workState(data, job)
      if (!work.materialsDone) return { text: 'Work in progress: issue or receive the rest of the materials.', action: 'work' }
      if (!work.installed) return { text: 'The materials are ready. Mark the installation finished when the fitting is done.', action: 'work' }
      return { text: 'The installation is finished. Do the handover with the client.', action: 'work' }
    }
    case 'final': {
      const money = jobMoney(data, job.id)
      return money.billing.remaining > 0
        ? { text: `Handed over. Raise the final invoice in Payment: ${money.billing.remaining.toLocaleString('en-LK')} LKR left on the quote.`, action: 'payment' }
        : { text: `Handed over. Waiting for the final payment: ${money.owed.toLocaleString('en-LK')} LKR still owed.`, action: 'payment' }
    }
    case 'done':
      return { text: 'Handed over and paid in full. Nothing left to do on this job.', action: null }
    default:
      return { text: `Lost: ${job.lost.reason}`, action: null }
  }
}

// --- Who sees which jobs -------------------------------------------------------------

// Roles that see every client see every job; others see the jobs they're
// working on: on a visit team or preparing a quote. Whoever issues stock sees
// the confirmed jobs, to issue their materials.
export function canSeeJob(data, auth, job) {
  if (!auth.can('jobs.view')) return false
  if (auth.can('jobs.all')) return true
  // Whoever issues stock sees every confirmed job, to issue its materials.
  if (auth.can('inventory.stock') && isConfirmed(data, job)) return true
  // Otherwise only the jobs they're on.
  const me = auth.user?.id
  if (job.createdById === me) return true
  if (job.visits.some((v) => v.teamIds.includes(me))) return true
  if (workOf(job).installation.teamIds.includes(me)) return true
  return quotesForJob(data, job.id).some((q) => q.preparedById === me)
}

export function visibleJobs(data, auth, branch) {
  return data.jobs.filter((j) => canSeeJob(data, auth, j) && (branch === ALL_BRANCHES || jobBranch(data, j) === branch))
}

export const quoteTotal = (quote) => (quote ? quoteTotals(quote).total : 0)

// A new quote filled in from the job: its client, site and what they want,
// the planned materials as lines (Inventory items at their selling price),
// or, with no materials planned, one line per measured room in sqft for
// pricing. The visit's measurements go in the notes for reference.
export function quoteFromJob(data, job, visitId, quote) {
  const visit = job.visits.find((v) => v.id === visitId) ?? [...job.visits].reverse().find((v) => v.status === 'Done')
  const fromMaterials = jobMaterials(data, job).map((m) => {
    const item = m.sku ? data.inventory.find((i) => i.sku === m.sku) : null
    return item
      ? { sku: item.sku, product: item.name, description: item.description ?? '', qty: Number(m.qty), unit: item.unit, price: item.sellingPrice, discount: 0 }
      : { sku: '', product: m.name, description: '', qty: Number(m.qty), unit: m.unit, price: Number(m.price) || 0, discount: 0 }
  })
  const fromRooms = (visit?.rooms ?? [])
    .filter((r) => roomArea(r) > 0)
    .map((r) => ({ sku: '', product: r.name, description: `${r.length} ft × ${r.width} ft, from the site visit`, qty: roomArea(r), unit: 'sqft', price: 0, discount: 0 }))
  const measured = (visit?.rooms ?? [])
    .map((r) => `${r.name}${roomArea(r) ? `: ${r.length} × ${r.width} ft (${roomArea(r)} sqft)` : ''}`)
    .join('; ')
  return {
    ...quote,
    jobId: job.id,
    clientId: job.clientId,
    site: job.site,
    title: job.wants || job.title,
    items: fromMaterials.length ? fromMaterials : fromRooms.length ? fromRooms : quote.items,
    notes: visit && measured ? `Measured at the site visit on ${formatDate(visit.date)}: ${measured}.` : quote.notes,
  }
}

// The job's picture: the latest handover photo, else installation, else the
// latest site visit photo. Null when there's none.
export function jobCoverPhoto(job) {
  const w = workOf(job)
  return (
    latestPhoto(w.handover.photos) ??
    latestPhoto(w.installation.photos) ??
    [...job.visits].reverse().map((v) => latestPhoto(v.photos)).find(Boolean) ??
    null
  )
}
