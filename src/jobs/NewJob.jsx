import { useState } from 'react'
import { ArrowLeft, CalendarPlus, FileText, Save } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import Field from '../components/Field.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { visibleClients } from '../auth/visibility.js'
import { todayIso } from '../utils/format.js'
import { ALL_BRANCHES } from '../modules.js'
import { emptyJob, emptyVisit, nextJobId } from './jobFields.js'
import TeamPicker from './TeamPicker.jsx'

// Each way to start needs its own permission (none for just saving).
const STARTS = [
  { key: 'visit', label: 'Book a site visit', note: 'Go and measure first', icon: CalendarPlus, needs: 'jobs.book' },
  { key: 'quote', label: 'Create a quote', note: 'The client already knows the sizes', icon: FileText, needs: 'quotes.create' },
  { key: 'none', label: 'Just save the enquiry', note: 'Decide later', icon: Save },
]

// A new enquiry. Only the client and what they want are needed; the job can
// start with a site visit, a quote, or nothing yet.
export default function NewJob({ branch, start: startWith = 'visit', onCancel, onCreated }) {
  const data = useData()
  const auth = useAuth()
  const today = todayIso()
  const clients = visibleClients(data, auth).filter((c) => branch === ALL_BRANCHES || c.branch === branch)
  const [form, setForm] = useState({ clientId: '', title: '', wants: '', siteIndex: 0 })
  const starts = STARTS.filter((s) => !s.needs || auth.can(s.needs))
  const [start, setStart] = useState(() => (starts.some((s) => s.key === startWith) ? startWith : starts[0].key))
  const [visit, setVisit] = useState(() => emptyVisit(today, [auth.user.id]))
  const [submitted, setSubmitted] = useState(false)

  const client = data.clients.find((c) => c.id === form.clientId)
  const errors = {}
  if (!form.clientId) errors.clientId = 'Choose the client.'
  if (form.wants.trim().length < 3) errors.wants = 'Say briefly what they want, e.g. Living room flooring.'
  if (start === 'visit' && !visit.date) errors.date = 'Pick a date.'
  const show = (k) => (submitted ? errors[k] : undefined)

  function create() {
    setSubmitted(true)
    if (Object.keys(errors).length) return
    const id = nextJobId(data.jobs)
    const job = {
      ...emptyJob(id, today, auth.user.id),
      clientId: form.clientId,
      title: form.title.trim() || `${client.name}: ${form.wants.trim()}`,
      wants: form.wants.trim(),
      site: client.sites[form.siteIndex] ?? null,
      visits: start === 'visit' ? [visit] : [],
    }
    data.addJob(job)
    onCreated(id, start)
  }

  return (
    <>
      <button type="button" className="back-link" onClick={onCancel}>
        <ArrowLeft size={15} strokeWidth={1.75} />
        Jobs
      </button>
      <PageHeader title="New job" subtitle="A client called or walked in. Two things are enough to start.">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={create}>
          Create job
        </button>
      </PageHeader>

      {submitted && Object.keys(errors).length > 0 && <div className="form-alert">A couple of things are missing, see below.</div>}

      <div className="form">
        <section className="form-section">
          <h2>Who and what</h2>
          <div className="form-grid">
            <Field label="Client" error={show('clientId')} hint="New client? Add them in Clients first.">
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value, siteIndex: 0 })}>
                <option value="">Choose a client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.id} ({c.branch})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="What they want" error={show('wants')}>
              <input value={form.wants} onChange={(e) => setForm({ ...form, wants: e.target.value })} placeholder="e.g. Living room flooring and curtains" />
            </Field>
            <Field label="Site" hint={client && !client.sites.length ? 'This client has no site address yet.' : undefined}>
              <select value={form.siteIndex} onChange={(e) => setForm({ ...form, siteIndex: Number(e.target.value) })} disabled={!client}>
                {!client && <option>Choose a client first</option>}
                {client?.sites.map((s, i) => (
                  <option key={i} value={i}>
                    {s.label}: {s.address}, {s.city}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Job name (optional)" hint="Filled in from the client and what they want if left empty.">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Perera residence" />
            </Field>
          </div>
        </section>

        <section className="form-section">
          <h2>How do you want to start?</h2>
          <div className="start-choices">
            {starts.map((s) => (
              <button key={s.key} type="button" className={`start-choice${start === s.key ? ' is-on' : ''}`} onClick={() => setStart(s.key)} aria-pressed={start === s.key}>
                <s.icon size={20} strokeWidth={1.75} />
                <strong>{s.label}</strong>
                <span>{s.note}</span>
              </button>
            ))}
          </div>

          {start === 'visit' && (
            <div className="form-grid start-visit">
              <Field label="Date" error={show('date')}>
                <input type="date" value={visit.date} onChange={(e) => setVisit({ ...visit, date: e.target.value })} />
              </Field>
              <Field label="Time">
                <input type="time" value={visit.time} onChange={(e) => setVisit({ ...visit, time: e.target.value })} />
              </Field>
              <div className="field field-wide">
                <span className="field-label">Who goes</span>
                <TeamPicker value={visit.teamIds} onChange={(teamIds) => setVisit({ ...visit, teamIds })} />
              </div>
            </div>
          )}
          {start === 'quote' && <p className="form-help">The quote form opens next, already filled in with this client and site.</p>}
          {start === 'none' && <p className="form-help">The job is saved as a new enquiry. Book a visit or make a quote from it any time.</p>}
        </section>
      </div>
    </>
  )
}
