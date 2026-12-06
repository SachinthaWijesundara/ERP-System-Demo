import { useRef, useState } from 'react'
import { FileText, Package, PenLine, Pencil, Trash2, Upload, Wrench, X } from 'lucide-react'
import Card from '../components/Card.jsx'
import Field from '../components/Field.jsx'
import Modal, { ModalButtons } from '../components/Modal.jsx'
import FileGallery from '../components/FileGallery.jsx'
import { photosToRecords } from '../utils/photos.js'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { canSeeQuote } from '../auth/visibility.js'
import { quoteFinalLock } from '../data/billing.js'
import { formatMoney } from '../utils/format.js'
import { UNITS } from '../quotations/quoteFields.js'
import { newId, DESIGN_FILE_KINDS, linkedQuote, jobMaterials } from './jobFields.js'

// What a planned material is: an Inventory item, or something custom-made.
export function plannedMaterialInfo(data, m) {
  const item = m.sku ? data.inventory.find((i) => i.sku === m.sku) : null
  return item
    ? { name: item.name, unit: item.unit, price: item.sellingPrice, item }
    : { name: m.name, unit: m.unit, price: Number(m.price) || 0, item: null }
}

function DesignFileDialog({ me, onSave, onClose }) {
  const [kind, setKind] = useState(DESIGN_FILE_KINDS[0])
  const [picked, setPicked] = useState([])
  const input = useRef(null)
  return (
    <Modal
      title="Add plans or drawings"
      onClose={onClose}
      footer={
        <ModalButtons
          onCancel={onClose}
          onSave={() => onSave(picked.map((f) => ({ ...f, kind, addedById: me })))}
          saveLabel={picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'file' : 'files'}` : 'Add files'}
          disabled={!picked.length}
        />
      }
    >
      <Field label="Type of file">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {DESIGN_FILE_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </Field>
      <button type="button" className="photo-drop" onClick={() => input.current?.click()}>
        <Upload size={22} strokeWidth={1.5} />
        <span>{picked.length ? 'Choose more files' : 'Choose files: plans, 3D renders, drawings, PDFs'}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*,.pdf,.dwg,.skp"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files.length) photosToRecords(e.target.files).then((recs) => setPicked((now) => [...now, ...recs]))
          e.target.value = ''
        }}
      />
      {picked.length > 0 && (
        <ul className="item-list">
          {picked.map((f) => (
            <li key={f.id}>
              <FileText size={15} strokeWidth={1.75} className="item-icon" />
              <div>{f.name}</div>
              <span className="item-actions">
                <button type="button" className="icon-button icon-button-quiet" aria-label={`Leave out ${f.name}`} onClick={() => setPicked(picked.filter((x) => x.id !== f.id))}>
                  <X size={14} strokeWidth={1.75} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function DesignNotesDialog({ notes, onSave, onClose }) {
  const [text, setText] = useState(notes)
  return (
    <Modal title="Design notes" onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave(text.trim())} />}>
      <Field label="Notes" wide hint="Finishes, colours, layout decisions.">
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
    </Modal>
  )
}

// Add or change one planned material: an Inventory item, or custom-made.
export function MaterialDialog({ material, kind, me, onSave, onClose }) {
  const data = useData()
  const [m, setM] = useState(
    () => material ?? (kind === 'stock' ? { sku: '', qty: 1 } : { sku: '', name: '', unit: 'piece', price: '', qty: 1 }),
  )
  const isStock = material ? !!material.sku : kind === 'stock'
  const set = (key) => (e) => setM({ ...m, [key]: e.target.value })
  const info = isStock && m.sku ? plannedMaterialInfo(data, m) : null
  const price = isStock ? info?.price ?? 0 : Number(m.price) || 0
  const ok = Number(m.qty) > 0 && (isStock ? !!m.sku : !!m.name?.trim())
  function save() {
    onSave(
      isStock
        ? { id: material?.id ?? newId('mat'), sku: m.sku, qty: Number(m.qty), addedById: material?.addedById ?? me }
        : { id: material?.id ?? newId('mat'), sku: '', name: m.name.trim(), unit: m.unit, price: Number(m.price) || 0, qty: Number(m.qty), addedById: material?.addedById ?? me },
    )
  }
  return (
    <Modal
      title={material ? 'Edit material' : isStock ? 'Add a material from Inventory' : 'Add a custom-made item'}
      onClose={onClose}
      footer={<ModalButtons onCancel={onClose} onSave={save} saveLabel={material ? 'Save' : 'Add material'} disabled={!ok} />}
    >
      {isStock ? (
        <Field label="Inventory item">
          <select value={m.sku} onChange={set('sku')} autoFocus={!material}>
            <option value="">Pick an item…</option>
            {data.inventory.map((i) => (
              <option key={i.sku} value={i.sku}>
                {i.name} · {formatMoney(i.sellingPrice)} / {i.unit}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <>
          <Field label="What is it?">
            <input value={m.name} onChange={set('name')} placeholder="e.g. Pantry cupboards, made to measure" autoFocus={!material} />
          </Field>
          <div className="form-grid">
            <Field label="Unit">
              <select value={m.unit} onChange={set('unit')}>
                {UNITS.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Field>
            <Field label="Price each (LKR)">
              <input type="number" inputMode="decimal" min="0" value={m.price} onChange={set('price')} />
            </Field>
          </div>
        </>
      )}
      <Field label={`Quantity${info ? ` (${info.unit})` : !isStock ? ` (${m.unit})` : ''}`}>
        <input type="number" inputMode="decimal" min="0" value={m.qty} onChange={set('qty')} />
      </Field>
      {price > 0 && Number(m.qty) > 0 && (
        <p className="modal-total">
          Value: <strong>{formatMoney(price * Number(m.qty))}</strong>
        </p>
      )}
    </Modal>
  )
}

// Design files, design notes and the planned materials list. Nothing here
// holds stock. Before there's a quote, the materials are a plan that fills in
// the quote; once there is one, they follow its lines, and are changed by
// editing the quote.
export default function DesignMaterials({ job, canEdit, save, onOpenRecord }) {
  const data = useData()
  const auth = useAuth()
  const [dialog, setDialog] = useState(null)
  const editable = canEdit && !job.lost
  const quote = linkedQuote(data, job.id)
  const editMaterials = editable && !quote
  const materials = jobMaterials(data, job)
  const close = () => setDialog(null)

  const setDesign = (patch) => save({ design: { ...job.design, ...patch } })
  const total = materials.reduce((s, m) => s + Number(m.qty) * plannedMaterialInfo(data, m).price, 0)
  const saveMaterial = (m) => {
    const exists = job.materials.some((x) => x.id === m.id)
    save({ materials: exists ? job.materials.map((x) => (x.id === m.id ? m : x)) : [...job.materials, m] })
    close()
  }

  return (
    <div className="design-page">
      <Card
        title="Plans, 3D renders and drawings"
        count={job.design.files.length}
        actions={
          editable && (
            <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'files' })}>
              <Upload size={14} strokeWidth={1.75} />
              Add plans or drawings
            </button>
          )
        }
      >
        <FileGallery
          files={job.design.files}
          onRemove={editable ? (id) => window.confirm('Remove this file?') && setDesign({ files: job.design.files.filter((f) => f.id !== id) }) : undefined}
          empty="No design files yet. Add floor plans, 3D renders or drawings."
        />
      </Card>

      <Card
        title="Design notes"
        actions={
          editable && (
            <button type="button" className="btn btn-small" onClick={() => setDialog({ type: 'notes' })}>
              <PenLine size={14} strokeWidth={1.75} />
              {job.design.notes ? 'Edit notes' : 'Add notes'}
            </button>
          )
        }
      >
        {job.design.notes ? <p className="design-notes">{job.design.notes}</p> : <p className="card-empty">No design notes yet: finishes, colours, layout decisions.</p>}
      </Card>

      <Card
        title="Planned materials"
        count={materials.length}
        actions={
          editMaterials && (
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
        {quote ? (
          <div className="card-hint materials-linked">
            <span>
              These are the lines of {quote.id}, kept up to date with it. To change them, edit the quote.
            </span>
            {auth.can('quotes.edit') && canSeeQuote(data, auth, quote) && !job.lost && !quoteFinalLock(data, quote) && (
              <button type="button" className="btn btn-small" onClick={() => onOpenRecord('quotations', quote.id, { edit: true })}>
                <Pencil size={14} strokeWidth={1.75} />
                Edit {quote.id}
              </button>
            )}
          </div>
        ) : (
          <p className="card-hint">These become the lines of the quote when you press Make a quote at the top of the job.</p>
        )}
        {materials.length === 0 ? (
          <p className="card-empty">No materials planned yet.</p>
        ) : (
          <table className="table table-compact table-static">
            <thead>
              <tr>
                <th>Material</th>
                <th className="num">Qty</th>
                <th className="num">Price</th>
                <th className="num">Value</th>
                {editMaterials && <th />}
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const info = plannedMaterialInfo(data, m)
                return (
                  <tr key={m.id}>
                    <td className="wrap">
                      <div className="cell-main">{info.name}</div>
                      <div className="cell-sub">{info.item ? m.sku : 'Custom-made'}</div>
                    </td>
                    <td className="num">
                      {m.qty} {info.unit}
                    </td>
                    <td className="num">{formatMoney(info.price)}</td>
                    <td className="num">{formatMoney(Number(m.qty) * info.price)}</td>
                    {editMaterials && (
                      <td className="num row-actions">
                        <button type="button" className="icon-button icon-button-quiet" title="Edit" aria-label={`Edit ${info.name}`} onClick={() => setDialog({ type: 'material', material: m })}>
                          <Pencil size={14} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button-quiet"
                          title="Remove"
                          aria-label={`Remove ${info.name}`}
                          onClick={() => window.confirm(`Remove ${info.name}?`) && save({ materials: job.materials.filter((x) => x.id !== m.id) })}
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Estimated value (selling prices)</td>
                <td className="num cell-main">{formatMoney(total)}</td>
                {editMaterials && <td />}
              </tr>
            </tfoot>
          </table>
        )}
      </Card>

      {dialog?.type === 'files' && (
        <DesignFileDialog
          me={auth.user.id}
          onClose={close}
          onSave={(files) => {
            setDesign({ files: [...job.design.files, ...files] })
            close()
          }}
        />
      )}
      {dialog?.type === 'notes' && (
        <DesignNotesDialog
          notes={job.design.notes}
          onClose={close}
          onSave={(notes) => {
            setDesign({ notes })
            close()
          }}
        />
      )}
      {dialog?.type === 'material' && <MaterialDialog material={dialog.material} kind={dialog.kind} me={auth.user.id} onSave={saveMaterial} onClose={close} />}
    </div>
  )
}
