import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { stockMovementsForSale, invoiceForSale } from './links.js'
import { onSaleCompleted, quoteApprovalLock, quoteFinalLock, quoteStatusProblem } from './billing.js'
import { linkedQuote, materialsFromQuote } from '../jobs/jobFields.js'
import { nextMovementId, movementDelta } from '../inventory/inventoryFields.js'
import { nowTime } from '../pos/posFields.js'
import { todayIso } from '../utils/format.js'
import { DEFAULT_ROLES, withNewPermissions } from '../auth/permissions.js'
import clientsSeed from './clients.json'
import quotationsSeed from './quotations.json'
import invoicesSeed from './invoices.json'
import salesSeed from './sales.json'
import cashUpsSeed from './cashups.json'
import inventorySeed from './inventory.json'
import movementsSeed from './movements.json'
import staffSeed from './staff.json'
import jobsSeed from './jobs.json'

// One shared store for every module. The JSON files are the starting data.
// Changes are kept in this browser (localStorage), so new staff accounts,
// sales and edits survive a page refresh; "Reset demo data" in User settings
// goes back to the JSON files.
const DataContext = createContext(null)

const STORAGE_KEY = 'immense-home-demo'
const STORAGE_VERSION = 7

const SEEDS = {
  clients: clientsSeed,
  quotations: quotationsSeed,
  invoices: invoicesSeed,
  sales: salesSeed,
  cashUps: cashUpsSeed,
  inventory: inventorySeed,
  movements: movementsSeed,
  staff: staffSeed,
  jobs: jobsSeed,
  roles: DEFAULT_ROLES,
  notifications: [],
}

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return saved?.version === STORAGE_VERSION ? saved.data : null
  } catch {
    return null
  }
}

// Files picked from the computer only live in this page's memory, so their
// links can't be saved; the file record stays, without the picture.
const withoutBlobs = (value) =>
  JSON.parse(JSON.stringify(value, (key, v) => (key === 'url' && typeof v === 'string' && v.startsWith('blob:') ? null : v)))

