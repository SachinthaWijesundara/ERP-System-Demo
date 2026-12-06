import { useRef, useState } from 'react'
import { Lock, Package, Users, StickyNote, Camera, Check, Signature, Wallet, Wrench, Trash2, Pencil, X } from 'lucide-react'
import Card from '../components/Card.jsx'
import Badge from '../components/Badge.jsx'
import Field from '../components/Field.jsx'
import StaffLink from '../components/StaffLink.jsx'
import Modal, { ModalButtons } from '../components/Modal.jsx'
import FileGallery from '../components/FileGallery.jsx'
import { photosToRecords } from '../utils/photos.js'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatDate, formatMoney, todayIso } from '../utils/format.js'
import { stockAt } from '../inventory/inventoryFields.js'
import TeamPicker from './TeamPicker.jsx'
import SignaturePad from './SignaturePad.jsx'
import { MaterialDialog } from './DesignMaterials.jsx'
import { HANDOVER_CHECKS, isConfirmed, jobBranch, jobMoney, materialKey, newId, quoteWithMaterial, workState } from './jobFields.js'
import { quoteTotals } from '../quotations/quoteFields.js'

// --- Pop-ups ------------------------------------------------------------------

// Takes an Inventory item out of the branch's stock for this job.
function IssueDialog({ m, branch, onSave, onClose }) {
  const onHand = stockAt(m.item, branch).onHand
  const left = m.qty - m.issued
  const [qty, setQty] = useState(String(Math.max(0, Math.min(left, onHand))))
  const [date, setDate] = useState(todayIso())
  const n = Number(qty)
  const error = onHand <= 0 ? `None in stock at ${branch}.` : !(n > 0) ? 'Enter how many to issue.' : n > left ? `Only ${left} ${m.unit} still to issue.` : n > onHand ? `Only ${onHand} ${m.unit} in stock at ${branch}.` : null
  return (
    <Modal
      title="Issue from stock"
      subtitle={`${m.name} · ${m.issued} of ${m.qty} ${m.unit} issued so far`}
      onClose={onClose}
      footer={<ModalButtons onCancel={onClose} onSave={() => onSave(n, date)} saveLabel="Issue" disabled={!!error || !date} />}
    >
      <div className="form-grid">
        <Field label={`Quantity (${m.unit})`} error={qty !== '' || onHand <= 0 ? error : undefined} hint={`In stock at ${branch}: ${onHand} ${m.unit}.`}>
          <input type="number" inputMode="decimal" min="0" className="num" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        </Field>
        <Field label="Date">
          <input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <p className="cell-sub">This takes the items out of {branch} stock and logs it in Inventory.</p>
    </Modal>
  )
}

function TeamDatesDialog({ installation, onSave, onClose }) {
  const [d, setD] = useState({ teamIds: installation.teamIds, start: installation.start, finish: installation.finish })
  const set = (patch) => setD({ ...d, ...patch })
  const error = d.start && d.finish && d.finish < d.start ? 'Must be on or after the start date.' : null
  return (
    <Modal title="Team and dates" onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave(d)} disabled={!!error} />}>
      <div className="field">
        <span className="field-label">Who’s fitting it</span>
        <TeamPicker value={d.teamIds} onChange={(teamIds) => set({ teamIds })} />
      </div>
      <div className="form-grid">
        <Field label="Start date">
          <input type="date" value={d.start} onChange={(e) => set({ start: e.target.value })} />
        </Field>
        <Field label="Expected finish" error={error}>
          <input type="date" value={d.finish} onChange={(e) => set({ finish: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

function WorkNoteDialog({ onSave, onClose }) {
  const [text, setText] = useState('')
  return (
    <Modal title="Add a note" onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave(text.trim())} saveLabel="Add note" disabled={!text.trim()} />}>
      <Field label="Note" wide hint="How the fitting is going: what was done, anything that came up.">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
    </Modal>
  )
}

// What something cost the studio: a custom-made item (asked when it's marked
// ordered) or the installation. Used by the job costing and profit reports.
function CostDialog({ title, subtitle, hint, value, saveLabel = 'Save', onSave, onClose }) {
  const [cost, setCost] = useState(value === null || value === undefined ? '' : String(value))
  const n = Number(cost)
  const error = cost === '' ? 'Enter what it cost.' : !(n >= 0) ? 'Can’t be below 0.' : null
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave(n)} saveLabel={saveLabel} disabled={!!error} />}>
      <Field label="What it cost the studio (LKR)" hint={hint}>
        <input type="number" inputMode="decimal" min="0" className="num" value={cost} onChange={(e) => setCost(e.target.value)} autoFocus />
      </Field>
    </Modal>
  )
}

