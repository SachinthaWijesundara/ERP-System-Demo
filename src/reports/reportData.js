// The figures behind each report. Every report comes back in one shape, so
// the page, the CSV download and the PDF download all show exactly the same
// numbers:
//
//   { title, about, scope, tiles: [{ label, value, type, note }],
//     notes: [text], sections: [{ title, intro, columns: [{ label, type }],
//     rows: [[value, …]], total: [value, …] | null, empty }] }
//
// Column types: text, money, number, percent, date. Values stay raw (numbers,
// ISO dates) and are formatted where they're shown.
//
// Reports use the same records as every other page. Nothing is stored for
// them, so a report always matches the system as it stands right now.

import { ALL_BRANCHES } from '../modules.js'
import { visibleClients } from '../auth/visibility.js'
import { clientForInvoice, invoiceBranch, amountPaid, invoiceBalance, invoicesForQuote } from '../data/links.js'
import { isConfirmed, jobAdvance, jobBranch, jobMoney, jobStatus, workState, clientForJob } from '../jobs/jobFields.js'
import { staffName } from '../components/StaffLink.jsx'
import { saleTotals, lineTotal, PAYMENT_METHODS as POS_METHODS } from '../pos/posFields.js'
import { PAYMENT_METHODS } from '../invoices/invoiceFields.js'
import { formatDate, formatMoney } from '../utils/format.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0)
const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null)

// --- Periods ------------------------------------------------------------

export const PERIODS = [
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'last-3', label: 'Last 3 months' },
  { key: 'this-year', label: 'This year' },
  { key: 'last-year', label: 'Last year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom dates' },
]

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const monthEnd = (y, m) => iso(y, m, new Date(y, m, 0).getDate())

// { from, to, label }; from and to are ISO dates, or null for no limit.
export function periodRange(key, today, custom = {}) {
  const [y, m] = today.split('-').map(Number)
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1]
  const three = new Date(y, m - 3, 1)
  const ranges = {
    'this-month': [iso(y, m, 1), monthEnd(y, m)],
    'last-month': [iso(prev[0], prev[1], 1), monthEnd(prev[0], prev[1])],
    'last-3': [iso(three.getFullYear(), three.getMonth() + 1, 1), monthEnd(y, m)],
    'this-year': [iso(y, 1, 1), iso(y, 12, 31)],
    'last-year': [iso(y - 1, 1, 1), iso(y - 1, 12, 31)],
    all: [null, null],
    custom: [custom.from || null, custom.to || null],
  }
  const [from, to] = ranges[key] ?? ranges.all
  const label =
    from && to ? `${formatDate(from)} to ${formatDate(to)}` : from ? `From ${formatDate(from)}` : to ? `Up to ${formatDate(to)}` : 'All time'
  return { from, to, label }
}

const inPeriod = (date, p) => !!date && (!p.from || date >= p.from) && (!p.to || date <= p.to)

// A scope line shared by every report: period, branch, who and when.
function scopeLine(ctx, { usesPeriod = true } = {}) {
  return [
    usesPeriod ? `Period: ${ctx.period.label}` : `As of ${formatDate(ctx.today)} (the period doesn’t apply)`,
    `Branch: ${ctx.branch === ALL_BRANCHES ? 'both branches' : ctx.branch}`,
    `Made ${formatDate(ctx.today)} by ${ctx.userName}`,
  ].join(' · ')
}

// The date part of a download's file name, e.g. "2026-01-01-to-2026-12-31".
function fileTag(ctx, { usesPeriod = true } = {}) {
  const { from, to } = ctx.period
  const where = ctx.branch === ALL_BRANCHES ? '' : `-${ctx.branch.toLowerCase()}`
  if (!usesPeriod) return `as-of-${ctx.today}${where}`
  return `${from || to ? `${from ?? 'start'}-to-${to ?? ctx.today}` : 'all-time'}${where}`
}

const inBranch = (ctx, b) => ctx.branch === ALL_BRANCHES || b === ctx.branch

