import { useState } from 'react'
import { Send, Check, X, RefreshCw, MessageSquareReply } from 'lucide-react'
import Card from '../components/Card.jsx'
import Badge from '../components/Badge.jsx'
import Link from '../components/RecordLink.jsx'
import StaffLink from '../components/StaffLink.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatDate, formatMoney, todayIso } from '../utils/format.js'
import { nextQuoteId } from '../quotations/quoteFields.js'
import { addDays } from '../invoices/invoiceFields.js'
import { invoicesForQuote } from '../data/links.js'
import { quoteApprovalLock } from '../data/billing.js'
import { canSeeQuote } from '../auth/visibility.js'
import { quotesForJob, quoteTotal, markLost } from './jobFields.js'

// v1, v2, v3: how far down a chain of revisions a quote is.
function versionOf(quotes, quote) {
  let v = 1
  for (let q = quote; q?.revisionOf; q = quotes.find((x) => x.id === q.revisionOf)) v += 1
  return v
}

// The job's quotes, oldest first. Only the step that fits each quote is
// offered: send a draft, record the client's answer to a sent one.
export default function JobQuotes({ job, save, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  const [answering, setAnswering] = useState(null)
  const quotes = quotesForJob(data, job.id)
  const approved = quotes.find((q) => q.status === 'Approved')
  const canSend = auth.can('quotes.send')

  const setStatus = (q, status) => data.updateQuotation({ ...q, status })

  // An approved quote can still be turned down until the client pays.
  function reject(q) {
    const unpaid = invoicesForQuote(data, q.id).filter((i) => !i.cancelled && i.payments.length === 0)
    const also = unpaid.length ? ` Its unpaid ${unpaid.length === 1 ? 'invoice' : 'invoices'} (${unpaid.map((i) => i.id).join(', ')}) will be cancelled.` : ''
    if (!window.confirm(`Mark ${q.id} as not approved?${also}`)) return
    data.rejectQuotation(q)
  }

  // "Wants changes": the quote is copied into a new draft version, and the
  // old one is marked as replaced so only the new one counts.
  function revise(q) {
    const today = todayIso()
    const copy = {
      ...q,
      id: nextQuoteId(data.quotations),
      date: today,
      validUntil: addDays(today, 30),
      status: 'Draft',
      preparedById: auth.user.id,
      revisionOf: q.id,
    }
    delete copy.replacedBy
    data.addQuotation(copy)
    data.updateQuotation({ ...q, replacedBy: copy.id })
    setAnswering(null)
    onOpenRecord('quotations', copy.id, { edit: true })
  }


  return (
    <Card
      title="Quotations"
      count={quotes.length}
    >
      {quotes.length === 0 && (
        <p className="card-empty">No quote yet. Use Make a quote at the top of the job: it’s filled in from the client, site, site visit measurements and planned materials.</p>
      )}
      <ul className="job-quotes">
        {quotes.map((q) => {
          const v = versionOf(quotes, q)
          const replaced = !!q.replacedBy
          const advance = q.status === 'Approved' ? invoicesForQuote(data, q.id).find((i) => i.type === 'Advance' && !i.cancelled) : null
          const lock = q.status === 'Approved' ? quoteApprovalLock(data, q) : null
          return (
            <li key={q.id} className={replaced ? 'is-replaced' : ''}>
              <div className="job-quote-main">
                <div>
                  <Link onClick={() => onOpenRecord('quotations', q.id)}>
                    {q.id}
                    {(v > 1 || replaced) && ` v${v}`}
                  </Link>{' '}
                  · {q.title} {replaced ? <span className="tag-replaced">Replaced by {q.replacedBy}</span> : <Badge>{q.status}</Badge>}
                  <div className="cell-sub">
                    {formatDate(q.date)} · prepared by <StaffLink id={q.preparedById} onOpenRecord={onOpenRecord} />
                  </div>
                </div>
                <strong className="job-quote-total">{formatMoney(quoteTotal(q))}</strong>
              </div>

              {!replaced && !job.lost && (
                <div className="job-quote-actions">
                  {q.status === 'Draft' && (
                    <>
                      {auth.can('quotes.edit') && canSeeQuote(data, auth, q) && (
                        <button type="button" className="btn btn-small" onClick={() => onOpenRecord('quotations', q.id, { edit: true })}>
                          Finish the quote
                        </button>
                      )}
                      {canSend && (
                        <button type="button" className="btn btn-primary btn-small" onClick={() => setStatus(q, 'Sent')}>
                          <Send size={14} strokeWidth={1.75} />
                          Mark as sent to the client
                        </button>
                      )}
                    </>
                  )}

                  {q.status === 'Sent' && canSend && answering !== q.id && (
                    <button type="button" className="btn btn-primary btn-small" onClick={() => setAnswering(q.id)}>
                      <MessageSquareReply size={14} strokeWidth={1.75} />
                      Client’s answer
                    </button>
                  )}
                  {q.status === 'Sent' && answering === q.id && (
                    <div className="answer-choices">
                      <button type="button" className="btn btn-green btn-small" disabled={!!approved} onClick={() => setStatus(q, 'Approved')}>
                        <Check size={14} strokeWidth={2} />
                        Approved
                      </button>
                      <button type="button" className="btn btn-small" onClick={() => revise(q)}>
                        <RefreshCw size={14} strokeWidth={1.75} />
                        Wants changes (new version)
                      </button>
                      <button type="button" className="btn btn-danger-ghost btn-ghost btn-small" onClick={() => setStatus(q, 'Rejected')}>
                        <X size={14} strokeWidth={2} />
                        Not approved
                      </button>
                      <button type="button" className="link-button" onClick={() => setAnswering(null)}>
                        cancel
                      </button>
                    </div>
                  )}

                  {q.status === 'Approved' && (
                    <>
                      <span className="cell-sub">
                        Approved. {advance ? (
                          <>
                            Advance invoice <Link onClick={() => onOpenRecord('invoices', advance.id)}>{advance.id}</Link>
                            {advance.draft ? ': enter the advance amount there.' : ' issued.'}
                          </>
                        ) : (
                          'Take the advance in the Payment tab.'
                        )}
                      </span>
                      {canSend && !lock && (
                        <button type="button" className="btn btn-danger-ghost btn-ghost btn-small" onClick={() => reject(q)}>
                          <X size={14} strokeWidth={2} />
                          Not approved after all
                        </button>
                      )}
                    </>
                  )}

                  {q.status === 'Rejected' && (
                    <>
                      <span className="cell-sub">Not approved.</span>
                      {auth.can('quotes.create') && (
                        <button type="button" className="btn btn-small" onClick={() => revise(q)}>
                          <RefreshCw size={14} strokeWidth={1.75} />
                          Make a new version
                        </button>
                      )}
                      <button type="button" className="btn btn-small" onClick={() => markLost(data, job, auth.user.id, 'Quote not approved')}>
                        Mark the job as lost
                      </button>
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="cell-sub job-quotes-note">Every quote here also appears in the Quotations section.</p>
    </Card>
  )
}
