import { useState } from 'react'
import { useOnChange } from '../utils/useOnChange.js'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { canSeeQuote } from '../auth/visibility.js'
import { quoteFinalLock } from '../data/billing.js'
import QuoteList from '../quotations/QuoteList.jsx'
import QuoteDetail from '../quotations/QuoteDetail.jsx'
import QuoteForm from '../quotations/QuoteForm.jsx'
import { emptyQuote, nextQuoteId } from '../quotations/quoteFields.js'
import { todayIso } from '../utils/format.js'
import { quoteFromJob } from '../jobs/jobFields.js'

// Switches between the quotation list, one quotation, and the add/edit form.
// A new quotation is only ever made from a job (Make a quote on the job
// page), and is prepared by whoever is logged in.
export default function Quotations({ query, branch, openId, openFilter, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  // `openId` opens one quote straight away (in the form with `openFilter.edit`).
  // `openFilter.fromJob` opens a new quote filled in from that job.
  const [view, setView] = useState(() => {
    if (openId) return { mode: openFilter?.edit ? 'edit' : 'detail', id: openId }
    if (openFilter?.fromJob) return { mode: 'new', jobId: openFilter.fromJob, visitId: openFilter.fromVisit }
    return { mode: 'list' }
  })

  // Typing in the search bar or switching branch always brings the list back.
  useOnChange([query, branch], () => setView({ mode: 'list' }))

  // Editing needs the edit permission and a quote the person can see;
  // otherwise the quote opens as it is (which says if it isn't theirs).
  const editing = view.mode === 'edit' ? data.quotations.find((q) => q.id === view.id) : null
  const canEditThis = editing && auth.can('quotes.edit') && canSeeQuote(data, auth, editing) && !quoteFinalLock(data, editing)

  if (view.mode === 'detail' || (view.mode === 'edit' && !canEditThis)) {
    return (
      <QuoteDetail
        quoteId={view.id}
        onBack={() => setView({ mode: 'list' })}
        onEdit={() => setView({ mode: 'edit', id: view.id })}
        onDeleted={() => setView({ mode: 'list' })}
        onOpenRecord={onOpenRecord}
      />
    )
  }

  if (canEditThis) {
    return (
      <QuoteForm
        initial={editing}
        isNew={false}
        onCancel={() => setView({ mode: 'detail', id: view.id })}
        onSave={(saved) => {
          data.updateQuotation(saved)
          setView({ mode: 'detail', id: saved.id })
        }}
      />
    )
  }

  const job = view.mode === 'new' ? data.jobs.find((j) => j.id === view.jobId) : null
  if (job && auth.can('quotes.create')) {
    const blank = emptyQuote(nextQuoteId(data.quotations), todayIso(), auth.user.id)
    return (
      <QuoteForm
        initial={quoteFromJob(data, job, view.visitId, blank)}
        isNew
        onCancel={() => onOpenRecord('jobs', job.id)}
        onSave={(quote) => {
          data.addQuotation(quote)
          setView({ mode: 'detail', id: quote.id })
        }}
      />
    )
  }

  return (
    <QuoteList
      query={query}
      branch={branch}
      onOpen={(id) => setView({ mode: 'detail', id })}
    />
  )
}
