import { useState } from 'react'
import { Plus, FolderKanban } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatDate, formatMoney } from '../utils/format.js'
import { ALL_BRANCHES } from '../modules.js'
import { visibleJobs, jobStatus, nextStep, clientForJob, jobBranch, currentQuote, quoteTotal, jobCoverPhoto } from './jobFields.js'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'presale', label: 'Before payment' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'done', label: 'Completed' },
  { key: 'lost', label: 'Lost' },
]

function inFilter(status, key) {
  if (key === 'all') return true
  if (key === 'presale') return status.phase === 'presale'
  if (key === 'confirmed') return status.phase === 'confirmed' && status.key !== 'done'
  if (key === 'done') return status.key === 'done'
  return status.key === 'lost'
}

// Every job, newest first. Each row says where the job is and what to do next.
export default function JobList({ query, branch, onOpen, onNew }) {
  const data = useData()
  const auth = useAuth()
  const [filter, setFilter] = useState('presale')
  const canCreate = auth.can('jobs.create')
  const seesQuotes = auth.can('quotes.view')

  const q = query.trim().toLowerCase()
  const rows = visibleJobs(data, auth, branch)
    .map((job) => ({ job, status: jobStatus(data, job), client: clientForJob(data, job), quote: currentQuote(data, job.id) }))
    .filter(({ job, client, quote }) =>
      !q ? true : [job.id, job.title, job.wants, client?.name ?? '', client?.id ?? '', quote?.id ?? ''].some((t) => t.toLowerCase().includes(q)),
    )
  const shown = rows.filter((r) => inFilter(r.status, filter))

  return (
    <>
      <PageHeader
        title="Jobs"
        subtitle={`Every enquiry from the first call to handover${branch === ALL_BRANCHES ? ', both branches' : ` · ${branch}`}`}
      >
        {canCreate && (
          <button type="button" className="btn btn-primary" onClick={onNew}>
            <Plus size={15} strokeWidth={2} />
            New job
          </button>
        )}
      </PageHeader>

      <div className="toolbar">
        <div className="tabs">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" className={`tab${filter === f.key ? ' is-active' : ''}`} onClick={() => setFilter(f.key)}>
              {f.label}
              <span className="tab-count">{rows.filter((r) => inFilter(r.status, f.key)).length}</span>
            </button>
          ))}
        </div>
        {q && <span className="toolbar-note">Results for “{query.trim()}”</span>}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Client</th>
              {branch === ALL_BRANCHES && <th>Branch</th>}
              <th>Where it is</th>
              <th>Next step</th>
              {seesQuotes && <th className="num">Quote</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ job, status, client, quote }) => (
              <tr key={job.id} onClick={() => onOpen(job.id)}>
                <td>
                  <div className="cell-with-thumb">
                    <span className="job-thumb">
                      {jobCoverPhoto(job) ? <img src={jobCoverPhoto(job).url} alt="" loading="lazy" /> : <FolderKanban size={16} strokeWidth={1.6} />}
                    </span>
                    <div>
                      <div className="cell-main">{job.title}</div>
                      <div className="cell-sub">
                        {job.id} · started {formatDate(job.createdOn)}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{client?.name ?? '—'}</td>
                {branch === ALL_BRANCHES && <td>{jobBranch(data, job)}</td>}
                <td>
                  <span className={`job-status job-status-${status.phase}`}>{status.label}</span>
                </td>
                <td className="wrap job-next-cell">{nextStep(data, job).text}</td>
                {seesQuotes && (
                <td className="num">
                  {quote ? (
                    <>
                      {formatMoney(quoteTotal(quote))}
                      <div className="cell-sub">
                        {quote.id} · {quote.status}
                      </div>
                    </>
                  ) : (
                    <span className="muted">No quote yet</span>
                  )}
                </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <div className="empty">{q ? `No jobs match “${query.trim()}”.` : 'No jobs here.'}</div>}
      </div>
    </>
  )
}
