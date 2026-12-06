// How invoices follow the work. Every rule that creates an invoice on its own
// lives here, and the data store runs it, so it works the same from every page.
//
//   POS sale completed  -> a paid "POS sale" invoice is created.
//
// Quotations don't create invoices on their own: invoices for quoted work are
// raised by hand in the job's Payment tab.
//
// Each function returns { invoices, notices }: the new invoice list and the
// messages for the notification bell.

import { posSaleAsInvoice, amountPaid } from './links.js'
import { nextInvoiceId, nextPaymentId } from '../invoices/invoiceFields.js'
import { formatMoney } from '../utils/format.js'

const money = (n) => formatMoney(n)

const notice = (text, invoiceId) => ({ text, module: 'invoices', recordId: invoiceId })

// --- Quotes ------------------------------------------------------------

export const advanceDescription = (quote) => `Advance payment for quotation ${quote.id}`

// Why a quote can't stop being approved, or null if it can: once the client
// has paid anything towards it, it stays approved.
export function quoteApprovalLock(data, quote) {
  const paid = data.invoices.find((i) => i.quoteId === quote.id && !i.cancelled && amountPaid(i) > 0)
  return paid ? `The client has already paid towards ${paid.id}.` : null
}

// Why a quote can't be given its new status, or null if it can. The same
// rule applies wherever the status is changed: the job page, the quotation
// page or the quote's Edit form.
//  - Only the latest version of a quote can be approved, and only one quote
//    per job at a time.
//  - Once the client has paid anything towards an approved quote, it stays
//    approved.
export function quoteStatusProblem(data, before, after) {
  if (before && before.status === after.status) return null
  if (after.status === 'Approved') {
    if (after.replacedBy) return `${after.id} has been replaced by ${after.replacedBy}. Only the latest version can be approved.`
    const other = after.jobId && data.quotations.find((q) => q.jobId === after.jobId && q.id !== after.id && q.status === 'Approved')
    if (other) return `${other.id} is already approved for this job.`
  }
  if (before?.status === 'Approved') {
    const lock = quoteApprovalLock(data, before)
    if (lock) return `Can’t change from Approved: ${lock}`
  }
  return null
}

// Why a quote can't be changed at all, or null if it can: once its final
// invoice is issued, the quote is what the client was billed for.
export function quoteFinalLock(data, quote) {
  const final = data.invoices.find((i) => i.quoteId === quote.id && i.type === 'Final' && !i.cancelled && !i.draft)
  return final ? `The final invoice ${final.id} has been issued, so ${quote.id} can’t change now.` : null
}

// The invoices that are cancelled when a quote stops being approved: the
// ones nothing has been paid on yet.
export const unpaidQuoteInvoices = (data, quoteId) =>
  data.invoices.filter((i) => i.quoteId === quoteId && !i.cancelled && i.payments.length === 0)

// --- POS ---------------------------------------------------------------

export function onSaleCompleted(data, sale) {
  const invoice = posSaleAsInvoice(sale, nextInvoiceId(data.invoices), nextPaymentId(data.invoices))
  return {
    invoices: [invoice, ...data.invoices],
    notices: [notice(`Sale ${sale.id}: invoice ${invoice.id} created and paid (${money(invoice.amount)})`, invoice.id)],
  }
}
