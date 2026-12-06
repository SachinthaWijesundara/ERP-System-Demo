// Connectors between the modules: Clients, Quotations, POS, Inventory and
// Invoices.
//
// Linked records store the ID of the record they belong to (a quote stores
// its clientId, an invoice its quoteId), so nothing keeps a copy of another
// module's list. These functions look the records up instead. Connections
// marked NOT CONNECTED are ready to be switched on later.
//
// `data` is the object returned by useData().

import { stockAt, canTakeOut } from '../inventory/inventoryFields.js'
import { quoteTotals } from '../quotations/quoteFields.js'
import { saleTotals } from '../pos/posFields.js'
import { todayIso } from '../utils/format.js'

// Clients -> Quotations (map connection 1)
export function quotationsForClient(data, clientId) {
  return data.quotations.filter((q) => q.clientId === clientId)
}

// Invoices and payments -> Clients (map connection 6). An invoice's client
// is its quote's client, or its POS sale's client. Cancelled ones are left out.
export function invoicesForClient(data, clientId) {
  return data.invoices.filter((i) => !i.cancelled && clientForInvoice(data, i)?.id === clientId)
}

export function amountPaid(invoice) {
  return invoice.payments.reduce((sum, p) => sum + p.amount, 0)
}

// What's still owed. A cancelled or draft invoice owes nothing.
export function invoiceBalance(invoice) {
  return invoice.cancelled || invoice.draft ? 0 : invoice.amount - amountPaid(invoice)
}

// Cancelled, Draft (not issued yet), Paid, Overdue (past the due date with
// money owed), Partly paid or Unpaid.
export function invoiceStatus(invoice) {
  if (invoice.cancelled) return 'Cancelled'
  if (invoice.draft) return 'Draft'
  const paid = amountPaid(invoice)
  if (paid >= invoice.amount) return 'Paid'
  if (invoice.dueDate && invoice.dueDate < todayIso()) return 'Overdue'
  if (paid > 0) return 'Partly paid'
  return 'Unpaid'
}

export function balanceDue(data, clientId) {
  return invoicesForClient(data, clientId).reduce((sum, i) => sum + invoiceBalance(i), 0)
}

// --- Quotations -------------------------------------------------------

// Quotations <- Clients (map connection 1). A quote stores only the client's
// ID; name, phone and sites are read from the client record.
export function clientForQuote(data, quote) {
  return data.clients.find((c) => c.id === quote.clientId)
}

// A quote belongs to the branch of the client it was made for.
export function quoteBranch(data, quote) {
  return clientForQuote(data, quote)?.branch
}

// Quotations <- Inventory (map connection 2). CONNECTED. The quote editor
// suggests these; picking one fills in unit and price and stores the item's
// SKU on the quote line. That SKU is the line's one link to Inventory.
export function productsForQuotes(data) {
  return inventoryAsQuoteProducts(data)
}

// The Inventory item a quote line was picked from, or undefined for a
// custom-made line (cabinets, counters) that isn't a stock item.
export function inventoryItemForLine(data, line) {
  return line.sku ? data.inventory.find((i) => i.sku === line.sku) : undefined
}

// The SKUs of every Inventory item used on a quote.
export function inventorySkusForQuote(data, quote) {
  return [...new Set(quote.items.map((line) => inventoryItemForLine(data, line)?.sku).filter(Boolean))]
}

// Quotations -> Invoices. A quote's invoices store its ID (`quoteId`): the
// advance, any progress invoices, and the final one.
export function invoicesForQuote(data, quoteId) {
  return quoteId ? data.invoices.filter((i) => i.quoteId === quoteId && !i.cancelled) : []
}

// --- POS --------------------------------------------------------------

// Items the counter can sell: the Inventory items, with what's available at
// the branch. CONNECTED. POS has no
// product list of its own; a sale line stores the item's SKU.
export function productsForPos(data, branch) {
  return inventoryForPos(data, branch)
}

// POS <- Clients (map connection 7, optional). CONNECTED. A sale may name a
// registered client; walk-in sales have none.
export function clientForSale(data, sale) {
  return sale.clientId ? data.clients.find((c) => c.id === sale.clientId) : undefined
}

// POS -> Inventory (map connection 8). CONNECTED. The stock movements a
// completed sale makes: one "Out" per Inventory item sold, at the sale's
// branch, put down to the cashier.
export function stockMovementsForSale(sale) {
  return sale.items
    .filter((line) => line.sku)
    .map((line) => ({
      date: sale.date,
      sku: line.sku,
      branch: sale.branch,
      type: 'Out',
      qty: line.qty,
      reference: `POS sale ${sale.id}`,
      byId: sale.cashierId,
      note: '',
    }))
}

// POS -> Invoices and payments (map connection 9). CONNECTED. Completing a
// sale creates a paid "POS sale" invoice (see billing.js). The invoice stores
// the sale's ID; this finds it from the sale's side.
export function invoiceForSale(data, sale) {
  return data.invoices.find((i) => i.saleId === sale.id)
}

// --- Inventory --------------------------------------------------------
// Inventory is the stock list. Quotations and POS both point at its
// items by SKU; the functions below look those links up from either side.

// Inventory -> Quotations (map connection 2). CONNECTED through
// productsForQuotes above.
export function inventoryAsQuoteProducts(data) {
  return data.inventory.map((i) => ({
    sku: i.sku,
    name: i.name,
    description: `${i.sku}${i.description ? `, ${i.description}` : ''}`,
    unit: i.unit,
    sellingPrice: i.sellingPrice,
  }))
}

