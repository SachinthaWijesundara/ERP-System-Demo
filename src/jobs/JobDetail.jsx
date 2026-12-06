import { useState } from 'react'
import {
  ArrowLeft,
  Lock,
  Camera,
  Ruler,
  AlertTriangle,
  StickyNote,
  Plus,
  X,
  Check,
  FileText,
  MapPin,
  PencilRuler,
  Wallet,
  Hammer,
} from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import Link from '../components/RecordLink.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { todayIso, formatDate } from '../utils/format.js'
import { useIsPhone } from '../utils/useIsPhone.js'
import { jobCoverPhoto, markLost, jobMaterials, canSeeJob, clientForJob, jobBranch, jobStatus, jobProgress, nextStep, emptyVisit, quotesForJob } from './jobFields.js'
import SiteVisits from './SiteVisits.jsx'
import VisitDialog from './VisitDialogs.jsx'
import DesignMaterials from './DesignMaterials.jsx'
import JobQuotes from './JobQuotes.jsx'
import { JobPayment } from './JobMoneyWork.jsx'
import JobWork from './JobWork.jsx'

// The parts of a job, each on its own tab: what's found before the quote
// (site visit, design) is kept apart from the quote, the money and the work.
const SECTIONS = [
  { key: 'visit', label: 'Site visit', icon: MapPin },
  { key: 'design', label: 'Design & materials', icon: PencilRuler },
  { key: 'quotes', label: 'Quotations', icon: FileText },
  { key: 'payment', label: 'Payment', icon: Wallet },
  { key: 'work', label: 'Work', icon: Hammer },
]

