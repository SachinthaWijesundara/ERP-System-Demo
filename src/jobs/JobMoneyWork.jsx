import { useState } from 'react'
import { Wallet, HandCoins, FileCheck } from 'lucide-react'
import Card from '../components/Card.jsx'
import Badge from '../components/Badge.jsx'
import Field from '../components/Field.jsx'
import Link from '../components/RecordLink.jsx'
import Modal, { ModalButtons } from '../components/Modal.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatMoney, todayIso } from '../utils/format.js'
import { invoicesForQuote, invoiceStatus, amountPaid, invoiceBalance, quoteBilling } from '../data/links.js'
import { advanceDescription } from '../data/billing.js'
import { emptyInvoice, nextInvoiceId, validateInvoice, addDays } from '../invoices/invoiceFields.js'
import { quotesForJob, jobAdvance, workState } from './jobFields.js'

const PAYMENT_KINDS = {
  Advance: { label: 'Advance payment', title: 'Advance payment' },
  Progress: { label: 'Payment', title: 'Payment' },
  Final: { label: 'Final invoice', title: 'Final invoice' },
}

// What a final invoice says: the quote, less every invoice already raised on
// it, which leaves exactly what's left to bill.
function finalLines(data, quote, billing) {
  const before = data.invoices.filter((i) => i.quoteId === quote.id && !i.cancelled && !i.draft)
  const name = (t) => (t === 'Progress' ? 'payment' : t.toLowerCase())
  return [
    { description: `Quotation ${quote.id}: ${quote.title}`, amount: billing.quoteTotal },
    ...before.map((i) => ({ description: `Less ${name(i.type)} invoice ${i.id}`, amount: -i.amount })),
  ]
}

// One invoice for the chosen quote: the advance, any other payment towards
// it, or after the handover the final invoice for everything that's left.
// The quote sets how much is left to bill.
function PaymentDialog({ quote, type, onClose }) {
  const data = useData()
  const today = todayIso()
  const billing = quoteBilling(data, quote.id)
  const isFinal = type === 'Final'
  const [form, setForm] = useState(() => ({
    ...emptyInvoice(nextInvoiceId(data.invoices), today),
    type,
    quoteId: quote.id,
    amount: isFinal ? Math.max(0, billing.remaining) : '',
    description:
      type === 'Advance'
        ? advanceDescription(quote)
        : isFinal
          ? `Final payment: balance of quotation ${quote.id}`
          : `Payment towards quotation ${quote.id}`,
  }))
  const [tried, setTried] = useState(false)
  const errors = validateInvoice(form, data.invoices, billing)
  const err = (key) => (tried ? errors[key] : undefined)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  function save() {
    setTried(true)
    if (Object.keys(errors).length) return
    data.addInvoice({
      ...form,
      amount: Number(form.amount),
      description: form.description.trim(),
      ...(isFinal ? { lines: finalLines(data, quote, billing) } : {}),
    })
    onClose()
  }

  return (
    <Modal
      title={PAYMENT_KINDS[type].title}
      subtitle={`${quote.id} · ${quote.title} · ${formatMoney(Math.max(0, billing.remaining))} left to bill`}
      onClose={onClose}
      footer={<ModalButtons onCancel={onClose} onSave={save} saveLabel="Create invoice" />}
    >
      <Field label="Amount (LKR)" error={err('amount')} hint={isFinal ? 'Everything left on the quote, after the invoices already raised.' : undefined}>
        <input type="number" inputMode="decimal" min="0" className="num" value={form.amount} onChange={set('amount')} readOnly={isFinal} autoFocus={!isFinal} />
      </Field>
      <div className="form-grid">
        <Field label="Invoice date" error={err('date')}>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value, dueDate: addDays(e.target.value, 7) })} />
        </Field>
        <Field label="Due date" error={err('dueDate')}>
          <input type="date" value={form.dueDate} onChange={set('dueDate')} />
        </Field>
      </div>
      <Field label="Description" error={err('description')} hint="Printed on the invoice.">
        <input value={form.description} onChange={set('description')} />
      </Field>
      <p className="cell-sub">This creates invoice {form.id}. Record the money on it when the client pays.</p>
    </Modal>
  )
}

