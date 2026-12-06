import { useState } from 'react'
import { useOnChange } from '../utils/useOnChange.js'
import JobList from '../jobs/JobList.jsx'
import JobDetail from '../jobs/JobDetail.jsx'
import NewJob from '../jobs/NewJob.jsx'

// Switches between the job list, one job, and the New job form.
// `openId` opens one job straight away, e.g. from a quotation's page.
// `openFilter.newJob` opens the New job form with how to start already picked
// (the dashboard's shortcuts).
export default function Jobs({ query, branch, openId, openFilter, onOpenRecord }) {
  const [view, setView] = useState(
    openId ? { mode: 'detail', id: openId } : openFilter?.newJob ? { mode: 'new', start: openFilter.newJob } : { mode: 'list' },
  )

  // Typing in the search bar or switching branch brings the list back.
  useOnChange([query, branch], () => setView({ mode: 'list' }))

  if (view.mode === 'detail') {
    return (
      <JobDetail
        key={view.id}
        jobId={view.id}
        openSection={view.section}
        onBack={() => setView({ mode: 'list' })}
        onOpenRecord={onOpenRecord}
      />
    )
  }

  if (view.mode === 'new') {
    return (
      <NewJob
        branch={branch}
        start={view.start}
        onCancel={() => setView({ mode: 'list' })}
        onCreated={(id, next) => {
          // "Start with a quote" goes straight to the quote form.
          if (next === 'quote') onOpenRecord('quotations', null, { fromJob: id })
          else setView({ mode: 'detail', id, section: next === 'visit' ? 'visit' : undefined })
        }}
      />
    )
  }

  return <JobList query={query} branch={branch} onOpen={(id) => setView({ mode: 'detail', id })} onNew={() => setView({ mode: 'new' })} />
}