// A note added when the person's role only shows some records.
function ownNote(ctx, what) {
  return ctx.auth.can(`${what}.all`)
    ? []
    : [`Your role only sees its own ${what}, so only those are included here.`]
}

// --- Sales -----------------------------------------------------------------

export function salesReport(data, ctx) {
  const p = ctx.period
  const sales = data.sales.filter((s) => inBranch(ctx, s.branch) && inPeriod(s.date, p))
  const live = sales.filter((s) => !s.voided)
  const voided = sales.filter((s) => s.voided)
  const quoteInvoices = data.invoices.filter(
    (i) => i.type !== 'POS sale' && !i.draft && !i.cancelled && inPeriod(i.date, p) && inBranch(ctx, invoiceBranch(data, i)),
  )
  const payments = data.invoices
    .filter((i) => !i.cancelled && inBranch(ctx, invoiceBranch(data, i)))
    .flatMap((i) => i.payments.filter((pay) => inPeriod(pay.date, p)).map((pay) => ({ ...pay, invoice: i })))

  const counterTotal = sum(live, (s) => saleTotals(s).total)
  const counterDiscount = sum(live, (s) => saleTotals(s).discount)
  const quoteTotal = sum(quoteInvoices, (i) => i.amount)
  const received = sum(payments, (pay) => pay.amount)

  // By day when the period is a month or less, otherwise by month.
  const dates = [...live.map((s) => s.date), ...quoteInvoices.map((i) => i.date)]
  const span = p.from && p.to ? (new Date(p.to) - new Date(p.from)) / 86400000 : Infinity
  const byDay = span <= 31
  const keyOf = (d) => (byDay ? d : d.slice(0, 7))
  const keys = [...new Set(dates.map(keyOf))].sort()
  const labelOf = (k) => (byDay ? formatDate(k) : `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`)
  const timeRows = keys.map((k) => {
    const c = sum(live.filter((s) => keyOf(s.date) === k), (s) => saleTotals(s).total)
    const pr = sum(quoteInvoices.filter((i) => keyOf(i.date) === k), (i) => i.amount)
    return [labelOf(k), live.filter((s) => keyOf(s.date) === k).length, c, pr, c + pr]
  })

  const branchesShown = ctx.branch === ALL_BRANCHES ? ['Matara', 'Nugegoda'] : [ctx.branch]
  const branchRows = branchesShown.map((b) => {
    const mine = live.filter((s) => s.branch === b)
    return [b, mine.length, ...POS_METHODS.map((m) => sum(mine.filter((s) => s.payment.method === m), (s) => saleTotals(s).total)), sum(mine, (s) => saleTotals(s).total)]
  })

  const items = {}
  live.forEach((s) =>
    s.items.forEach((line) => {
      const it = (items[line.sku] ??= { name: line.name, sku: line.sku, unit: line.unit, qty: 0, value: 0 })
      it.qty += Number(line.qty)
      it.value += lineTotal(line)
    }),
  )
  const itemRows = Object.values(items)
    .sort((a, b) => b.value - a.value)
    .map((it) => [it.name, it.sku, it.qty, it.unit, it.value, pct(it.value, counterTotal)])

  const cashiers = [...new Set(live.map((s) => s.cashierId))]
  const cashierRows = cashiers
    .map((id) => {
      const mine = live.filter((s) => s.cashierId === id)
      return [staffName(data, id) || id, mine.length, sum(mine, (s) => saleTotals(s).total)]
    })
    .sort((a, b) => b[2] - a[2])

  const invoiceRows = [...quoteInvoices]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((i) => {
      const quote = data.quotations.find((q) => q.id === i.quoteId)
      return [i.id, i.date, i.type, clientForInvoice(data, i)?.name ?? '—', quote ? `${quote.id} ${quote.title}` : i.quoteId ?? '—', i.amount, amountPaid(i), invoiceBalance(i)]
    })

  const methodRows = PAYMENT_METHODS.map((m) => {
    const mine = payments.filter((pay) => pay.method === m)
    return [m, mine.length, sum(mine, (pay) => pay.amount)]
  }).filter((r) => r[1] > 0)

  const voidRows = voided.map((s) => [s.id, s.date, s.branch, saleTotals(s).total, staffName(data, s.voided.byId), s.voided.reason])

  return {
    title: 'Sales report',
    about: 'Counter sales and quotation invoices in the period, and the money that came in.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Counter sales', value: counterTotal, type: 'money', note: `${live.length} sales, after ${formatMoney(counterDiscount)} discounts` },
      { label: 'Quotation invoices issued', value: quoteTotal, type: 'money', note: `${quoteInvoices.length} advance and progress invoices` },
      { label: 'Total sales', value: counterTotal + quoteTotal, type: 'money', note: 'Counter sales + quotation invoices' },
      { label: 'Money received', value: received, type: 'money', note: `${payments.length} payments on any invoice, dated in the period` },
    ],
    notes: [
      'A sale counts when it is rung up at the counter or invoiced, not when the money comes in. Money received is shown on its own, by the date each payment was recorded.',
      'Counter sales are completed POS sales dated in the period, after line discounts. Voided sales are left out and listed at the end.',
      'Quotation invoices are advance and progress invoices for quotations, issued in the period. Drafts aren’t counted, because nothing is owed on them yet.',
      'Each POS sale also creates a paid invoice. It is counted once, as a counter sale, never twice.',
      'Amounts include VAT where a quotation charges it. VAT isn’t split out.',
    ],
    sections: [
      {
        title: byDay ? 'Sales by day' : 'Sales by month',
        columns: [{ label: byDay ? 'Day' : 'Month', type: 'text' }, { label: 'Counter sales (no.)', type: 'number' }, { label: 'Counter sales', type: 'money' }, { label: 'Quotation invoices', type: 'money' }, { label: 'Total', type: 'money' }],
        rows: timeRows,
        total: ['Total', live.length, counterTotal, quoteTotal, counterTotal + quoteTotal],
        empty: 'No sales or invoices in this period.',
      },
      {
        title: 'Counter sales by branch and payment method',
        columns: [{ label: 'Branch', type: 'text' }, { label: 'Sales (no.)', type: 'number' }, ...POS_METHODS.map((m) => ({ label: m, type: 'money' })), { label: 'Total', type: 'money' }],
        rows: branchRows,
        total: ['Total', live.length, ...POS_METHODS.map((m) => sum(live.filter((s) => s.payment.method === m), (s) => saleTotals(s).total)), counterTotal],
        empty: 'No counter sales in this period.',
      },
      {
        title: 'Items sold at the counter',
        intro: 'Every item, highest value first. Share is of counter sales.',
        columns: [{ label: 'Item', type: 'text' }, { label: 'SKU', type: 'text' }, { label: 'Qty', type: 'number' }, { label: 'Unit', type: 'text' }, { label: 'Value', type: 'money' }, { label: 'Share', type: 'percent' }],
        rows: itemRows,
        total: ['Total', '', null, '', counterTotal, itemRows.length ? 100 : null],
        empty: 'No counter sales in this period.',
      },
      {
        title: 'Counter sales by cashier',
        columns: [{ label: 'Cashier', type: 'text' }, { label: 'Sales (no.)', type: 'number' }, { label: 'Value', type: 'money' }],
        rows: cashierRows,
        total: ['Total', live.length, counterTotal],
        empty: 'No counter sales in this period.',
      },
      {
        title: 'Quotation invoices issued',
        columns: [{ label: 'Invoice', type: 'text' }, { label: 'Date', type: 'date' }, { label: 'Type', type: 'text' }, { label: 'Client', type: 'text' }, { label: 'Quotation', type: 'text' }, { label: 'Amount', type: 'money' }, { label: 'Paid', type: 'money' }, { label: 'Balance', type: 'money' }],
        rows: invoiceRows,
        total: ['Total', null, '', '', '', quoteTotal, sum(quoteInvoices, amountPaid), sum(quoteInvoices, invoiceBalance)],
        empty: 'No quotation invoices issued in this period.',
      },
      {
        title: 'Money received, by method',
        intro: 'Payments recorded in the period on any invoice, including counter sales.',
        columns: [{ label: 'Method', type: 'text' }, { label: 'Payments (no.)', type: 'number' }, { label: 'Amount', type: 'money' }],
        rows: methodRows,
        total: ['Total', payments.length, received],
        empty: 'No payments recorded in this period.',
      },
      {
        title: 'Voided counter sales (not counted above)',
        columns: [{ label: 'Sale', type: 'text' }, { label: 'Date', type: 'date' }, { label: 'Branch', type: 'text' }, { label: 'Value', type: 'money' }, { label: 'Voided by', type: 'text' }, { label: 'Reason', type: 'text' }],
        rows: voidRows,
        total: voidRows.length ? ['Total', null, '', sum(voided, (s) => saleTotals(s).total), '', ''] : null,
        empty: 'No sales were voided in this period.',
      },
    ],
  }
}