// Money for the job: choose an approved quote, then take the advance or a
// payment towards it. Each makes an invoice, paid in Invoices and payments.
export function JobPayment({ job, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  const [picked, setPicked] = useState('')
  const [dialog, setDialog] = useState(null)
  const approved = quotesForJob(data, job.id).filter((q) => q.status === 'Approved')
  const quote = approved.find((q) => q.id === picked) ?? (approved.length === 1 ? approved[0] : null)
  const billing = quote ? quoteBilling(data, quote.id) : null
  const quoteInvoices = quote ? invoicesForQuote(data, quote.id).filter((i) => !i.cancelled) : []
  const paid = quoteInvoices.reduce((s, i) => s + amountPaid(i), 0)
  const hasAdvance = quoteInvoices.some((i) => i.type === 'Advance')
  const final = quoteInvoices.find((i) => i.type === 'Final')
  // The final invoice opens once the work has been handed over.
  const handedOver = workState(data, job).handedOver
  const canRaise = auth.can('invoices.raise') && !job.lost
  const advance = jobAdvance(data, job.id)
  const invoices = quotesForJob(data, job.id).flatMap((q) => invoicesForQuote(data, q.id))
  const canOpen = auth.can('invoices.view')
  const open = (id) => canOpen && onOpenRecord('invoices', id)

  return (
    <Card title="Payment">
      {approved.length === 0 ? (
        <p className="card-empty">
          Nothing is owed before a quote is approved. Once the client approves one, choose it here to take the advance or a payment.
        </p>
      ) : (
        <div className="pay-pick">
          <Field label="Quotation" hint="Only approved quotations.">
            <select value={quote?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {approved.length > 1 && <option value="">Choose a quotation…</option>}
              {approved.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.id} · {q.title} · {formatMoney(quoteBilling(data, q.id).quoteTotal)}
                </option>
              ))}
            </select>
          </Field>

          {quote && (
            <>
              <div className="billing-strip">
                <div>
                  <div className="fact-label">Quote {quote.id}</div>
                  <div className="fact-value">{formatMoney(billing.quoteTotal)}</div>
                </div>
                <div>
                  <div className="fact-label">Invoiced so far</div>
                  <div className="fact-value">{formatMoney(billing.invoiced)}</div>
                </div>
                <div>
                  <div className="fact-label">Paid so far</div>
                  <div className="fact-value">{formatMoney(paid)}</div>
                </div>
                <div>
                  <div className="fact-label">Left to bill</div>
                  <div className="fact-value">{formatMoney(Math.max(0, billing.remaining))}</div>
                </div>
              </div>
              {canRaise && (
                <div className="pay-kinds">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={hasAdvance || billing.remaining <= 0}
                    title={hasAdvance ? 'This quote already has an advance invoice.' : undefined}
                    onClick={() => setDialog('Advance')}
                  >
                    <Wallet size={15} strokeWidth={1.75} />
                    Advance payment
                  </button>
                  <button type="button" className="btn" disabled={billing.remaining <= 0} onClick={() => setDialog('Progress')}>
                    <HandCoins size={15} strokeWidth={1.75} />
                    Payment
                  </button>
                  {handedOver && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!!final || billing.remaining <= 0}
                      title={final ? `The final invoice is ${final.id}.` : undefined}
                      onClick={() => setDialog('Final')}
                    >
                      <FileCheck size={15} strokeWidth={1.75} />
                      Final invoice
                    </button>
                  )}
                  <span className="cell-sub">
                    {billing.remaining <= 0
                      ? 'The whole quote has been invoiced.'
                      : handedOver
                        ? 'Handed over: the final invoice bills everything left on the quote.'
                        : hasAdvance
                        ? 'The advance is already invoiced. Use Payment for anything more. The final invoice opens here after the handover.'
                        : 'The advance is paid before work starts; paying it confirms the job.'}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {advance?.invoice && (
        <div className={`advance-box${advance.isPaid ? ' is-paid' : ''}`}>
          <div>
            <div className="advance-title">
              Advance for {advance.quote.id} · {canOpen ? <Link onClick={() => open(advance.invoice.id)}>{advance.invoice.id}</Link> : advance.invoice.id}
            </div>
            {advance.invoice.draft ? (
              <div>No amount yet. Enter the advance the client is paying on the invoice; that issues it.</div>
            ) : (
              <div>
                <strong>{formatMoney(advance.paid)}</strong> of {formatMoney(advance.amount)} paid
                {advance.isPaid ? ' · the job is confirmed and the work is unlocked.' : ` · ${formatMoney(advance.amount - advance.paid)} still to pay. Work unlocks when it’s paid.`}
              </div>
            )}
          </div>
          {canOpen && (
            <button type="button" className="btn btn-primary btn-small" onClick={() => open(advance.invoice.id)}>
              {advance.invoice.draft ? 'Enter the advance' : advance.isPaid ? 'Open invoice' : 'Record payment'}
            </button>
          )}
        </div>
      )}

      {invoices.length > 0 && (
        <table className="table table-compact table-static job-invoices">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Quote</th>
              <th>Type</th>
              <th>Status</th>
              <th className="num">Amount</th>
              <th className="num">Paid</th>
              <th className="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td>{canOpen ? <Link onClick={() => open(i.id)}>{i.id}</Link> : i.id}</td>
                <td>{i.quoteId}</td>
                <td>{i.type === 'Progress' ? 'Payment' : i.type}</td>
                <td>
                  <Badge>{invoiceStatus(i)}</Badge>
                </td>
                <td className="num">{formatMoney(i.amount)}</td>
                <td className="num">{formatMoney(amountPaid(i))}</td>
                <td className="num">{i.draft || i.cancelled ? '—' : formatMoney(invoiceBalance(i))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {dialog && quote && <PaymentDialog quote={quote} type={dialog} onClose={() => setDialog(null)} />}
    </Card>
  )
}
