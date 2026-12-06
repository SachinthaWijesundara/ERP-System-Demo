import {
  AlertTriangle,
  CalendarPlus,
  Camera,
  Check,
  ClipboardList,
  Copy,
  MapPin,
  Pencil,
  PenLine,
  Ruler,
  Signature,
  StickyNote,
  Trash2,
  Users,
  Clock,
} from 'lucide-react'
import Card from '../components/Card.jsx'
import StaffLink from '../components/StaffLink.jsx'
import FileGallery from '../components/FileGallery.jsx'
import { formatDate } from '../utils/format.js'
import { newId, roomArea, roomPerimeterFt, ftToM, visitTotals, visitMissing } from './jobFields.js'

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function Team({ ids }) {
  if (!ids.length) return <span className="muted">No one assigned yet</span>
  return ids.map((id, i) => (
    <span key={id}>
      {i > 0 && ', '}
      <StaffLink id={id} />
    </span>
  ))
}

// The visit on show: when and who, then everything found on site, each in
// its own box with a clear button to add to it. Nothing here is typed into
// directly: every change goes through a pop-up with a Save button.
// canBook: book and change visits. canEdit: do the visit, recording what's
// found on site.
export default function SiteVisits({ job, visit, canBook, canEdit, onSelect, onAction, saveVisit }) {
  const editable = canEdit && !job.lost
  const bookable = canBook && !job.lost

  if (!visit) {
    return (
      <div className="job-empty">
        <CalendarPlus size={28} strokeWidth={1.25} />
        <h3>No site visit yet</h3>
        <p>Book a visit to measure up, take photos and hear what the client wants. If the client already knows the sizes, you can make a quote straight away.</p>
        {bookable && (
          <button type="button" className="btn btn-primary" onClick={() => onAction('booking', { isNew: true })}>
            <CalendarPlus size={15} strokeWidth={1.75} />
            Book a site visit
          </button>
        )}
      </div>
    )
  }

  const t = visitTotals(visit)
  const missing = visitMissing(visit)
  const set = (patch) => saveVisit({ ...visit, ...patch })
  const notes = visit.notes ? visit.notes.split('\n').filter((n) => n.trim()) : []
  const b = visit.brief
  const hasBrief = b.budget || b.style || b.timeline || b.keep
  const nothingYet = !visit.rooms.length && !visit.photos.length && !hasBrief && !visit.problems.length && !notes.length && !visit.signature
  const remove = (what, patch) => window.confirm(`Remove ${what}?`) && set(patch)

  const ACTIONS = [
    { type: 'room', icon: Ruler, label: 'Add room' },
    { type: 'photo', icon: Camera, label: 'Add photos' },
    { type: 'brief', icon: ClipboardList, label: hasBrief ? 'Edit brief' : 'Add brief' },
    { type: 'problem', icon: AlertTriangle, label: 'Add problem' },
    { type: 'note', icon: StickyNote, label: 'Add note' },
    { type: 'sign', icon: Signature, label: visit.signature ? 'Sign again' : 'Client signs' },
  ]

  return (
    <div className="visit-page">
      {/* More than one visit: pick which one to look at. */}
      {job.visits.length > 1 && (
        <div className="visit-switch" role="tablist" aria-label="Site visits">
          {job.visits.map((v, i) => (
            <button key={v.id} type="button" role="tab" aria-selected={v.id === visit.id} className={v.id === visit.id ? 'is-active' : ''} onClick={() => onSelect(v.id)}>
              Visit {i + 1}
              <span>
                {formatDate(v.date)} · {v.status}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* When and who */}
      <section className="visit-overview">
        <div className="visit-overview-main">
          <span className={`visit-status visit-${visit.status.toLowerCase()}`}>{visit.status}</span>
          <h3>
            {formatDate(visit.date) || 'No date yet'}
            <span>
              <Clock size={14} strokeWidth={1.75} /> {visit.time || 'No time'}
            </span>
          </h3>
          <div className="visit-overview-facts">
            <span>
              <Users size={14} strokeWidth={1.75} />
              <span>
                <Team ids={visit.teamIds} />
              </span>
            </span>
            {job.site && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${job.site.address}, ${job.site.city}, Sri Lanka`)}`} target="_blank" rel="noreferrer">
                <MapPin size={14} strokeWidth={1.75} /> {job.site.address}, {job.site.city}
              </a>
            )}
          </div>
          {visit.access && <p className="visit-access">{visit.access}</p>}
        </div>
        <div className="visit-overview-actions">
          {editable && visit.status === 'Booked' && (
            <button type="button" className="btn btn-green" onClick={() => set({ status: 'Done' })}>
              <Check size={15} strokeWidth={2} />
              Mark the visit as done
            </button>
          )}
          {bookable && (
            <button type="button" className="btn" onClick={() => onAction('booking')}>
              <PenLine size={14} strokeWidth={1.75} />
              Edit booking
            </button>
          )}
          {bookable && (
            <button type="button" className="btn btn-ghost" onClick={() => onAction('booking', { isNew: true })}>
              <CalendarPlus size={14} strokeWidth={1.75} />
              Book another visit
            </button>
          )}
        </div>
      </section>

      {/* One tap to add anything found on site. */}
      {editable && (
        <div className="visit-actions">
          {ACTIONS.map((a) => (
            <button key={a.type} type="button" className="action-tile" onClick={() => onAction(a.type)}>
              <a.icon size={20} strokeWidth={1.6} />
              {a.label}
            </button>
          ))}
        </div>
      )}

      {missing.length > 0 && (
        <div className="visit-missing">
          <strong>Still to do:</strong> {missing.join(' · ')}
        </div>
      )}

      {nothingYet && (
        <p className="visit-nothing">
          Nothing added to this visit yet.{editable && ' Use the buttons above to add rooms, photos, the brief, problems, notes or the client’s signature.'}
        </p>
      )}

      <div className="visit-grid">
        {visit.rooms.length > 0 && (
          <div className="visit-wide">
            <Card title="Rooms & sizes" count={visit.rooms.length}>
                <>
                  <div className="room-cards">
                    {visit.rooms.map((r) => {
                      const area = roomArea(r)
                      const perim = roomPerimeterFt(r)
                      return (
                        <div key={r.id} className="room-card">
                          <div className="room-card-head">
                            <strong>{r.name}</strong>
                            {area > 0 && <span className="room-card-area">{area.toLocaleString('en-LK')} sqft</span>}
                          </div>
                          <div className="room-card-sizes">
                            {r.length && r.width ? `${r.length} × ${r.width} ft` : 'No length or width yet'}
                            {r.height ? ` · ${r.height} ft high` : ''}
                            {perim > 0 && ` · ${ftToM(perim)} m skirting`}
                          </div>
                          {r.windows.length > 0 && (
                            <div className="cell-sub">
                              {plural(r.windows.length, 'window')}: {r.windows.map((w) => `${w.w || '?'} × ${w.h || '?'} ft`).join(', ')}
                            </div>
                          )}
                          {r.notes && <div className="room-card-notes">{r.notes}</div>}
                          {r.addedById && (
                            <div className="cell-sub">
                              Added by <StaffLink id={r.addedById} />
                            </div>
                          )}
                          {editable && (
                            <div className="room-card-actions">
                              <button type="button" className="btn btn-small" onClick={() => onAction('room', { roomId: r.id })}>
                                <Pencil size={13} strokeWidth={1.75} />
                                Edit
                              </button>
                              <button type="button" className="btn btn-small btn-ghost" onClick={() => set({ rooms: [...visit.rooms, { ...r, id: newId('room'), name: `${r.name} (copy)` }] })}>
                                <Copy size={13} strokeWidth={1.75} />
                                Copy
                              </button>
                              <button type="button" className="btn btn-small btn-danger-ghost" onClick={() => remove(r.name, { rooms: visit.rooms.filter((x) => x.id !== r.id) })}>
                                <Trash2 size={13} strokeWidth={1.75} />
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {t.area > 0 && (
                    <div className="room-total">
                      Total <strong>{t.area.toLocaleString('en-LK')} sqft</strong>
                      {t.perimeterM > 0 && ` · ${t.perimeterM} m skirting`}
                      {t.windows > 0 && ` · ${plural(t.windows, 'window')}`}
                    </div>
                  )}
                </>
            </Card>
          </div>
        )}

        {visit.photos.length > 0 && (
          <div className="visit-wide">
            <Card title="Photos" count={visit.photos.length}>
              <FileGallery
                files={visit.photos}
                onRemove={editable ? (id) => remove('this photo', { photos: visit.photos.filter((p) => p.id !== id) }) : undefined}
              />
            </Card>
          </div>
        )}

        {hasBrief && (
          <Card title="Client’s brief">
            {(
              <dl className="brief-list">
                {[
                  ['Budget', b.budget],
                  ['Style', b.style],
                  ['When', b.timeline],
                  ['Keep or avoid', b.keep],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        )}

        {visit.problems.length > 0 && (
          <Card title="Problems found" count={visit.problems.length}>
            {(
              <ul className="item-list">
                {visit.problems.map((p) => (
                  <li key={p.id}>
                    <AlertTriangle size={15} strokeWidth={1.75} className="item-icon is-warn" />
                    <div>
                      {p.text}
                      <div className="cell-sub">
                        {p.room || 'Whole site'}
                        {p.addedById && (
                          <>
                            {' '}
                            · <StaffLink id={p.addedById} />
                          </>
                        )}
                      </div>
                    </div>
                    {editable && (
                      <span className="item-actions">
                        <button type="button" className="icon-button icon-button-quiet" aria-label="Edit problem" title="Edit" onClick={() => onAction('problem', { problemId: p.id })}>
                          <Pencil size={14} strokeWidth={1.75} />
                        </button>
                        <button type="button" className="icon-button icon-button-quiet" aria-label="Remove problem" title="Remove" onClick={() => remove('this problem', { problems: visit.problems.filter((x) => x.id !== p.id) })}>
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {notes.length > 0 && (
          <Card title="Notes" count={notes.length}>
            {(
              <ul className="item-list">
                {notes.map((n, i) => (
                  <li key={i}>
                    <StickyNote size={15} strokeWidth={1.75} className="item-icon" />
                    <div>{n}</div>
                    {editable && (
                      <span className="item-actions">
                        <button type="button" className="icon-button icon-button-quiet" aria-label="Remove note" title="Remove" onClick={() => remove('this note', { notes: notes.filter((_, j) => j !== i).join('\n') })}>
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {visit.signature && (
          <Card title="Client’s signature">
            {(
              <div className="signed">
                {visit.signature.image ? <img src={visit.signature.image} alt={`Signature of ${visit.signature.name}`} /> : <div className="signed-paper">Signed on paper</div>}
                <div>
                  <strong>{visit.signature.name}</strong> signed on {formatDate(visit.signature.on)}, confirming the measurements and the brief.
                </div>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}
