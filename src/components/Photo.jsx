import { useRef, useState } from 'react'
import { Camera, ImagePlus, Trash2, Package } from 'lucide-react'
import { shrinkImage } from '../utils/photos.js'

// One photo for a record (a product, a staff member, a client): shows it,
// and lets it be added, changed or removed. Kept small inside the saved data.
export function PhotoPicker({ value, onChange, round = false, size = 600, label = 'photo', disabled = false }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(file) {
    setError('')
    setBusy(true)
    try {
      onChange(await shrinkImage(file, size, 0.8))
    } catch {
      setError('That file isn’t a picture. Choose a JPG or PNG.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`photo-picker${round ? ' is-round' : ''}`}>
      <div className="photo-picker-frame">{value ? <img src={value} alt="" /> : <Camera size={round ? 22 : 26} strokeWidth={1.4} />}</div>
      {!disabled && (
        <div className="photo-picker-actions">
          <button type="button" className="btn btn-small" onClick={() => input.current?.click()} disabled={busy}>
            <ImagePlus size={14} strokeWidth={1.75} />
            {busy ? 'Adding…' : value ? `Change ${label}` : `Add ${label}`}
          </button>
          {value && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange('')}>
              <Trash2 size={14} strokeWidth={1.75} />
              Remove
            </button>
          )}
          <span className="cell-sub">A phone photo is fine; it’s made smaller automatically.</span>
          {error && <span className="field-error">{error}</span>}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) pick(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}

// A product's photo, or a soft box with an icon when there isn't one.
export function ProductThumb({ item, size = 'sm' }) {
  return (
    <span className={`product-thumb product-thumb-${size}`}>
      {item?.photo ? <img src={item.photo} alt="" loading="lazy" /> : <Package size={size === 'lg' ? 34 : 16} strokeWidth={1.5} />}
    </span>
  )
}

const initialsOf = (name = '') =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

// A person's photo, or their initials.
export function Avatar({ person, large = false, className = '' }) {
  return (
    <span className={`person-mark${large ? ' person-mark-large' : ''}${person?.photo ? ' has-photo' : ''} ${className}`.trim()}>
      {person?.photo ? <img src={person.photo} alt="" /> : initialsOf(person?.name)}
    </span>
  )
}
