import { useData } from '../data/DataContext.jsx'
import { roleOf } from '../staff/staffFields.js'

// Who goes: tap a name to add or remove them. Only registered, active staff
// are offered; anyone already chosen stays shown even if since turned off.
export default function TeamPicker({ value, onChange, disabled }) {
  const data = useData()
  const people = data.staff.filter((p) => (p.status === 'Active' && p.roleId !== 'admin') || value.includes(p.id))
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="chip-picker" role="group" aria-label="Who goes">
      {people.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`pick-chip${value.includes(p.id) ? ' is-on' : ''}`}
          onClick={() => toggle(p.id)}
          disabled={disabled}
          aria-pressed={value.includes(p.id)}
        >
          {p.name}
          <span>{roleOf(data.roles, p)?.label}</span>
        </button>
      ))}
    </div>
  )
}
