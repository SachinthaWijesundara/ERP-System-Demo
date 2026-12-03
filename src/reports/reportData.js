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
import { visibleProjects, visibleClients } from '../auth/visibility.js'
import {
  quoteForProject,
  projectBranch,
  clientForProject,
  clientForInvoice,
  projectForInvoice,
  invoiceBranch,
  invoicesForProject,
  amountPaid,
  invoiceBalance,
  materialInfo,
  projectExtrasCharged,
  costPriceFor,
} from '../data/links.js'
import { staffName } from '../components/StaffLink.jsx'
import { quoteTotals } from '../quotations/quoteFields.js'
import { saleTotals, lineTotal, PAYMENT_METHODS as POS_METHODS } from '../pos/posFields.js'
import { PAYMENT_METHODS } from '../invoices/invoiceFields.js'
import { isCompleted, currentStageLabel } from '../projects/projectFields.js'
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
    : [`Your role only sees its own ${what === 'projects' ? 'projects' : 'clients'}, so only those are included here.`]
}

// --- Sales -----------------------------------------------------------------

export function salesReport(data, ctx) {
  const p = ctx.period
  const sales = data.sales.filter((s) => inBranch(ctx, s.branch) && inPeriod(s.date, p))
  const live = sales.filter((s) => !s.voided)
  const voided = sales.filter((s) => s.voided)
  const projectInvoices = data.invoices.filter(
    (i) => i.type !== 'POS sale' && !i.draft && !i.cancelled && inPeriod(i.date, p) && inBranch(ctx, invoiceBranch(data, i)),
  )
  const payments = data.invoices
    .filter((i) => !i.cancelled && inBranch(ctx, invoiceBranch(data, i)))
    .flatMap((i) => i.payments.filter((pay) => inPeriod(pay.date, p)).map((pay) => ({ ...pay, invoice: i })))

  const counterTotal = sum(live, (s) => saleTotals(s).total)
  const counterDiscount = sum(live, (s) => saleTotals(s).discount)
  const projectTotal = sum(projectInvoices, (i) => i.amount)
  const received = sum(payments, (pay) => pay.amount)

  // By day when the period is a month or less, otherwise by month.
  const dates = [...live.map((s) => s.date), ...projectInvoices.map((i) => i.date)]
  const span = p.from && p.to ? (new Date(p.to) - new Date(p.from)) / 86400000 : Infinity
  const byDay = span <= 31
  const keyOf = (d) => (byDay ? d : d.slice(0, 7))
  const keys = [...new Set(dates.map(keyOf))].sort()
  const labelOf = (k) => (byDay ? formatDate(k) : `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`)
  const timeRows = keys.map((k) => {
    const c = sum(live.filter((s) => keyOf(s.date) === k), (s) => saleTotals(s).total)
    const pr = sum(projectInvoices.filter((i) => keyOf(i.date) === k), (i) => i.amount)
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

  const invoiceRows = [...projectInvoices]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((i) => {
      const project = projectForInvoice(data, i)
      return [i.id, i.date, i.type, clientForInvoice(data, i)?.name ?? '—', project ? `${project.id} ${project.name}` : i.quoteId, i.amount, amountPaid(i), invoiceBalance(i)]
    })

  const methodRows = PAYMENT_METHODS.map((m) => {
    const mine = payments.filter((pay) => pay.method === m)
    return [m, mine.length, sum(mine, (pay) => pay.amount)]
  }).filter((r) => r[1] > 0)

  const voidRows = voided.map((s) => [s.id, s.date, s.branch, saleTotals(s).total, staffName(data, s.voided.byId), s.voided.reason])

  return {
    title: 'Sales report',
    about: 'Counter sales and project invoices in the period, and the money that came in.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Counter sales', value: counterTotal, type: 'money', note: `${live.length} sales, after ${formatMoney(counterDiscount)} discounts` },
      { label: 'Project invoices issued', value: projectTotal, type: 'money', note: `${projectInvoices.length} advance, progress and final invoices` },
      { label: 'Total sales', value: counterTotal + projectTotal, type: 'money', note: 'Counter sales + project invoices' },
      { label: 'Money received', value: received, type: 'money', note: `${payments.length} payments on any invoice, dated in the period` },
    ],
    notes: [
      'A sale counts when it is rung up at the counter or invoiced, not when the money comes in. Money received is shown on its own, by the date each payment was recorded.',
      'Counter sales are completed POS sales dated in the period, after line discounts. Voided sales are left out and listed at the end.',
      'Project invoices are advance, progress and final invoices issued in the period. Drafts aren’t counted (an advance with no amount yet, or a final invoice before handover), because nothing is owed on them yet.',
      'Each POS sale also creates a paid invoice. It is counted once, as a counter sale, never twice.',
      'Amounts include VAT where a quotation charges it. VAT isn’t split out.',
    ],
    sections: [
      {
        title: byDay ? 'Sales by day' : 'Sales by month',
        columns: [{ label: byDay ? 'Day' : 'Month', type: 'text' }, { label: 'Counter sales (no.)', type: 'number' }, { label: 'Counter sales', type: 'money' }, { label: 'Project invoices', type: 'money' }, { label: 'Total', type: 'money' }],
        rows: timeRows,
        total: ['Total', live.length, counterTotal, projectTotal, counterTotal + projectTotal],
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
        title: 'Project invoices issued',
        columns: [{ label: 'Invoice', type: 'text' }, { label: 'Date', type: 'date' }, { label: 'Type', type: 'text' }, { label: 'Client', type: 'text' }, { label: 'Project or quote', type: 'text' }, { label: 'Amount', type: 'money' }, { label: 'Paid', type: 'money' }, { label: 'Balance', type: 'money' }],
        rows: invoiceRows,
        total: ['Total', null, '', '', '', projectTotal, sum(projectInvoices, amountPaid), sum(projectInvoices, invoiceBalance)],
        empty: 'No project invoices issued in this period.',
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

// --- Project costing --------------------------------------------------------

// What a project costs, line by line, and how much of it is already spent.
// Materials marked Issued are used; Reserved or Pending are still to come.
function projectCosts(data, project) {
  const lines = project.materials.map((m) => {
    const info = materialInfo(data, m)
    return {
      kind: info.item ? 'Stock material' : 'Custom material',
      description: info.name,
      qty: Number(m.qty),
      unit: info.unit,
      unitCost: info.cost,
      cost: Number(m.qty) * info.cost,
      status: m.status,
      spent: m.status === 'Issued',
    }
  })
  project.stages.installation.costs.forEach((c) =>
    lines.push({ kind: 'Installation', description: c.description || 'Installation cost', qty: null, unit: '', unitCost: null, cost: Number(c.amount) || 0, status: 'Entered', spent: true }),
  )
  const materials = sum(lines.filter((l) => l.kind !== 'Installation'), (l) => l.cost)
  const installation = sum(lines.filter((l) => l.kind === 'Installation'), (l) => l.cost)
  return {
    lines,
    stock: sum(lines.filter((l) => l.kind === 'Stock material'), (l) => l.cost),
    custom: sum(lines.filter((l) => l.kind === 'Custom material'), (l) => l.cost),
    installation,
    total: materials + installation,
    spent: sum(lines.filter((l) => l.spent), (l) => l.cost),
    toCome: sum(lines.filter((l) => !l.spent), (l) => l.cost),
  }
}

function projectsInScope(data, ctx) {
  return visibleProjects(data, ctx.auth)
    .filter((p) => inBranch(ctx, projectBranch(data, p)) && inPeriod(p.startDate, ctx.period))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
}

const projectStatus = (p) => (isCompleted(p) ? 'Completed' : `In progress: ${currentStageLabel(p)}`)

export function costingReport(data, ctx) {
  const projects = projectsInScope(data, ctx)
  const costs = projects.map((p) => ({ project: p, c: projectCosts(data, p) }))
  const t = (fn) => sum(costs, ({ c }) => fn(c))

  return {
    title: 'Project costing report',
    about: 'What each project costs: materials and installation, and how much is already spent.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Projects', value: projects.length, type: 'number', note: `${projects.filter(isCompleted).length} completed` },
      { label: 'Total cost', value: t((c) => c.total), type: 'money', note: 'Materials + installation' },
      { label: 'Spent so far', value: t((c) => c.spent), type: 'money', note: 'Issued materials + installation costs' },
      { label: 'Still to come', value: t((c) => c.toCome), type: 'money', note: 'Materials reserved or pending' },
    ],
    notes: [
      'Projects are included by their start date: a project counts in the period it started in.',
      'Stock materials are costed at Inventory’s current cost price. The system doesn’t keep the price paid at the time, so if a cost price changes, the cost of older projects changes with it.',
      'Custom materials use the unit cost entered on the project.',
      'Installation costs are the lines entered on each project’s Installation stage (wages, transport and so on). They count as spent once entered.',
      '“Still to come” is materials marked Reserved or Pending: planned, not yet taken from the store.',
      'Not included: salaries, rent, utilities and other overheads, unless they were entered as installation costs on a project.',
      ...ownNote(ctx, 'projects'),
    ],
    sections: [
      {
        title: 'Cost by project',
        columns: [
          { label: 'Project', type: 'text' },
          { label: 'Client', type: 'text' },
          { label: 'Branch', type: 'text' },
          { label: 'Status', type: 'text' },
          { label: 'Stock materials', type: 'money' },
          { label: 'Custom materials', type: 'money' },
          { label: 'Installation', type: 'money' },
          { label: 'Total cost', type: 'money' },
          { label: 'Spent so far', type: 'money' },
          { label: 'Still to come', type: 'money' },
        ],
        rows: costs.map(({ project: p, c }) => [`${p.id} ${p.name}`, clientForProject(data, p)?.name ?? '—', projectBranch(data, p) ?? '—', projectStatus(p), c.stock, c.custom, c.installation, c.total, c.spent, c.toCome]),
        total: ['Total', '', '', '', t((c) => c.stock), t((c) => c.custom), t((c) => c.installation), t((c) => c.total), t((c) => c.spent), t((c) => c.toCome)],
        empty: 'No projects started in this period.',
      },
      {
        title: 'Every cost line',
        intro: 'The lines that make up the totals above, project by project.',
        columns: [
          { label: 'Project', type: 'text' },
          { label: 'Kind', type: 'text' },
          { label: 'Description', type: 'text' },
          { label: 'Qty', type: 'number' },
          { label: 'Unit', type: 'text' },
          { label: 'Unit cost', type: 'money' },
          { label: 'Cost', type: 'money' },
          { label: 'Status', type: 'text' },
        ],
        rows: costs.flatMap(({ project: p, c }) => c.lines.map((l) => [p.id, l.kind, l.description, l.qty, l.unit, l.unitCost, l.cost, l.status])),
        total: ['Total', '', '', null, '', null, t((c) => c.total), ''],
        empty: 'No projects started in this period.',
      },
    ],
  }
}

// --- Project profit and profit summary ----------------------------------------

export function profitReport(data, ctx) {
  const projects = projectsInScope(data, ctx)
  const rows = projects.map((p) => {
    const quote = quoteForProject(data, p)
    const quoteTotal = quote ? quoteTotals(quote).total : 0
    const extras = projectExtrasCharged(data, p)
    const income = quoteTotal + extras
    const cost = projectCosts(data, p).total
    const invoices = invoicesForProject(data, p.id).filter((i) => !i.draft)
    const invoiced = sum(invoices, (i) => i.amount)
    const paid = sum(invoices, amountPaid)
    return { p, quoteTotal, extras, income, cost, profit: income - cost, invoiced, paid, toCollect: income - paid }
  })
  const done = rows.filter((r) => isCompleted(r.p))
  const open = rows.filter((r) => !isCompleted(r.p))
  const t = (list, key) => sum(list, (r) => r[key])

  // Counter sales in the period, at today's Inventory cost prices.
  const sales = data.sales.filter((s) => !s.voided && inBranch(ctx, s.branch) && inPeriod(s.date, ctx.period))
  const counterIncome = sum(sales, (s) => saleTotals(s).total)
  const counterCost = sum(sales, (s) => sum(s.items, (line) => Number(line.qty) * (costPriceFor(data, line.sku) ?? 0)))

  const income = t(rows, 'income') + counterIncome
  const cost = t(rows, 'cost') + counterCost

  const summaryRow = (label, inc, cst, basis) => [label, inc, cst, inc - cst, pct(inc - cst, inc), basis]

  return {
    title: 'Project profit report',
    about: 'Income against cost for each project, with a profit summary that also covers counter sales.',
    scope: scopeLine(ctx),
    fileTag: fileTag(ctx),
    tiles: [
      { label: 'Income', value: income, type: 'money', note: 'Projects + counter sales' },
      { label: 'Cost', value: cost, type: 'money', note: 'Materials, installation, goods sold' },
      { label: 'Gross profit', value: income - cost, type: 'money', note: 'Before overheads' },
      { label: 'Margin', value: pct(income - cost, income), type: 'percent', note: 'Gross profit ÷ income' },
    ],
    notes: [
      'Projects are included by their start date. Counter sales are included by their sale date.',
      'Project income = the quotation total (after its discount, including any VAT) + extras charged to the client (materials and work ticked “Charge client”).',
      'Project cost = the project costing report’s total: stock materials at current Inventory cost price, custom materials at their entered cost, and installation costs.',
      'Completed projects show their final profit. Projects in progress show the profit expected from what’s entered so far; more costs or extras may still be added.',
      'Counter sales profit = sales after discounts − the goods’ cost at current Inventory cost price (cost isn’t stored per sale). Voided sales are left out.',
      'This is gross profit. Salaries, rent, utilities and other overheads aren’t recorded in the system, so they aren’t taken off.',
      'VAT charged on a quotation is counted as income here. If it’s paid over to the government, take it off.',
      ...ownNote(ctx, 'projects'),
    ],
    sections: [
      {
        title: 'Profit summary',
        columns: [{ label: 'Source', type: 'text' }, { label: 'Income', type: 'money' }, { label: 'Cost', type: 'money' }, { label: 'Gross profit', type: 'money' }, { label: 'Margin', type: 'percent' }, { label: 'Basis', type: 'text' }],
        rows: [
          summaryRow(`Completed projects (${done.length})`, t(done, 'income'), t(done, 'cost'), 'Final'),
          summaryRow(`Projects in progress (${open.length})`, t(open, 'income'), t(open, 'cost'), 'Expected'),
          summaryRow(`Counter sales (${sales.length})`, counterIncome, counterCost, 'Current cost prices'),
        ],
        total: summaryRow('Total', income, cost, ''),
        empty: 'Nothing in this period.',
      },
      {
        title: 'Profit by project',
        columns: [
          { label: 'Project', type: 'text' },
          { label: 'Status', type: 'text' },
          { label: 'Quote total', type: 'money' },
          { label: 'Extras charged', type: 'money' },
          { label: 'Income', type: 'money' },
          { label: 'Cost', type: 'money' },
          { label: 'Profit', type: 'money' },
          { label: 'Margin', type: 'percent' },
          { label: 'Invoiced so far', type: 'money' },
          { label: 'Paid so far', type: 'money' },
          { label: 'Still to collect', type: 'money' },
        ],
        rows: rows.map((r) => [`${r.p.id} ${r.p.name}`, projectStatus(r.p), r.quoteTotal, r.extras, r.income, r.cost, r.profit, pct(r.profit, r.income), r.invoiced, r.paid, r.toCollect]),
        total: ['Total', '', t(rows, 'quoteTotal'), t(rows, 'extras'), t(rows, 'income'), t(rows, 'cost'), t(rows, 'profit'), pct(t(rows, 'profit'), t(rows, 'income')), t(rows, 'invoiced'), t(rows, 'paid'), t(rows, 'toCollect')],
        empty: 'No projects started in this period.',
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
  // Not owed yet, but billed later: draft final invoices on live projects.
  const toBill = data.invoices.filter(
    (i) => i.type === 'Final' && i.draft && !i.cancelled && clientIds.has(clientForInvoice(data, i)?.id),
  )

  return {
    title: 'Debtor balances',
    about: 'What clients owe the studio today, and how long it has been overdue.',
    scope: scopeLine(ctx, { usesPeriod: false }),
    fileTag: fileTag(ctx, { usesPeriod: false }),
    tiles: [
      { label: 'Owed by clients', value: total, type: 'money', note: `${open.length} open invoices` },
      { label: 'Overdue', value: overdue, type: 'money', note: 'Past the due date' },
      { label: 'Clients owing', value: owing.length, type: 'number', note: `${owing.filter((o) => o.buckets.slice(1).some((v) => v > 0)).length} with overdue amounts` },
      { label: 'Still to bill at handover', value: sum(toBill, (i) => i.amount), type: 'money', note: `${toBill.length} draft final invoices, not owed yet` },
    ],
    notes: [
      `Balances are as of today, ${formatDate(ctx.today)}. The period filter doesn’t apply: a balance is what’s owed now, whenever it was invoiced.`,
      'Only issued invoices count. Drafts aren’t owed yet: an advance with no amount entered, or a final invoice before handover. Final drafts are shown separately as “still to bill”.',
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
      {
        title: 'Still to bill: draft final invoices',
        intro: 'Not owed yet. Each is issued when its project’s handover is marked done, and the amount can still change.',
        columns: [{ label: 'Invoice', type: 'text' }, { label: 'Client', type: 'text' }, { label: 'Project', type: 'text' }, { label: 'Amount so far', type: 'money' }],
        rows: toBill.map((i) => {
          const project = projectForInvoice(data, i)
          return [i.id, clientForInvoice(data, i)?.name ?? '—', project ? `${project.id} ${project.name}` : i.quoteId, i.amount]
        }),
        total: toBill.length ? ['Total', '', '', sum(toBill, (i) => i.amount)] : null,
        empty: 'No draft final invoices.',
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

