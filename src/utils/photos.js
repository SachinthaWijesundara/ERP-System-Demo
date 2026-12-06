// Photos picked from the phone or computer are shrunk and kept as small
// images inside the saved data, so they're still there after a refresh.
// Anything that isn't a picture (a PDF drawing) only lives in this page's
// memory, as before.

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
const todayIso = () => new Date().toISOString().slice(0, 10)

// A picture file, shrunk so its longest side is at most `max` pixels.
export function shrinkImage(file, max = 900, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Not a picture'))
    }
    img.src = url
  })
}

const isPicture = (file) => file.type?.startsWith('image/')

// Files into records the app can show and keep.
export async function photosToRecords(fileList, extra = {}) {
  return Promise.all(
    [...fileList].map(async (file) => {
      let url
      if (isPicture(file)) {
        try {
          url = await shrinkImage(file)
        } catch {
          url = URL.createObjectURL(file)
        }
      } else {
        url = URL.createObjectURL(file)
      }
      return {
        id: newId(),
        name: file.name,
        caption: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        addedOn: todayIso(),
        type: isPicture(file) ? 'image/jpeg' : file.type,
        url,
        ...extra,
      }
    }),
  )
}

// The newest picture among some file records, or null.
export function latestPhoto(files = []) {
  return [...files].reverse().find((f) => f.url && (f.type?.startsWith('image/') || f.url.startsWith('data:image'))) ?? null
}