function WorkPhotoDialog({ title, me, onSave, onClose }) {
  const [picked, setPicked] = useState([])
  const input = useRef(null)
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <ModalButtons
          onCancel={onClose}
          onSave={() => onSave(picked.map((p) => ({ ...p, addedById: me })))}
          saveLabel={picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'photo' : 'photos'}` : 'Add photos'}
          disabled={!picked.length}
        />
      }
    >
      <button type="button" className="photo-drop" onClick={() => input.current?.click()}>
        <Camera size={22} strokeWidth={1.5} />
        <span>{picked.length ? 'Take or choose more' : 'Take or choose photos'}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files.length) photosToRecords(e.target.files).then((recs) => setPicked((now) => [...now, ...recs]))
          e.target.value = ''
        }}
      />
      {picked.length > 0 && (
        <div className="photo-picked">
          {picked.map((p) => (
            <span key={p.id}>
              <img src={p.url} alt={p.name} />
              <button type="button" aria-label={`Leave out ${p.name}`} onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}>
                <X size={12} strokeWidth={2.5} />
              </button>
            </span>
          ))}
        </div>
      )}
      <p className="cell-sub">Photos picked in this demo stay until the page is refreshed.</p>
    </Modal>
  )
}

// The handover: tick what's been done, then the client signs it off.
function HandoverDialog({ clientName, onSave, onClose }) {
  const [checks, setChecks] = useState([])
  const toggle = (c) => setChecks(checks.includes(c) ? checks.filter((x) => x !== c) : [...checks, c])
  return (
    <Modal title="Handover" subtitle="Go through the work with the client, then ask them to sign it off." onClose={onClose} wide>
      <div className="field">
        <span className="field-label">Done before handing over</span>
        {HANDOVER_CHECKS.map((c) => (
          <label key={c} className="switch">
            <input type="checkbox" checked={checks.includes(c)} onChange={() => toggle(c)} />
            <span className="switch-track" aria-hidden="true" />
            <span className="switch-label">{c}</span>
          </label>
        ))}
      </div>
      <SignaturePad defaultName={clientName} onCancel={onClose} onSave={(image, name) => onSave({ checks, signature: { image, name, on: todayIso() } })} />
    </Modal>
  )
}

// --- The Work tab ------------------------------------------------------------------

// After the advance: materials from the approved quote, the installation,
// then the handover. The money is all in the Payment tab; once the handover
// is done, the final invoice is raised there.
export default function JobWork({ job, save, onGo }) {
  const data = useData()
  const auth = useAuth()
  const [dialog, setDialog] = useState(null)

  if (!isConfirmed(data, job)) {
    return (
      <Card title="Work: materials, installation, handover">
        <div className="work-locked">
          <Lock size={18} strokeWidth={1.75} />
          <div>
            <strong>Unlocks when the advance is paid.</strong>
            <div className="cell-sub">Do the site visit, design and quote in any order.</div>
          </div>
        </div>
      </Card>
    )
  }

  const ws = workState(data, job)
  const { w } = ws
  const ins = w.installation
  const ho = w.handover
  const me = auth.user.id
  // Each part of the work has its own permission (Jobs in User settings).
  const canOrder = auth.can('jobs.materials') && !job.lost
  // Adding or removing materials changes what the client is billed, so it
  // also needs Edit quotations.
  const canAddToQuote = canOrder && auth.can('quotes.edit')
  const canInstall = auth.can('jobs.installation') && !job.lost
  const canHandover = auth.can('jobs.handover') && !job.lost
  const canIssue = auth.can('inventory.stock') && !job.lost
  // Costs are shown and entered by those who see cost prices on quotes.
  const seesCosts = auth.can('quotes.costs')
  const canCost = seesCosts && !job.lost
  const canAct = canOrder || canIssue || canAddToQuote
  const branch = jobBranch(data, job)
  const money = jobMoney(data, job.id)
  const quote = money?.quote
  const client = data.clients.find((c) => c.id === job.clientId)
  const close = () => setDialog(null)

  const setWork = (patch) => save({ work: { ...w, ...patch } })
  const setMaterial = (key, patch) => setWork({ materials: { ...w.materials, [key]: { ...w.materials[key], ...patch } } })
  const setInstall = (patch) => setWork({ installation: { ...ins, ...patch } })

  function issue(m, qty, date) {
    data.recordMovements([{ date, sku: m.item.sku, branch, type: 'Out', qty, reference: `Issued for ${job.id}`, note: '', byId: me }])
    // Stock is costed at its cost price on the day it's issued.
    setMaterial(m.key, { issued: m.issued + qty, cost: m.cost + qty * (Number(m.item.costPrice) || 0) })
    close()
  }

  // Materials still to issue or receive are named, since issuing is what takes
  // them out of Inventory.
  function finishInstallation() {
    const open = ws.materials.filter((m) => !m.ready)
    const warning = open.length
      ? `These materials aren’t issued or received yet:\n${open.map((m) => `• ${m.name}: ${m.item ? `${m.issued} of ${m.qty} ${m.unit} issued` : m.status}`).join('\n')}\n\nStock that isn’t issued stays in Inventory. Finish the installation anyway?`
      : 'Mark the installation as finished? The handover comes next.'
    if (window.confirm(warning)) setInstall({ finishedOn: todayIso() })
  }

  // Added during the work: it goes onto the approved quote, so the final
  // invoice bills it.
  function addMaterial(m) {
    const next = quoteWithMaterial(data, quote, m)
    const more = quoteTotals(next).total - quoteTotals(quote).total
    if (!window.confirm(`Add ${m.sku ? data.inventory.find((i) => i.sku === m.sku)?.name : m.name} to ${quote.id}? The quote goes up by ${formatMoney(more)}, billed on the final invoice.`)) return
    data.updateQuotation(next)
    close()
  }

  // Only a line added during the work, before anything is issued or ordered,
  // and only if the quote stays above what's already invoiced.
  function removeAdded(m) {
    const next = { ...quote, items: quote.items.filter((l) => !(l.addedInWork && materialKey({ sku: l.sku, name: l.product.trim() }) === m.key)) }
    if (quoteTotals(next).total < money.billing.invoiced) {
      window.alert(`Can’t remove ${m.name}: ${formatMoney(money.billing.invoiced)} of ${quote.id} is already invoiced.`)
      return
    }
    if (window.confirm(`Remove ${m.name} from ${quote.id}?`)) data.updateQuotation(next)
  }

  const issuing = dialog?.type === 'issue' ? ws.materials.find((m) => m.key === dialog.key) : null

  return (
    <div className="design-page">
      {/* 1. Materials */}
      <Card
        title="Materials"
        count={ws.materials.length}
        actions={
          canAddToQuote &&
          !ws.handedOver && (
            <>
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'material', kind: 'stock' })}>
                <Package size={14} strokeWidth={1.75} />
                Add from Inventory
              </button>
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'material', kind: 'custom' })}>
                <Wrench size={14} strokeWidth={1.75} />
                Add custom-made
              </button>
            </>
          )
        }
      >
        <p className="card-hint">
          The lines of the approved quote {quote?.id}. Anything added here goes onto the quote and is billed on the final invoice. Issuing takes Inventory items out of {branch} stock; custom-made items are ordered, then received, or marked No order needed when it’s work done on site.
        </p>
        {ws.materials.length === 0 ? (
          <p className="card-empty">No materials yet.</p>
        ) : (
          <table className="table table-compact table-static">
            <thead>
              <tr>
                <th>Material</th>
                <th className="num">Needed</th>
                <th>Where it is</th>
                {canAct && <th />}
              </tr>
            </thead>
            <tbody>
              {ws.materials.map((m) => (
                <tr key={m.key}>
                  <td className="wrap">
                    <div className="cell-main">{m.name}</div>
                    <div className="cell-sub">
                      {m.item ? m.item.sku : 'Custom-made'}
                      {m.added && ' · Added during the work'}
                    </div>
                    {seesCosts && m.item && m.issued > 0 && <div className="cell-sub">Cost {formatMoney(m.cost)}</div>}
                    {seesCosts && !m.item && (m.status === 'Ordered' || m.status === 'Received') && (
                      <div className="cell-sub">
                        {m.cost === null ? 'Cost not entered' : `Cost ${formatMoney(m.cost)}`}
                        {canCost && (
                          <button type="button" className="icon-button icon-button-quiet" title="Change the cost" aria-label={`Change the cost of ${m.name}`} onClick={() => setDialog({ type: 'cost', key: m.key })}>
                            <Pencil size={12} strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="num">
                    {m.qty} {m.unit}
                  </td>
                  <td>
                    <Badge>{m.status}</Badge>
                    {m.item && m.status === 'Part issued' && (
                      <div className="cell-sub">
                        {m.issued} of {m.qty} {m.unit}
                      </div>
                    )}
                  </td>
                  {canAct && (
                    <td className="num row-actions">
                      {m.item && !m.ready && canIssue && (
                        <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'issue', key: m.key })}>
                          <Package size={14} strokeWidth={1.75} />
                          Issue from stock
                        </button>
                      )}
                      {canOrder && !m.item && (m.status === 'To order' || m.status === 'Not needed') && (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => (seesCosts ? setDialog({ type: 'cost', key: m.key, order: true }) : setMaterial(m.key, { status: 'Ordered' }))}
                        >
                          Mark ordered
                        </button>
                      )}
                      {canOrder && !m.item && m.status === 'To order' && (
                        <button type="button" className="btn btn-small" title="Work done on site, nothing to buy" onClick={() => setMaterial(m.key, { status: 'Not needed' })}>
                          No order needed
                        </button>
                      )}
                      {canOrder && !m.item && m.status === 'Ordered' && (
                        <button type="button" className="btn btn-small" onClick={() => setMaterial(m.key, { status: 'Received' })}>
                          <Check size={14} strokeWidth={2} />
                          Mark received
                        </button>
                      )}
                      {canAddToQuote && !ws.handedOver && m.added && m.issued === 0 && m.status !== 'Ordered' && m.status !== 'Received' && (
                        <button type="button" className="icon-button icon-button-quiet" title="Remove" aria-label={`Remove ${m.name}`} onClick={() => removeAdded(m)}>
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {/* 2. Installation */}
      <Card
        title="Installation"
        actions={
          canInstall &&
          !ws.installed && (
            <>
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'team' })}>
                <Users size={14} strokeWidth={1.75} />
                Team and dates
              </button>
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'note' })}>
                <StickyNote size={14} strokeWidth={1.75} />
                Add note
              </button>
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'install-photo' })}>
                <Camera size={14} strokeWidth={1.75} />
                Add photos
              </button>
            </>
          )
        }
      >
        <dl className="brief-list">
          <div>
            <dt>Team</dt>
            <dd>
              {ins.teamIds.length
                ? ins.teamIds.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <StaffLink id={id} />
                    </span>
                  ))
                : '—'}
            </dd>
          </div>
          <div>
            <dt>Start</dt>
            <dd>{formatDate(ins.start) || '—'}</dd>
          </div>
          <div>
            <dt>Expected finish</dt>
            <dd>{formatDate(ins.finish) || '—'}</dd>
          </div>
          <div>
            <dt>Finished</dt>
            <dd>{ins.finishedOn ? formatDate(ins.finishedOn) : 'Not yet'}</dd>
          </div>
          {seesCosts && (
            <div>
              <dt>Installation cost</dt>
              <dd>
                {ins.cost === '' ? 'Not entered' : formatMoney(ins.cost)}
                {canCost && (
                  <button type="button" className="icon-button icon-button-quiet" title="Enter the installation cost" aria-label="Enter the installation cost" onClick={() => setDialog({ type: 'install-cost' })}>
                    <Pencil size={12} strokeWidth={1.75} />
                  </button>
                )}
              </dd>
            </div>
          )}
        </dl>
        {ins.notes.length > 0 && (
          <ul className="item-list">
            {ins.notes.map((n) => (
              <li key={n.id}>
                <StickyNote size={15} strokeWidth={1.75} className="item-icon" />
                <div>
                  {n.text}
                  <div className="cell-sub">
                    <StaffLink id={n.byId} /> · {formatDate(n.on)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {ins.photos.length > 0 && <FileGallery files={ins.photos} />}
        {canInstall && !ws.installed && (
          <div className="visit-overview-actions">
            <button type="button" className="btn btn-green" onClick={finishInstallation}>
              <Check size={15} strokeWidth={2} />
              Mark the installation as finished
            </button>
          </div>
        )}
      </Card>

      {/* 3. Handover */}
      <Card
        title="Handover"
        actions={
          canHandover &&
          ws.installed && (
            <>
              {!ws.handedOver && (
                <button type="button" className="btn btn-small btn-primary" onClick={() => setDialog({ type: 'handover' })}>
                  <Signature size={14} strokeWidth={1.75} />
                  Do the handover
                </button>
              )}
              <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'handover-photo' })}>
                <Camera size={14} strokeWidth={1.75} />
                Add photos
              </button>
            </>
          )
        }
      >
        {!ws.installed && <p className="card-empty">After the installation is finished.</p>}
        {ws.installed && !ws.handedOver && <p className="card-empty">Not handed over yet. Go through the work with the client and ask them to sign it off.</p>}
        {ws.handedOver && (
          <>
            <div className="signed">
              {ho.signature.image ? <img src={ho.signature.image} alt={`Signature of ${ho.signature.name}`} /> : <div className="signed-paper">Signed on paper</div>}
              <div>
                <strong>{ho.signature.name}</strong> signed the handover on {formatDate(ho.on)}.
              </div>
            </div>
            {ho.checks.length > 0 && (
              <ul className="item-list">
                {ho.checks.map((c) => (
                  <li key={c}>
                    <Check size={15} strokeWidth={2} className="item-icon" />
                    <div>{c}</div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {ho.photos.length > 0 && <FileGallery files={ho.photos} />}
        {ws.handedOver && money && (
          <div className="visit-overview-actions">
            <button type="button" className="btn btn-primary" onClick={() => onGo('payment')}>
              <Wallet size={15} strokeWidth={1.75} />
              {money.billing.remaining > 0 ? 'Raise the final invoice' : money.owed > 0 ? 'See what’s still owed' : 'See the payments'}
            </button>
          </div>
        )}
      </Card>

      {dialog?.type === 'cost' &&
        (() => {
          const m = ws.materials.find((x) => x.key === dialog.key)
          return (
            <CostDialog
              title={dialog.order ? 'Mark ordered' : 'What it cost'}
              subtitle={`${m.name} · ${m.qty} ${m.unit}`}
              hint="For the whole order, from the supplier or workshop."
              value={m.cost}
              saveLabel={dialog.order ? 'Mark ordered' : 'Save'}
              onClose={close}
              onSave={(cost) => {
                setMaterial(m.key, dialog.order ? { status: 'Ordered', cost } : { cost })
                close()
              }}
            />
          )
        })()}
      {dialog?.type === 'install-cost' && (
        <CostDialog
          title="Installation cost"
          subtitle="The fitting team and any other labour for this job"
          hint="What the studio pays for the installation, not what the client is charged."
          value={ins.cost}
          onClose={close}
          onSave={(cost) => {
            setInstall({ cost })
            close()
          }}
        />
      )}
      {dialog?.type === 'material' && <MaterialDialog kind={dialog.kind} me={me} onSave={addMaterial} onClose={close} />}
      {issuing && <IssueDialog m={issuing} branch={branch} onClose={close} onSave={(qty, date) => issue(issuing, qty, date)} />}
      {dialog?.type === 'team' && (
        <TeamDatesDialog
          installation={ins}
          onClose={close}
          onSave={(d) => {
            setInstall(d)
            close()
          }}
        />
      )}
      {dialog?.type === 'note' && (
        <WorkNoteDialog
          onClose={close}
          onSave={(text) => {
            setInstall({ notes: [...ins.notes, { id: newId('note'), text, on: todayIso(), byId: me }] })
            close()
          }}
        />
      )}
      {dialog?.type === 'install-photo' && (
        <WorkPhotoDialog
          title="Add photos of the work"
          me={me}
          onClose={close}
          onSave={(photos) => {
            setInstall({ photos: [...ins.photos, ...photos] })
            close()
          }}
        />
      )}
      {dialog?.type === 'handover-photo' && (
        <WorkPhotoDialog
          title="Add handover photos"
          me={me}
          onClose={close}
          onSave={(photos) => {
            setWork({ handover: { ...ho, photos: [...ho.photos, ...photos] } })
            close()
          }}
        />
      )}
      {dialog?.type === 'handover' && (
        <HandoverDialog
          clientName={client?.name}
          onClose={close}
          onSave={({ checks, signature }) => {
            setWork({ handover: { ...ho, checks, signature, on: todayIso() } })
            close()
          }}
        />
      )}
    </div>
  )
}