// --- Project costing and project profit ------------------------------------

// Worked out from jobs. A job counts once its advance is paid, which is when
// the work starts. Its costs are what the Work tab records: stock issued at
// its cost price on the day, custom-made items at what was entered when they
// were ordered, and the installation cost. Its income is the approved quote.

// The day the advance was paid in full: the job's start.
function advancePaidOn(data, jobId) {
  const adv = jobAdvance(data, jobId)
  if (!adv?.isPaid) return null
  let paid = 0
  for (const pay of [...adv.invoice.payments].sort((a, b) => a.date.localeCompare(b.date))) {
    paid += pay.amount
    if (paid >= adv.amount) return pay.date
  }
  return null
}

function costedJobs(data, ctx) {
  return data.jobs
    .filter((job) => !job.lost && isConfirmed(data, job) && inBranch(ctx, jobBranch(data, job)))
    .map((job) => {
      const money = jobMoney(data, job.id)
      if (!money) return null
      const ws = workState(data, job)
      const ins = ws.w.installation
      const stock = ws.materials.filter((m) => m.item)
      const custom = ws.materials.filter((m) => !m.item)
      const stockCost = sum(stock, (m) => m.cost)
      const customCost = sum(custom, (m) => m.cost ?? 0)
      const installCost = ins.cost === '' ? 0 : Number(ins.cost)
      // Costs that should be known by now but weren't entered.
      const missing = [
        ...custom.filter((m) => (m.status === 'Ordered' || m.status === 'Received') && m.cost === null).map((m) => m.name),
        ...(ws.installed && ins.cost === '' ? ['Installation'] : []),
      ]
      const invoices = invoicesForQuote(data, money.quote.id).filter((i) => !i.cancelled && !i.draft)
      return {
        job,
        client: clientForJob(data, job),
        branch: jobBranch(data, job),
        status: jobStatus(data, job).label,
        quote: money.quote,
        income: money.billing.quoteTotal,
        invoiced: sum(invoices, (i) => i.amount),
        received: sum(invoices, amountPaid),
        ws,
        stock,
        custom,
        stockCost,
        customCost,
        installCost,
        cost: stockCost + customCost + installCost,
        missing,
        startedOn: advancePaidOn(data, job.id),
        handedOverOn: ws.w.handover.on || null,
      }
    })
    .filter(Boolean)
}

