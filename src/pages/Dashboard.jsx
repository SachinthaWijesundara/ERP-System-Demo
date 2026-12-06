import { AlertTriangle, XCircle, LayoutDashboard, Plus, CalendarPlus, FileText, ShoppingBag, Send, HandCoins, Clock, Package } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import Badge from '../components/Badge.jsx'
import Link from '../components/RecordLink.jsx'
import StaffLink from '../components/StaffLink.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatDate, formatMoney, todayIso, todayLong } from '../utils/format.js'
import { ALL_BRANCHES } from '../modules.js'
import { quoteTotals } from '../quotations/quoteFields.js'
import { invoiceBalance } from '../data/links.js'
import { ChartCard, ColumnChart, BarList, StatTile, Meter, Legend } from '../dashboard/charts.jsx'
import { salesSection, moneySection, stockSection } from '../dashboard/dashboardData.js'

const SERIES_1 = 'var(--series-1)'
const SERIES_2 = 'var(--series-2)'

function ListCard({ title, subtitle, count, empty, children }) {
  return (
    <section className="card viz-card">
      <header className="card-head viz-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <div className="cell-sub">{subtitle}</div>}
        </div>
        {count !== undefined && <span className="card-count">{count}</span>}
      </header>
      <div className="card-body">{count === 0 ? <p className="card-empty">{empty}</p> : children}</div>
    </section>
  )
}

function SectionTitle({ children, note }) {
  return (
    <div className="dash-section-title">
      <h2>{children}</h2>
      {note && <span className="cell-sub">{note}</span>}
    </div>
  )
}

// --- Sales: the counter, quotes waiting for an answer, money to chase -----

