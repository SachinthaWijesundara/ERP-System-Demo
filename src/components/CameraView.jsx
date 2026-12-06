import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'

// The device's camera, live, inside the page: the back camera on a phone,
// the webcam on a laptop. Each press of Take photo hands back a photo file;
// the camera stays open for more until it's closed.
export default function CameraView({ onShot, onClose }) {
  const video = useRef(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let stream = null
    let stopped = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (video.current) video.current.srcObject = s
      })
      .catch((e) =>
        setError(
          e.name === 'NotAllowedError'
            ? 'Camera access is blocked. Allow the camera for this site in the browser, then open it again.'
            : 'No camera could be opened on this device. Use Choose photos instead.',
        ),
      )
    // Closing the camera or the pop-up turns the camera off.
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  function shoot() {
    const v = video.current
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d').drawImage(v, 0, 0)
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
    canvas.toBlob((blob) => blob && onShot(new File([blob], `photo-${stamp}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.9)
  }

  return (
    <div className="camera-view">
      {error ? <p className="field-error">{error}</p> : <video ref={video} autoPlay playsInline muted onLoadedMetadata={() => setReady(true)} />}
      <div className="camera-actions">
        {!error && (
          <button type="button" className="btn btn-primary" onClick={shoot} disabled={!ready}>
            <Camera size={15} strokeWidth={1.75} />
            Take photo
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Close camera
        </button>
      </div>
    </div>
  )
}