const jobLabel = (r) => `${r.job.id} ${r.job.title}`
const jobsNote = (n, what) => `${n} ${n === 1 ? 'job' : 'jobs'} ${what}`

export function costingReport(data, ctx) {
  const jobs = costedJobs(data, ctx).filter((r) => inPeriod(r.startedOn, ctx.period))
  const total = sum(jobs, (r) => r.cost)
  const lines = jobs.flatMap((r) => [
    ...r.stock.filter((m) => m.issued > 0).map((m) => [jobLabel(r), m.name, 'Stock issued', m.issued, m.unit, m.cost]),
    ...r.custom
      .filter((m) => m.status === 'Ordered' || m.status === 'Received')
      .map((m) => [jobLabel(r), m.name, 'Custom-made', m.qty, m.unit, m.cost]),
    ...(r.ws.w.installation.cost !== '' ? [[jobLabel(r), 'Installation', 'Installation', null, '', r.installCost]] : []),
  ])
  return {
    title: 'Project costing report',
    about: 'What each job has cost the studio so far: stock issued, custom-made items and the installation.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Jobs', value: jobs.length, type: 'number', note: 'Started in the period (advance paid)' },
      { label: 'Total cost', value: total, type: 'money', note: `Against ${formatMoney(sum(jobs, (r) => r.income))} of quotes` },
      { label: 'Stock issued', value: sum(jobs, (r) => r.stockCost), type: 'money', note: `Custom-made ${formatMoney(sum(jobs, (r) => r.customCost))}` },
      { label: 'Installation', value: sum(jobs, (r) => r.installCost), type: 'money', note: jobsNote(jobs.filter((r) => r.missing.length).length, 'with costs not entered') },
    ],
    notes: [
      'A job counts from the day its advance was paid in full, when the work starts. The period picks jobs that started in it. Lost jobs are left out.',
      'Stock issued is costed at the item’s cost price in Inventory on the day it was issued from the job’s Work tab.',
      'Custom-made items are costed at what was entered when they were marked ordered. Items marked “No order needed” cost nothing.',
      'The installation cost is what was entered on the Installation card: what the studio paid for the fitting, not what the client was charged.',
      '“Not entered” lists costs that should be known by now but weren’t entered: custom-made items already ordered, and installations already finished. Until they’re entered they count as 0.',
      'Jobs still under way only show what has been spent so far.',
    ],
    sections: [
      {
        title: 'Cost by job',
        columns: [
          { label: 'Job', type: 'text' },
          { label: 'Client', type: 'text' },
          { label: 'Branch', type: 'text' },
          { label: 'Where it is', type: 'text' },
          { label: 'Started', type: 'date' },
          { label: 'Quote', type: 'money' },
          { label: 'Stock issued', type: 'money' },
          { label: 'Custom-made', type: 'money' },
          { label: 'Installation', type: 'money' },
          { label: 'Total cost', type: 'money' },
          { label: 'Cost of quote', type: 'percent' },
          { label: 'Not entered', type: 'text' },
        ],
        rows: jobs.map((r) => [jobLabel(r), r.client?.name ?? '—', r.branch, r.status, r.startedOn, r.income, r.stockCost, r.customCost, r.installCost, r.cost, pct(r.cost, r.income), r.missing.join(', ') || '—']),
        total: jobs.length ? ['Total', '', '', '', null, sum(jobs, (r) => r.income), sum(jobs, (r) => r.stockCost), sum(jobs, (r) => r.customCost), sum(jobs, (r) => r.installCost), total, pct(total, sum(jobs, (r) => r.income)), ''] : null,
        empty: 'No job started in this period.',
      },
      {
        title: 'Cost lines',
        intro: 'Everything costed on each job.',
        columns: [
          { label: 'Job', type: 'text' },
          { label: 'Item', type: 'text' },
          { label: 'Kind', type: 'text' },
          { label: 'Qty', type: 'number' },
          { label: 'Unit', type: 'text' },
          { label: 'Cost', type: 'money' },
        ],
        rows: lines,
        total: lines.length ? ['Total', '', '', null, '', total] : null,
        empty: 'Nothing costed on these jobs yet.',
      },
    ],
  }
}

