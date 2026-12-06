import { useRef, useState } from 'react'
import { Camera, ImagePlus, MapPin, Plus, X } from 'lucide-react'
import Modal, { ModalButtons } from '../components/Modal.jsx'
import Field from '../components/Field.jsx'
import { photosToRecords } from '../utils/photos.js'
import CameraView from '../components/CameraView.jsx'
import { formatDate, todayIso } from '../utils/format.js'
import { VISIT_STATUSES, PHOTO_KINDS, ROOM_NAMES, emptyRoom, newId, roomArea, roomPerimeterFt, ftToM } from './jobFields.js'
import TeamPicker from './TeamPicker.jsx'
import SignaturePad from './SignaturePad.jsx'

// One pop-up per thing that can be added to a site visit. Each keeps its own
// draft and only hands it back when Save is pressed.

function BookingDialog({ visit, isNew, job, onSave, onClose }) {
  const [d, setD] = useState({ date: visit.date, time: visit.time, status: visit.status, teamIds: visit.teamIds, access: visit.access })
  const set = (patch) => setD({ ...d, ...patch })
  return (
    <Modal
      title={isNew ? 'Book a site visit' : 'Edit the booking'}
      onClose={onClose}
      footer={<ModalButtons onCancel={onClose} onSave={() => onSave(d)} saveLabel={isNew ? 'Book the visit' : 'Save'} disabled={!d.date} />}
    >
      <div className="form-grid">
        <Field label="Date">
          <input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Time">
          <input type="time" value={d.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      </div>
      {!isNew && (
        <div className="field">
          <span className="field-label">Status</span>
          <div className="segmented" role="group" aria-label="Visit status">
            {VISIT_STATUSES.map((s) => (
              <button key={s} type="button" className={d.status === s ? 'is-active' : ''} onClick={() => set({ status: s })}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <span className="field-label">Who goes</span>
        <TeamPicker value={d.teamIds} onChange={(teamIds) => set({ teamIds })} />
      </div>
      <Field label="Getting there and access" wide hint="Parking, lift or stairs, gate code, hours work is allowed.">
        <textarea rows={2} value={d.access} onChange={(e) => set({ access: e.target.value })} />
      </Field>
      {job.site && (
        <p className="cell-sub modal-note">
          <MapPin size={13} strokeWidth={1.75} /> {job.site.address}, {job.site.city}
        </p>
      )}
    </Modal>
  )
}

function BriefDialog({ visit, onSave, onClose }) {
  const [b, setB] = useState(visit.brief)
  const set = (key) => (e) => setB({ ...b, [key]: e.target.value })
  return (
    <Modal title="Client’s brief" subtitle="What the client told you they want." onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave({ brief: b })} />}>
      <div className="form-grid">
        <Field label="Budget">
          <input value={b.budget} onChange={set('budget')} placeholder="e.g. LKR 400,000 to 500,000" autoFocus />
        </Field>
        <Field label="Style they like">
          <input value={b.style} onChange={set('style')} placeholder="e.g. Light oak, modern" />
        </Field>
        <Field label="When they want it done">
          <input value={b.timeline} onChange={set('timeline')} placeholder="e.g. Before Christmas" />
        </Field>
        <Field label="Things to keep or avoid">
          <input value={b.keep} onChange={set('keep')} placeholder="e.g. Keep the dining table" />
        </Field>
      </div>
    </Modal>
  )
}

function RoomDialog({ room, me, onSave, onClose }) {
  const isNew = !room
  const [r, setR] = useState(() => room ?? { ...emptyRoom(''), addedById: me })
  const set = (patch) => setR({ ...r, ...patch })
  const area = roomArea(r)
  const perim = roomPerimeterFt(r)
  const setWindow = (i, patch) => set({ windows: r.windows.map((w, j) => (j === i ? { ...w, ...patch } : w)) })
  return (
    <Modal
      title={isNew ? 'Add a room' : `Edit ${room.name}`}
      onClose={onClose}
      wide
      footer={<ModalButtons onCancel={onClose} onSave={() => onSave(r)} saveLabel={isNew ? 'Add room' : 'Save'} disabled={!r.name.trim()} />}
    >
      <Field label="Room">
        <input value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Living room" autoFocus={isNew} />
      </Field>
      {isNew && (
        <div className="chip-picker modal-chips">
          {ROOM_NAMES.map((n) => (
            <button key={n} type="button" className={`pick-chip${r.name === n ? ' is-on' : ''}`} onClick={() => set({ name: n })}>
              {n}
            </button>
          ))}
        </div>
      )}
      <div className="field">
        <span className="field-label">Sizes in feet</span>
        <div className="room-sizes">
          {[
            ['length', 'Length'],
            ['width', 'Width'],
            ['height', 'Ceiling height'],
          ].map(([key, label]) => (
            <label key={key} className="size-input">
              <span>{label}</span>
              <input type="number" inputMode="decimal" min="0" step="0.5" value={r[key]} onChange={(e) => set({ [key]: e.target.value })} />
              <em>ft</em>
            </label>
          ))}
          <div className="room-result">
            {area ? (
              <>
                <strong>{area.toLocaleString('en-LK')} sqft</strong>
                <span>
                  {ftToM(perim)} m skirting ({perim} ft)
                </span>
              </>
            ) : (
              <span>The area is worked out once length and width are in.</span>
            )}
          </div>
        </div>
      </div>
      <div className="field">
        <span className="field-label">Windows (for curtains and blinds)</span>
        <div className="room-windows">
          {r.windows.map((w, i) => (
            <span key={i} className="window">
              <input type="number" inputMode="decimal" min="0" step="0.5" value={w.w} onChange={(e) => setWindow(i, { w: e.target.value })} aria-label="Window width in feet" />
              ×
              <input type="number" inputMode="decimal" min="0" step="0.5" value={w.h} onChange={(e) => setWindow(i, { h: e.target.value })} aria-label="Window height in feet" />
              ft
              <button type="button" className="icon-button icon-button-quiet" aria-label="Remove this window" onClick={() => set({ windows: r.windows.filter((_, j) => j !== i) })}>
                <X size={13} strokeWidth={2} />
              </button>
            </span>
          ))}
          <button type="button" className="btn btn-small" onClick={() => set({ windows: [...r.windows, { w: '', h: '' }] })}>
            <Plus size={14} strokeWidth={1.75} />
            Add a window
          </button>
        </div>
      </div>
      <Field label="Notes for this room" wide>
        <input value={r.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. Floor dips near the balcony door" />
      </Field>
    </Modal>
  )
}

function PhotoDialog({ visit, me, onSave, onClose }) {
  const [room, setRoom] = useState('')
  const [kind, setKind] = useState(PHOTO_KINDS[0])
  const [picked, setPicked] = useState([])
  const [camera, setCamera] = useState(false)
  const input = useRef(null)
  const phoneCamera = useRef(null)
  const add = (files) => photosToRecords(files).then((recs) => setPicked((now) => [...now, ...recs]))
  // The camera opens inside the page where the browser allows it; otherwise
  // the phone's own camera app takes the photo.
  const openCamera = () => (navigator.mediaDevices?.getUserMedia ? setCamera(true) : phoneCamera.current?.click())
  function save() {
    const caption = [room || 'Whole site', kind].join(' · ')
    onSave(picked.map((p) => ({ ...p, room, kind, caption, addedById: me })))
  }
  return (
    <Modal
      title="Add photos"
      onClose={onClose}
      footer={<ModalButtons onCancel={onClose} onSave={save} saveLabel={picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'photo' : 'photos'}` : 'Add photos'} disabled={!picked.length} />}
    >
      <div className="form-grid">
        <Field label="Room">
          <select value={room} onChange={(e) => setRoom(e.target.value)}>
            <option value="">Whole site</option>
            {visit.rooms.map((r) => (
              <option key={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Type of photo">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {PHOTO_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
      </div>
      {camera ? (
        <CameraView onShot={(file) => add([file])} onClose={() => setCamera(false)} />
      ) : (
        <div className="form-grid">
          <button type="button" className="photo-drop" onClick={openCamera}>
            <Camera size={22} strokeWidth={1.5} />
            <span>Open camera</span>
          </button>
          <button type="button" className="photo-drop" onClick={() => input.current?.click()}>
            <ImagePlus size={22} strokeWidth={1.5} />
            <span>{picked.length ? 'Choose more photos' : 'Choose photos'}</span>
          </button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files.length) add(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={phoneCamera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          if (e.target.files.length) add(e.target.files)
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

function ProblemDialog({ visit, problem, me, onSave, onClose }) {
  const [text, setText] = useState(problem?.text ?? '')
  const [room, setRoom] = useState(problem?.room ?? '')
  return (
    <Modal
      title={problem ? 'Edit the problem' : 'Add a problem'}
      subtitle="Anything that affects the work: damp, an uneven floor, sockets to move."
      onClose={onClose}
      footer={
        <ModalButtons
          onCancel={onClose}
          onSave={() => onSave({ id: problem?.id ?? newId('problem'), addedById: problem?.addedById ?? me, room, text: text.trim() })}
          saveLabel={problem ? 'Save' : 'Add problem'}
          disabled={!text.trim()}
        />
      }
    >
      <Field label="What’s the problem?" wide>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Damp patch behind the door" autoFocus />
      </Field>
      <Field label="Where">
        <select value={room} onChange={(e) => setRoom(e.target.value)}>
          <option value="">Whole site</option>
          {visit.rooms.map((r) => (
            <option key={r.id}>{r.name}</option>
          ))}
        </select>
      </Field>
    </Modal>
  )
}

function NoteDialog({ onSave, onClose }) {
  const [text, setText] = useState('')
  return (
    <Modal title="Add a note" onClose={onClose} footer={<ModalButtons onCancel={onClose} onSave={() => onSave(text.trim())} saveLabel="Add note" disabled={!text.trim()} />}>
      <Field label="Note" wide hint="Anything else seen or agreed on site.">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
    </Modal>
  )
}

function SignDialog({ visit, clientName, onSave, onClose }) {
  return (
    <Modal title="Client signs" subtitle="Ask the client to check the rooms and sizes, then sign with a finger or the mouse." onClose={onClose} wide>
      <SignaturePad defaultName={visit.signature?.name ?? clientName} onCancel={onClose} onSave={(image, name) => onSave({ image, name, on: todayIso() })} />
    </Modal>
  )
}

// Opens the right pop-up for `dialog.type` and saves the result into the
// visit. `onSaveVisit` gets the whole updated visit.
export default function VisitDialog({ dialog, visit, job, me, myName, clientName, onSaveVisit, onClose }) {
  const done = (patch) => {
    onSaveVisit({ ...visit, ...patch })
    onClose()
  }
  switch (dialog.type) {
    case 'booking':
      return <BookingDialog visit={visit} isNew={dialog.isNew} job={job} onSave={done} onClose={onClose} />
    case 'brief':
      return <BriefDialog visit={visit} onSave={done} onClose={onClose} />
    case 'room': {
      const room = visit.rooms.find((r) => r.id === dialog.roomId)
      return (
        <RoomDialog
          room={room}
          me={me}
          onClose={onClose}
          onSave={(r) => done({ rooms: room ? visit.rooms.map((x) => (x.id === r.id ? r : x)) : [...visit.rooms, r] })}
        />
      )
    }
    case 'photo':
      return <PhotoDialog visit={visit} me={me} onClose={onClose} onSave={(photos) => done({ photos: [...visit.photos, ...photos] })} />
    case 'problem': {
      const problem = visit.problems.find((p) => p.id === dialog.problemId)
      return (
        <ProblemDialog
          visit={visit}
          problem={problem}
          me={me}
          onClose={onClose}
          onSave={(p) => done({ problems: problem ? visit.problems.map((x) => (x.id === p.id ? p : x)) : [...visit.problems, p] })}
        />
      )
    }
    case 'note':
      return <NoteDialog onClose={onClose} onSave={(text) => done({ notes: [visit.notes, `${text} (${myName}, ${formatDate(todayIso())})`].filter(Boolean).join('\n') })} />
    case 'sign':
      return <SignDialog visit={visit} clientName={clientName} onClose={onClose} onSave={(signature) => done({ signature })} />
    default:
      return null
  }
}