export default function JobDetail({ jobId, openSection, onBack, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  const isPhone = useIsPhone()
  const job = data.jobs.find((j) => j.id === jobId)
  const [tab, setTab] = useState(openSection ?? null)
  const [visitId, setVisitId] = useState(null)
  // The pop-up that's open: { type, ...details } or null.
  const [dialog, setDialog] = useState(null)
  const [quickOpen, setQuickOpen] = useState(false)

  if (!job) return null
  if (!canSeeJob(data, auth, job)) {
    return (
      <>
        <button type="button" className="back-link" onClick={onBack}>
          <ArrowLeft size={15} strokeWidth={1.75} />
          Jobs
        </button>
        <div className="no-access">
          <Lock size={20} strokeWidth={1.5} />
          <p>{job.id} isn’t one of your jobs.</p>
        </div>
      </>
    )
  }

  const client = clientForJob(data, job)
  const status = jobStatus(data, job)
  const progress = jobProgress(data, job)
  const next = nextStep(data, job)
  const canBook = auth.can('jobs.book')
  const canVisit = auth.can('jobs.visits')
  const canLose = auth.can('jobs.lost')
  const save = (patch) => data.updateJob({ ...job, ...patch })
  const quotes = quotesForJob(data, job.id)
  const workLocked = progress.find((s) => s.key === 'materials')?.state === 'locked'

  // A tab shows to whoever has something to do or see in it.
  const TAB_PERMISSIONS = {
    visit: ['jobs.book', 'jobs.visits'],
    design: ['jobs.design', 'quotes.create'],
    quotes: ['quotes.view'],
    payment: ['invoices.raise', 'invoices.view'],
    work: ['jobs.materials', 'inventory.stock', 'jobs.installation', 'jobs.handover', 'quotes.costs'],
  }
  const sections = SECTIONS.filter((s) => TAB_PERMISSIONS[s.key].some((k) => auth.can(k)))
  const allowed = (key) => sections.some((s) => s.key === key)

  // The tab on show: the one picked, or where the job is now.
  const current = progress.find((s) => s.state === 'current')?.section ?? (status.phase === 'confirmed' ? 'work' : 'visit')
  const shown = [tab, current, sections[0]?.key].find((k) => k && allowed(k))
  const go = (key) => allowed(key) && setTab(key)

  // One place to make a quote: the button at the top of the job. The new
  // quote is filled in from the whole job: client, site, the latest finished
  // site visit's measurements and the planned materials.
  const makeQuote = () => onOpenRecord('quotations', null, { fromJob: job.id })
  const canQuote = auth.can('quotes.create') && !job.lost && !quotes.some((q) => q.status === 'Approved')

  // The visit on show: the one picked, else the latest that isn't cancelled.
  const visit =
    job.visits.find((v) => v.id === visitId) ?? [...job.visits].reverse().find((v) => v.status !== 'Cancelled') ?? job.visits.at(-1) ?? null

  // Pop-ups add to the visit on show. A new booking, or adding something
  // when there's no visit yet, starts a new visit for today.
  function openDialog(type, extra = {}) {
    const draft = extra.isNew || !visit ? emptyVisit(todayIso(), [auth.user.id]) : null
    setDialog({ type, ...extra, draft })
    setQuickOpen(false)
    setTab('visit')
  }
  function saveVisit(updated) {
    const exists = job.visits.some((v) => v.id === updated.id)
    save({ visits: exists ? job.visits.map((v) => (v.id === updated.id ? updated : v)) : [...job.visits, updated] })
    setVisitId(updated.id)
  }


  const counts = {
    visit: job.visits.length,
    design: job.design.files.length + jobMaterials(data, job).length,
    quotes: quotes.length,
  }

  return (
    <>
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeft size={15} strokeWidth={1.75} />
        Jobs
      </button>

      <PageHeader title={job.title} subtitle={`${job.id} · ${job.wants}`}>
        <span className={`job-status job-status-${status.phase}`}>{status.phase === 'presale' ? 'Before payment' : status.label}</span>
        {canQuote && (
          <button type="button" className="btn btn-primary" onClick={makeQuote} title="Filled in from this job: client, site, site visit measurements and planned materials">
            <FileText size={14} strokeWidth={1.75} />
            Make a quote
          </button>
        )}
        {canLose && status.phase === 'presale' && (
          <button type="button" className="btn" onClick={() => markLost(data, job, auth.user.id, 'No reason given')}>
            <X size={14} strokeWidth={1.75} />
            Mark as lost
          </button>
        )}
        {canLose && job.lost && (
          <button type="button" className="btn" onClick={() => save({ lost: null })}>
            Reopen job
          </button>
        )}
      </PageHeader>

      {jobCoverPhoto(job) && (
        <div className="job-cover">
          <img src={jobCoverPhoto(job).url} alt={jobCoverPhoto(job).caption ?? ''} />
        </div>
      )}

      <div className="job-who">
        {client ? <Link onClick={() => onOpenRecord('clients', client.id)}>{client.name}</Link> : 'Client not found'}
        {client?.phone && (
          <a className="job-call" href={`tel:${client.phone.replace(/\s/g, '')}`}>
            {client.phone}
          </a>
        )}
        {job.site && (
          <span>
            {job.site.address}, {job.site.city}
          </span>
        )}
        <span>{jobBranch(data, job)} branch</span>
      </div>

      {/* Progress: where the job is. On a phone the steps also act as tabs. */}
      <nav className={`job-steps${isPhone ? ' is-tabs' : ''}`} aria-label={isPhone ? 'Job sections' : 'Job progress'}>
        {progress.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className={`job-step is-${s.state}${isPhone && shown === s.section ? ' is-open' : ''}${s.key === 'materials' ? ' after-payment' : ''}`}
            onClick={() => go(s.section)}
            title={s.state === 'locked' ? s.lockedNote : undefined}
          >
            <span className="job-step-dot">{s.state === 'done' ? <Check size={11} strokeWidth={3} /> : s.state === 'locked' ? <Lock size={10} strokeWidth={2.5} /> : i + 1}</span>
            <span className="job-step-label">{s.label}</span>
          </button>
        ))}
      </nav>
      {!isPhone && (
        <div className="job-steps-legend">
          <span className="phase-pre">Before payment: any order</span>
          <span className="phase-post">After the advance is paid</span>
        </div>
      )}

      <div className="job-next">
        <div>
          <strong>Next step:</strong> {next.text}
        </div>
        {next.action === 'visit' && !job.visits.length && canBook && !job.lost ? (
          <button type="button" className="btn btn-primary" onClick={() => openDialog('booking', { isNew: true })}>
            Book a site visit
          </button>
        ) : (
          next.action &&
          next.action !== 'quote' &&
          next.action !== shown &&
          allowed(next.action) && (
            <button type="button" className="btn" onClick={() => go(next.action)}>
              Go there
            </button>
          )
        )}
      </div>

      {/* The sections, one at a time. On a phone the steps above are the tabs. */}
      {isPhone ? (
        <h2 className="job-phone-title">{SECTIONS.find((s) => s.key === shown)?.label}</h2>
      ) : (
        <div className="job-tabs" role="tablist" aria-label="Job sections">
          {sections.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={shown === s.key} className={`job-tab${shown === s.key ? ' is-active' : ''}`} onClick={() => go(s.key)}>
              <s.icon size={16} strokeWidth={1.75} />
              {s.label}
              {counts[s.key] > 0 && <span className="job-tab-count">{counts[s.key]}</span>}
              {s.key === 'work' && workLocked && <Lock size={12} strokeWidth={2} className="job-tab-lock" />}
            </button>
          ))}
        </div>
      )}

      <div className="job-section">
        {shown === 'visit' && <SiteVisits job={job} visit={visit} canBook={canBook} canEdit={canVisit} onSelect={setVisitId} onAction={openDialog} saveVisit={saveVisit} />}
        {shown === 'design' && <DesignMaterials job={job} canEdit={auth.can('jobs.design')} save={save} onOpenRecord={onOpenRecord} />}
        {shown === 'quotes' && <JobQuotes job={job} save={save} onOpenRecord={onOpenRecord} />}
        {shown === 'payment' && <JobPayment job={job} onOpenRecord={onOpenRecord} />}
        {shown === 'work' && <JobWork job={job} save={save} onGo={go} />}
        {!shown && <p className="card-empty">Your role has nothing to do on jobs yet. The admin can give it Jobs permissions in User settings.</p>}
      </div>

      {job.lost && (
        <p className="cell-sub job-lost-note">
          Marked lost on {formatDate(job.lost.on)}: {job.lost.reason}
        </p>
      )}

      {dialog && (
        <VisitDialog
          dialog={dialog}
          visit={dialog.draft ?? visit}
          job={job}
          me={auth.user.id}
          myName={auth.user.name}
          clientName={client?.name}
          onSaveVisit={saveVisit}
          onClose={() => setDialog(null)}
        />
      )}

      {/* Quick add: one tap from anywhere on the job, for use on site. */}
      {canVisit && !job.lost && !dialog && (
        <div className="quick-add">
          {quickOpen && (
            <div className="quick-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => openDialog('photo')}>
                <Camera size={18} strokeWidth={1.75} />
                Add photos
              </button>
              <button type="button" role="menuitem" onClick={() => openDialog('room')}>
                <Ruler size={18} strokeWidth={1.75} />
                Add room
              </button>
              <button type="button" role="menuitem" onClick={() => openDialog('problem')}>
                <AlertTriangle size={18} strokeWidth={1.75} />
                Add problem
              </button>
              <button type="button" role="menuitem" onClick={() => openDialog('note')}>
                <StickyNote size={18} strokeWidth={1.75} />
                Add note
              </button>
            </div>
          )}
          <button type="button" className="quick-fab" aria-label={quickOpen ? 'Close quick add' : 'Quick add to the site visit'} onClick={() => setQuickOpen(!quickOpen)}>
            {quickOpen ? <X size={22} strokeWidth={2} /> : <Plus size={24} strokeWidth={2} />}
          </button>
        </div>
      )}
    </>
  )
}