export function profitReport(data, ctx) {
  const jobs = costedJobs(data, ctx).filter((r) => r.handedOverOn && inPeriod(r.handedOverOn, ctx.period))
  const income = sum(jobs, (r) => r.income)
  const cost = sum(jobs, (r) => r.cost)
  return {
    title: 'Project profit report',
    about: 'Income against cost for each job handed over.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Income', value: income, type: 'money', note: jobsNote(jobs.length, 'handed over') },
      { label: 'Cost', value: cost, type: 'money', note: 'Stock, custom-made and installation' },
      { label: 'Profit', value: income - cost, type: 'money', note: jobsNote(jobs.filter((r) => r.missing.length).length, 'with costs not entered') },
      { label: 'Margin', value: pct(income - cost, income), type: 'percent', note: 'Profit as a share of income' },
    ],
    notes: [
      'A job counts once it has been handed over to the client. The period picks jobs handed over in it. Jobs still under way aren’t here yet: see the Project costing report.',
      'Income is the approved quote’s total, including anything added during the work. Invoiced and received are shown beside it.',
      'Cost is the same as in the Project costing report: stock issued at cost price, custom-made items at what was entered, and the installation cost.',
      'Profit is income less cost. Costs listed as “Not entered” count as 0, so those jobs show more profit than they really made until the costs are entered.',
      'Amounts include VAT where a quotation charges it. VAT isn’t split out.',
    ],
    sections: [
      {
        title: 'Profit by job',
        columns: [
          { label: 'Job', type: 'text' },
          { label: 'Client', type: 'text' },
          { label: 'Branch', type: 'text' },
          { label: 'Handed over', type: 'date' },
          { label: 'Income', type: 'money' },
          { label: 'Cost', type: 'money' },
          { label: 'Profit', type: 'money' },
          { label: 'Margin', type: 'percent' },
          { label: 'Invoiced', type: 'money' },
          { label: 'Received', type: 'money' },
          { label: 'Not entered', type: 'text' },
        ],
        rows: jobs.map((r) => [jobLabel(r), r.client?.name ?? '—', r.branch, r.handedOverOn, r.income, r.cost, r.income - r.cost, pct(r.income - r.cost, r.income), r.invoiced, r.received, r.missing.join(', ') || '—']),
        total: jobs.length ? ['Total', '', '', null, income, cost, income - cost, pct(income - cost, income), sum(jobs, (r) => r.invoiced), sum(jobs, (r) => r.received), ''] : null,
        empty: 'No job was handed over in this period.',
      },
    ],
  }
}