export function DataProvider({ children }) {
  const [saved] = useState(loadSaved)
  const start = (key) => saved?.[key] ?? SEEDS[key]

  const [clients, setClients] = useState(() => start('clients'))
  const [quotations, setQuotations] = useState(() => start('quotations'))
  const [invoices, setInvoices] = useState(() => start('invoices'))
  const [sales, setSales] = useState(() => start('sales'))
  const [cashUps, setCashUps] = useState(() => start('cashUps'))
  const [inventory, setInventory] = useState(() => start('inventory'))
  const [movements, setMovements] = useState(() => start('movements'))
  const [staff, setStaff] = useState(() => start('staff'))
  const [jobs, setJobs] = useState(() => start('jobs'))
  const [roles, setRoles] = useState(() => withNewPermissions(start('roles')))
  const [notifications, setNotifications] = useState(() => start('notifications'))

  // The staff member signed in right now. Records the system makes on its own
  // (stock movements, invoices) are put down to them. Set by the sign-in.
  const actor = useRef('')

  // Save everything after each change.
  useEffect(() => {
    try {
      const data = { clients, quotations, invoices, sales, cashUps, inventory, movements, staff, jobs, roles, notifications }
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, data: withoutBlobs(data) }))
    } catch {
      // Storage full or blocked: the demo still works, it just won't remember.
    }
  }, [clients, quotations, invoices, sales, cashUps, inventory, movements, staff, jobs, roles, notifications])

  // The current data, for the billing rules to read.
  const snapshot = (patch = {}) => ({ clients, quotations, invoices, sales, inventory, ...patch })

  // Saves what a billing rule decided and rings the notification bell.
  function applyBilling({ invoices: next, notices }) {
    if (next !== invoices) setInvoices(next)
    if (notices.length) {
      const at = `${todayIso()} ${nowTime()}`
      setNotifications((list) => [
        ...notices.map((n, i) => ({ ...n, id: `${Date.now()}-${i}`, at, read: false })),
        ...list,
      ])
    }
  }

  // Saving a job's quote also updates the job's planned materials, so the
  // Design & materials tab always shows what the quote has on it. A quote
  // that stops being the one they follow (rejected, say) leaves its lines on
  // the job as the plan for the next quote.
  function syncJobMaterials(quote, list) {
    if (!quote.jobId) return
    const linkedNow = linkedQuote({ quotations: list }, quote.jobId)?.id === quote.id
    const linkedBefore = linkedQuote({ quotations }, quote.jobId)?.id === quote.id
    if (!linkedNow && !linkedBefore) return
    setJobs((all) => all.map((j) => (j.id === quote.jobId ? { ...j, materials: materialsFromQuote({ inventory }, quote, j.materials) } : j)))
  }

  // Every change to a saved quote comes through here, so the status rules
  // hold wherever it's changed. A quote that stops being approved has its
  // unpaid invoices cancelled: nothing is owed on it any more.
  function saveQuotation(quote) {
    const before = quotations.find((q) => q.id === quote.id)
    if (before && quoteFinalLock(snapshot(), before)) return
    if (quoteStatusProblem(snapshot(), before, quote)) return
    const list = quotations.map((q) => (q.id === quote.id ? quote : q))
    setQuotations((all) => all.map((q) => (q.id === quote.id ? quote : q)))
    if (before?.status === 'Approved' && quote.status !== 'Approved') {
      setInvoices((all) => all.map((i) => (i.quoteId === quote.id && !i.cancelled && i.payments.length === 0 ? { ...i, cancelled: true } : i)))
    }
    syncJobMaterials(quote, list)
  }

  // Logs stock movements and changes each branch's on-hand figure to match.
  // A movement without a person is put down to whoever is signed in.
  function recordMovements(list) {
    if (!list.length) return
    let ids = movements
    const withIds = list.map((m) => {
      const movement = { ...m, byId: m.byId || actor.current, id: nextMovementId(ids) }
      ids = [movement, ...ids]
      return movement
    })
    setMovements((all) => [...withIds.reverse(), ...all])
    setInventory((items) =>
      items.map((i) => {
        const mine = withIds.filter((m) => m.sku === i.sku)
        if (!mine.length) return i
        const stock = { ...i.stock }
        mine.forEach((m) => {
          stock[m.branch] = (stock[m.branch] ?? 0) + movementDelta(m)
        })
        return { ...i, stock }
      }),
    )
  }

  const value = {
    staff,
    jobs,
    roles,
    inventory,
    movements,
    clients,
    quotations,
    invoices,
    sales,
    cashUps,
    notifications,

    setActor(staffId) {
      actor.current = staffId
    },

    // --- Clients ---
    addClient(client) {
      setClients((list) => [client, ...list])
    },
    updateClient(client) {
      setClients((list) => list.map((c) => (c.id === client.id ? client : c)))
    },
    deleteClient(clientId) {
      setClients((list) => list.filter((c) => c.id !== clientId))
    },

    // --- Quotations ---
    addQuotation(quote) {
      if (quoteStatusProblem(snapshot(), null, quote)) return
      const list = [quote, ...quotations]
      setQuotations((all) => [quote, ...all])
      syncJobMaterials(quote, list)
    },
    updateQuotation: saveQuotation,
    // The client turned down a quote, even after approving it, as long as
    // they haven't paid anything towards it.
    rejectQuotation(quote) {
      saveQuotation({ ...quote, status: 'Rejected' })
    },
    // A lost job: its approved quote is no longer approved and the unpaid
    // invoices on it are cancelled. Not allowed once the client has paid
    // towards it. Returns the reason it can't be done, or null.
    markJobLost(job, lost) {
      const approved = quotations.filter((q) => q.jobId === job.id && q.status === 'Approved')
      const lock = approved.map((q) => quoteApprovalLock(snapshot(), q)).find(Boolean)
      if (lock) return lock
      approved.forEach((q) => saveQuotation({ ...q, status: 'Rejected' }))
      setJobs((all) => all.map((j) => (j.id === job.id ? { ...j, lost } : j)))
      return null
    },
    deleteQuotation(quoteId) {
      setQuotations((list) => list.filter((q) => q.id !== quoteId))
    },

    // --- POS ---
    // A finished counter sale: save it, take the items out of stock, and
    // create its paid invoice.
    completeSale(sale) {
      setSales((list) => [sale, ...list])
      recordMovements(stockMovementsForSale(sale))
      applyBilling(onSaleCompleted(snapshot(), sale))
    },
    // Voiding a sale puts its items back in stock and cancels its invoice
    // (the money is handed back). The sale stays on record, marked void.
    voidSale(saleId, reason) {
      const sale = sales.find((s) => s.id === saleId)
      if (!sale || sale.voided) return
      const today = todayIso()
      setSales((list) =>
        list.map((s) => (s.id === saleId ? { ...s, voided: { on: today, byId: actor.current, reason } } : s)),
      )
      recordMovements(
        stockMovementsForSale(sale).map((m) => ({ ...m, type: 'In', date: today, byId: '', reference: `Void of sale ${sale.id}` })),
      )
      const invoice = invoiceForSale({ invoices }, sale)
      if (invoice) setInvoices((list) => list.map((i) => (i.id === invoice.id ? { ...i, cancelled: true } : i)))
    },
    addCashUp(cashUp) {
      setCashUps((list) => [cashUp, ...list])
    },

    // --- Invoices ---
    addInvoice(invoice) {
      setInvoices((list) => [invoice, ...list])
    },
    updateInvoice(invoice) {
      setInvoices((list) => list.map((i) => (i.id === invoice.id ? invoice : i)))
    },

    markNotificationsRead() {
      setNotifications((list) => list.map((n) => ({ ...n, read: true })))
    },

    // --- Inventory ---
    addItem(item) {
      setInventory((list) => [...list, item])
    },
    updateItem(item) {
      setInventory((list) => list.map((i) => (i.sku === item.sku ? item : i)))
    },
    deleteItem(sku) {
      setInventory((list) => list.filter((i) => i.sku !== sku))
    },
    recordMovements,
    // Logs one stock movement and changes that branch's on-hand figure.
    recordMovement(movement) {
      recordMovements([movement])
    },

    // --- Staff and roles (User settings, admin only) ---
    // --- Jobs: the enquiry record (site visits, design, quotes) ---
    addJob(job) {
      setJobs((list) => [job, ...list])
    },
    updateJob(job) {
      setJobs((list) => list.map((j) => (j.id === job.id ? job : j)))
    },

    addStaff(person) {
      setStaff((list) => [...list, person])
    },
    updateStaff(person) {
      setStaff((list) => list.map((p) => (p.id === person.id ? person : p)))
    },
    saveRole(role) {
      setRoles((list) => (list.some((r) => r.id === role.id) ? list.map((r) => (r.id === role.id ? role : r)) : [...list, role]))
    },
    deleteRole(roleId) {
      setRoles((list) => list.filter((r) => r.id !== roleId || r.locked))
    },

    // Back to the JSON files: every change made in the app is lost.
    resetDemoData() {
      localStorage.removeItem(STORAGE_KEY)
      setClients(SEEDS.clients)
      setQuotations(SEEDS.quotations)
      setInvoices(SEEDS.invoices)
      setSales(SEEDS.sales)
      setCashUps(SEEDS.cashUps)
      setInventory(SEEDS.inventory)
      setMovements(SEEDS.movements)
      setStaff(SEEDS.staff)
      setJobs(SEEDS.jobs)
      setRoles(SEEDS.roles)
      setNotifications([])
    },
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}