function SalesBlock({ s, open, canOpen, onOpenRecord }) {
  const statusRows = s.byStatus.map((r) => ({ key: r.status, label: r.status, sub: formatMoney(r.value), value: r.count }))
  return (
    <>
      <SectionTitle note="Counter sales, quotations and payments to follow up">Sales</SectionTitle>
      <div className="dash-grid">
        <ChartCard
          className="dash-span-2"
          title="Counter sales, last 14 days"
          subtitle={`${formatMoney(s.fortnight)} in total · LKR per day`}
          table={{ columns: ['Day', 'Sales (LKR)'], rows: s.days.map((d, i) => [d.label, formatMoney(s.byDay[i])]) }}
        >
          <ColumnChart
            points={s.days.map((d) => ({ key: d.iso, label: d.label.split(' ')[0], title: formatDate(d.iso) }))}
            series={[{ name: 'Counter sales', color: SERIES_1, values: s.byDay }]}
            format={formatMoney}
            labelEvery={2}
          />
        </ChartCard>
        <ChartCard
          title="Quotations by status"
          subtitle="Number of quotes"
          table={{ columns: ['Status', 'Quotes', 'Value'], rows: s.byStatus.map((r) => [r.status, r.count, formatMoney(r.value)]) }}
        >
          <BarList rows={statusRows} format={(v) => String(v)} />
        </ChartCard>
      </div>
      <div className="dash-grid dash-grid-2">
        <ListCard
          title="Waiting for the client’s answer"
          subtitle={`${s.waiting.length} sent ${s.waiting.length === 1 ? 'quote' : 'quotes'} worth ${formatMoney(s.waitingValue)}`}
          count={s.waiting.length}
          empty="No quotes waiting for a reply."
        >
          <ul className="dash-list">
            {s.waiting.slice(0, 6).map((q) => (
              <li key={q.id}>
                <div>
                  <Link onClick={open('quotations', q.id)}>
                    {q.id} · {q.title}
                  </Link>
                  <div className="cell-sub">
                    Prepared by <StaffLink id={q.preparedById} onOpenRecord={onOpenRecord} /> · valid until {formatDate(q.validUntil)}
                  </div>
                </div>
                <span className="dash-list-value">{formatMoney(quoteTotals(q).total)}</span>
              </li>
            ))}
          </ul>
        </ListCard>
        <ListCard
          title="Payments to chase"
          subtitle="Issued invoices with money still owed, overdue first"
          count={s.toChase.length}
          empty="Nothing owed. Every issued invoice is paid."
        >
          <ul className="dash-list">
            {s.toChase.slice(0, 6).map(({ invoice, client, status }) => (
              <li key={invoice.id}>
                <div>
                  {canOpen('invoices') ? (
                    <Link onClick={open('invoices', invoice.id)}>
                      {invoice.id} · {client?.name ?? 'Walk-in'}
                    </Link>
                  ) : (
                    `${invoice.id} · ${client?.name ?? 'Walk-in'}`
                  )}
                  <div className="cell-sub">
                    {invoice.type} · due {formatDate(invoice.dueDate)}
                  </div>
                </div>
                <span className="dash-list-value">
                  {formatMoney(invoiceBalance(invoice))}
                  <Badge>{status}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </ListCard>
      </div>
    </>
  )
}

// --- Money: revenue and received --------------------------------------------

function MoneyBlock({ m }) {
  const series = [
    { name: 'Invoiced', color: SERIES_1, values: m.invoiced },
    { name: 'Received', color: SERIES_2, values: m.received },
  ]
  return (
    <>
      <SectionTitle note="Invoices issued and money received">Money</SectionTitle>
      <div className="dash-grid">
        <ChartCard
          className="dash-span-3"
          title="Invoiced and received, last 6 months"
          subtitle="LKR per month"
          legend={<Legend series={series} />}
          table={{
            columns: ['Month', 'Invoiced', 'Received'],
            rows: m.months.map((mo, i) => [mo.label, formatMoney(m.invoiced[i]), formatMoney(m.received[i])]),
          }}
        >
          <ColumnChart
            points={m.months.map((mo) => ({ key: mo.key, label: mo.label, title: `${mo.label} ${mo.key.slice(0, 4)}` }))}
            series={series}
            format={formatMoney}
          />
        </ChartCard>
      </div>
    </>
  )
}

// --- Stock: what's running out and what moved -----------------------------

function StockBlock({ st, open, branch }) {
  const series = [
    { name: 'Stock in', color: SERIES_1, values: st.ins },
    { name: 'Stock out', color: SERIES_2, values: st.outs },
  ]
  return (
    <>
      <SectionTitle note="Low stock and stock movements">Stock</SectionTitle>
      <div className="dash-grid dash-grid-2">
        <ListCard
          title="Low or out of stock"
          subtitle="In stock, against the alert level"
          count={st.low.length}
          empty="Everything is above its alert level."
        >
          <ul className="dash-list">
            {st.low.slice(0, 7).map(({ item, worst, stock }) => {
              const out = worst.status === 'Out of stock'
              return (
                <li key={item.sku} className="dash-stock">
                  <div>
                    <Link onClick={open('inventory', item.sku)}>{item.name}</Link>
                    <div className="cell-sub">
                      {item.sku}
                      {branch === ALL_BRANCHES && ` · at ${worst.branch}`}
                    </div>
                  </div>
                  <div className="dash-stock-meter">
                    <Meter value={Math.max(0, stock.available)} max={item.lowStockLevel} tone={out ? 'critical' : 'warning'} />
                    <span className={`dash-stock-state${out ? ' is-out' : ''}`}>
                      {out ? <XCircle size={13} strokeWidth={2} /> : <AlertTriangle size={13} strokeWidth={2} />}
                      {Math.max(0, stock.available)} of {item.lowStockLevel} {item.unit}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </ListCard>
        <ChartCard
          title="Stock movements, last 14 days"
          subtitle="Number of movements per day"
          legend={<Legend series={series} />}
          table={{ columns: ['Day', 'In', 'Out'], rows: st.days.map((d, i) => [d.label, st.ins[i], st.outs[i]]) }}
        >
          <ColumnChart
            points={st.days.map((d) => ({ key: d.iso, label: d.label.split(' ')[0], title: formatDate(d.iso) }))}
            series={series}
            format={(v) => `${v} ${v === 1 ? 'movement' : 'movements'}`}
            height={170}
            labelEvery={2}
          />
        </ChartCard>
      </div>
    </>
  )
}

// The dashboard shows only the sections the person's role has (set in User
// settings): Sales, Money and Stock. Everything follows the branch picked in
// the sidebar.
export default function Dashboard({ branch, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  const today = todayIso()
  const show = {
    sales: auth.can('dashboard.sales'),
    money: auth.can('dashboard.money'),
    stock: auth.can('dashboard.stock'),
  }
  const open = (module, id) => () => onOpenRecord(module, id)
  const canOpen = (module) => auth.can(`${module}.view`)

  const s = show.sales ? salesSection(data, auth, branch, today) : null
  const m = show.money ? moneySection(data, branch, today) : null
  const st = show.stock ? stockSection(data, branch, today) : null
  const where = branch === ALL_BRANCHES ? 'Both branches' : branch

  const tiles = [
    s && { icon: ShoppingBag, label: 'Counter sales today', value: formatMoney(s.todayTotal), note: `${s.todayCount} ${s.todayCount === 1 ? 'sale' : 'sales'}`, onClick: canOpen('pos') ? open('pos') : null },
    s && { icon: Send, label: 'Quotes waiting for a reply', value: String(s.waiting.length), note: formatMoney(s.waitingValue), onClick: open('quotations') },
    m && { icon: HandCoins, tone: 'good', label: 'Received this month', value: formatMoney(m.totals.receivedThisMonth), note: `${formatMoney(m.totals.invoicedThisMonth)} invoiced`, onClick: open('invoices') },
    m && {
      icon: Clock,
      label: 'Outstanding',
      value: formatMoney(m.totals.outstanding),
      note: m.totals.overdue ? `${formatMoney(m.totals.overdue)} overdue` : 'Nothing overdue',
      tone: m.totals.overdue ? 'owed' : null,
      onClick: open('invoices'),
    },
    st && { icon: Package, tone: st.low.length ? 'warn' : null, label: 'Low or out of stock', value: String(st.low.length), note: `${st.low.filter((r) => r.worst.status === 'Out of stock').length} out of stock`, onClick: open('inventory') },
  ].filter(Boolean)

  const nothing = !show.sales && !show.money && !show.stock

  return (
    <div className="dash-page" style={{ "--banner-photo": "url(/photos/banner.jpg)" }}>
      <PageHeader title={`Good day, ${auth.user.name.split(' ')[0]}`} subtitle={`${todayLong()} · ${where}`}>
        {/* Shortcuts into the New job form, with how to start already picked. */}
        {auth.can('jobs.create') && (
          <>
            <button type="button" className="btn" onClick={() => onOpenRecord('jobs', null, { newJob: 'none' })}>
              <Plus size={15} strokeWidth={2} />
              New enquiry
            </button>
            {auth.can('jobs.book') && (
              <button type="button" className="btn" onClick={() => onOpenRecord('jobs', null, { newJob: 'visit' })}>
                <CalendarPlus size={15} strokeWidth={1.75} />
                Book a site visit
              </button>
            )}
            {auth.can('quotes.create') && (
              <button type="button" className="btn btn-primary" onClick={() => onOpenRecord('jobs', null, { newJob: 'quote' })}>
                <FileText size={15} strokeWidth={1.75} />
                New quotation
              </button>
            )}
          </>
        )}
      </PageHeader>

      {nothing ? (
        <div className="no-access">
          <LayoutDashboard size={20} strokeWidth={1.5} />
          <p>Your role has no dashboard sections yet. The admin can turn them on in User settings.</p>
        </div>
      ) : (
        <div className="dashboard">
          <section className="dash-tiles">
            {tiles.map((t) => (
              <StatTile key={t.label} {...t} />
            ))}
          </section>
          {s && <SalesBlock s={s} open={open} canOpen={canOpen} onOpenRecord={onOpenRecord} />}
          {m && <MoneyBlock m={m} />}
          {st && <StockBlock st={st} open={open} branch={branch} />}
        </div>
      )}
    </div>
  )
}