// --- Debtors ------------------------------------------------------------------

const AGE_BUCKETS = ['Not due yet', '1–30 days', '31–60 days', '61–90 days', 'Over 90 days']
const ageBucket = (days) => (days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4)
const daysBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 86400000)

export function debtorsReport(data, ctx) {
  const clients = visibleClients(data, ctx.auth).filter((c) => inBranch(ctx, c.branch))
  const clientIds = new Set(clients.map((c) => c.id))
  const open = data.invoices
    .filter((i) => !i.draft && !i.cancelled && invoiceBalance(i) > 0)
    .map((i) => ({ i, client: clientForInvoice(data, i), overdue: i.dueDate ? daysBetween(i.dueDate, ctx.today) : 0 }))
    .filter((o) => o.client && clientIds.has(o.client.id))
    .sort((a, b) => b.overdue - a.overdue)

  const owing = [...new Set(open.map((o) => o.client.id))].map((id) => {
    const mine = open.filter((o) => o.client.id === id)
    const buckets = AGE_BUCKETS.map((_, k) => sum(mine.filter((o) => ageBucket(o.overdue) === k), (o) => invoiceBalance(o.i)))
    return {
      client: mine[0].client,
      count: mine.length,
      invoiced: sum(mine, (o) => o.i.amount),
      paid: sum(mine, (o) => amountPaid(o.i)),
      balance: sum(mine, (o) => invoiceBalance(o.i)),
      buckets,
      oldestDue: mine.map((o) => o.i.dueDate).sort()[0],
    }
  })
  owing.sort((a, b) => b.balance - a.balance)

  const total = sum(open, (o) => invoiceBalance(o.i))
  const overdue = sum(open.filter((o) => o.overdue > 0), (o) => invoiceBalance(o.i))

  return {
    title: 'Debtor balances',
    about: 'What clients owe the studio today, and how long it has been overdue.',
    scope: scopeLine(ctx, { usesPeriod: false }),
    fileTag: fileTag(ctx, { usesPeriod: false }),
    tiles: [
      { label: 'Owed by clients', value: total, type: 'money', note: `${open.length} open invoices` },
      { label: 'Overdue', value: overdue, type: 'money', note: 'Past the due date' },
      { label: 'Clients owing', value: owing.length, type: 'number', note: `${owing.filter((o) => o.buckets.slice(1).some((v) => v > 0)).length} with overdue amounts` },
    ],
    notes: [
      `Balances are as of today, ${formatDate(ctx.today)}. The period filter doesn’t apply: a balance is what’s owed now, whenever it was invoiced.`,
      'Only issued invoices count. Drafts aren’t owed yet.',
      'Days overdue are counted from each invoice’s due date. “Not due yet” means the due date hasn’t passed.',
      'Counter sales are paid at the till, so walk-in customers never owe anything.',
      ...ownNote(ctx, 'clients'),
    ],
    sections: [
      {
        title: 'Balance by client, by age',
        columns: [
          { label: 'Client', type: 'text' },
          { label: 'Branch', type: 'text' },
          { label: 'Open invoices', type: 'number' },
          { label: 'Invoiced', type: 'money' },
          { label: 'Paid', type: 'money' },
          { label: 'Balance', type: 'money' },
          ...AGE_BUCKETS.map((b) => ({ label: b, type: 'money' })),
          { label: 'Oldest due date', type: 'date' },
        ],
        rows: owing.map((o) => [`${o.client.name} (${o.client.id})`, o.client.branch, o.count, o.invoiced, o.paid, o.balance, ...o.buckets, o.oldestDue]),
        total: ['Total', '', open.length, sum(owing, (o) => o.invoiced), sum(owing, (o) => o.paid), total, ...AGE_BUCKETS.map((_, k) => sum(owing, (o) => o.buckets[k])), null],
        empty: 'No client owes anything.',
      },
      {
        title: 'Open invoices',
        columns: [
          { label: 'Invoice', type: 'text' },
          { label: 'Client', type: 'text' },
          { label: 'Type', type: 'text' },
          { label: 'Invoice date', type: 'date' },
          { label: 'Due date', type: 'date' },
          { label: 'Amount', type: 'money' },
          { label: 'Paid', type: 'money' },
          { label: 'Balance', type: 'money' },
          { label: 'Days overdue', type: 'number' },
        ],
        rows: open.map((o) => [o.i.id, o.client.name, o.i.type, o.i.date, o.i.dueDate, o.i.amount, amountPaid(o.i), invoiceBalance(o.i), Math.max(0, o.overdue)]),
        total: ['Total', '', '', null, null, sum(open, (o) => o.i.amount), sum(open, (o) => amountPaid(o.i)), total, null],
        empty: 'No open invoices.',
      },
    ],
  }
}