// Inventory -> POS. Items the counter can sell at a branch, with what's
// available there (null when no branch is chosen).
export function inventoryForPos(data, branch) {
  return data.inventory.map((i) => ({
    sku: i.sku,
    name: i.name,
    category: i.category,
    unit: i.unit,
    price: i.sellingPrice,
    available: branch ? stockAt(i, branch).available : null,
  }))
}

// POS -> Inventory, the stock rule (map connection 8). CONNECTED.
// Checkout runs this before completing a sale and refuses any line that
// would need more stock than the branch has. Returns one problem per short line.
export function checkSaleAgainstStock(data, sale) {
  return sale.items
    .map((line) => {
      const item = data.inventory.find((i) => i.sku === line.sku)
      if (!item) return null
      const check = canTakeOut(item, sale.branch, line.qty)
      return check.ok ? null : { sku: line.sku, name: line.name, ...check }
    })
    .filter(Boolean)
}

// An item's cost price.
export function costPriceFor(data, sku) {
  return data.inventory.find((i) => i.sku === sku)?.costPrice ?? null
}

// Every quotation with a line for this item.
export function quotationsUsingItem(data, sku) {
  return data.quotations.flatMap((q) => q.items.filter((line) => line.sku === sku).map((line) => ({ quote: q, line })))
}

// Every counter sale of this item, newest first.
export function salesOfItem(data, sku) {
  return data.sales.flatMap((s) => s.items.filter((line) => line.sku === sku).map((line) => ({ sale: s, line })))
}

// Suppliers -> Inventory (phase 2). NOT BUILT. Goods received notes (GRN)
// from suppliers and purchase orders will record "In" movements.
export function goodsReceived() {
  return null
}

// --- Invoices and payments -----------------------------------------------

// An invoice's client: the client of its quote, or of its POS sale (none for
// a walk-in sale). The invoice stores only the quote or the sale.
export function clientForInvoice(data, invoice) {
  if (invoice.saleId) {
    const sale = data.sales.find((s) => s.id === invoice.saleId)
    return sale ? clientForSale(data, sale) : undefined
  }
  const quote = invoice.quoteId ? data.quotations.find((q) => q.id === invoice.quoteId) : undefined
  return quote ? data.clients.find((c) => c.id === quote.clientId) : undefined
}

// The quote an invoice was raised against (advance, progress, final).
export function quoteForInvoice(data, invoice) {
  return invoice.quoteId ? data.quotations.find((q) => q.id === invoice.quoteId) : undefined
}

export function saleForInvoice(data, invoice) {
  return data.sales.find((s) => s.id === invoice.saleId)
}

// An invoice belongs to the branch of its sale, or of the client.
export function invoiceBranch(data, invoice) {
  return saleForInvoice(data, invoice)?.branch ?? clientForInvoice(data, invoice)?.branch
}

// How much of an approved quote has been billed so far. The quote total is
// the contract value; issued advance and progress invoices count against it.
export function quoteBilling(data, quoteId) {
  const quote = data.quotations.find((q) => q.id === quoteId)
  const quoteTotal = quote ? quoteTotals(quote).total : 0
  const invoiced = invoicesForQuote(data, quoteId)
    .filter((i) => !i.draft)
    .reduce((sum, i) => sum + i.amount, 0)
  return { quote, quoteTotal, invoiced, remaining: quoteTotal - invoiced }
}

// Turns a completed POS sale into a paid "POS sale" invoice with one
// payment. billing.js uses it when a sale is completed.
export function posSaleAsInvoice(sale, invoiceId, paymentId) {
  const total = saleTotals(sale).total
  return {
    id: invoiceId,
    type: 'POS sale',
    quoteId: '',
    saleId: sale.id,
    date: sale.date,
    dueDate: sale.date,
    description: `Counter sale ${sale.id} at ${sale.branch}`,
    amount: total,
    draft: false,
    cancelled: false,
    payments: [
      {
        id: paymentId,
        date: sale.date,
        amount: total,
        method: sale.payment.method,
        reference: sale.payment.reference,
        receivedById: sale.cashierId,
      },
    ],
  }
}

// Invoices -> Dashboard (map connection 10). CONNECTED. Money totals for a
// branch (or both): what's owed, what's overdue, and what came in this
// month. The Invoices page and the dashboard both use it.
export function moneyTotals(data, branch, allBranches) {
  const month = todayIso().slice(0, 7)
  const list = data.invoices.filter((i) => allBranches || invoiceBranch(data, i) === branch)
  const live = list.filter((i) => !i.cancelled && !i.draft)
  const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0)
  return {
    outstanding: sum(live, invoiceBalance),
    overdue: sum(live.filter((i) => invoiceStatus(i) === 'Overdue'), invoiceBalance),
    invoicedThisMonth: sum(live.filter((i) => i.date.startsWith(month)), (i) => i.amount),
    receivedThisMonth: sum(live, (i) => sum(i.payments.filter((p) => p.date.startsWith(month)), (p) => p.amount)),
  }
}

// --- Staff -------------------------------------------------------------

// Staff -> every module. Every person named anywhere is a registered staff
// member, stored by staff ID: a site visit, a quote's preparer, a sale's cashier, a payment's
// receiver, a cash-up, a stock movement. This gathers one person's work.
export function workForStaff(data, person) {
  const id = person.id
  return {
    quotes: data.quotations.filter((q) => q.preparedById === id),
    sales: data.sales.filter((s) => s.cashierId === id),
    payments: data.invoices.flatMap((i) =>
      i.cancelled ? [] : i.payments.filter((p) => p.receivedById === id).map((p) => ({ ...p, invoiceId: i.id })),
    ),
    cashUps: data.cashUps.filter((c) => c.closedById === id),
    movements: data.movements.filter((m) => m.byId === id),
  }
}
