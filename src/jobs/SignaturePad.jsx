import { useEffect, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'

// The client signs with a finger or the mouse. `onSave(image, name)` gets the
// signature as a picture (a PNG data URL) and the name typed under it.
export default function SignaturePad({ defaultName, onSave, onCancel }) {
  const canvas = useRef(null)
  const drawing = useRef(false)
  const [hasInk, setHasInk] = useState(false)
  const [name, setName] = useState(defaultName ?? '')

  // Match the drawing surface to its size on screen so lines aren't blurry.
  useEffect(() => {
    const c = canvas.current
    const ratio = window.devicePixelRatio || 1
    c.width = c.clientWidth * ratio
    c.height = c.clientHeight * ratio
    const ctx = c.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1f1d1a'
  }, [])

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  function down(e) {
    drawing.current = true
    canvas.current.setPointerCapture(e.pointerId)
    const ctx = canvas.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(...point(e))
  }
  function move(e) {
    if (!drawing.current) return
    const ctx = canvas.current.getContext('2d')
    ctx.lineTo(...point(e))
    ctx.stroke()
    setHasInk(true)
  }
  const up = () => (drawing.current = false)
  function clear() {
    const c = canvas.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    setHasInk(false)
  }

  return (
    <div className="sig">
      <canvas
        ref={canvas}
        className="sig-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        aria-label="Signature area: sign here with a finger or the mouse"
      />
      <div className="sig-row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name of the person signing" aria-label="Name of the person signing" />
        <button type="button" className="btn btn-small" onClick={clear}>
          <Eraser size={14} strokeWidth={1.75} />
          Clear
        </button>
        {onCancel && (
          <button type="button" className="btn btn-small" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn-primary btn-small" disabled={!hasInk || !name.trim()} onClick={() => onSave(canvas.current.toDataURL('image/png'), name.trim())}>
          Save signature
        </button>
      </div>
    </div>
  )
}