// --- Creditors -------------------------------------------------------------------

// The studio doesn't record supplier bills or payments yet, so there is no
// amount owed to work out. The report says so plainly instead of guessing.
export function creditorsReport(data, ctx) {
  return {
    title: 'Creditor balances',
    about: 'What the studio owes its suppliers.',
    scope: scopeLine(ctx, { usesPeriod: false }),
    fileTag: fileTag(ctx, { usesPeriod: false }),
    placeholder: true,
    tiles: [],
    notes: [
      'Creditor balances aren’t tracked yet, so no figures are shown and there is nothing to download.',
      'To work them out, the system needs three things it doesn’t record today: a list of suppliers, the bills each supplier sends, and the payments the studio makes to them.',
      'Stock received is logged in Inventory as “In” movements with a reference such as “GRN-1041 from Lanka Flooring Supplies”. That records the goods, not what was billed or paid, so it can’t give an amount owed.',
      'Once supplier bills and payments are added, this report will show the balance owed to each supplier, by age, in the same layout as Debtor balances.',
    ],
    sections: [],
  }
}

export const REPORTS = [
  { id: 'sales', label: 'Sales', key: 'reports.sales', build: salesReport },
  { id: 'costing', label: 'Project costing', key: 'reports.costing', build: costingReport },
  { id: 'profit', label: 'Project profit', key: 'reports.profit', build: profitReport },
  { id: 'debtors', label: 'Debtor balances', key: 'reports.debtors', build: debtorsReport },
  { id: 'creditors', label: 'Creditor balances', key: 'reports.creditors', build: creditorsReport },
]

