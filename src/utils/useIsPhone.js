import { useEffect, useState } from 'react'

const QUERY = '(max-width: 760px)'

// True on a phone-sized screen, kept up to date as the window changes. The
// same width the stylesheet uses for its phone layout.
export function useIsPhone() {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia(QUERY).matches)
  useEffect(() => {
    const media = window.matchMedia(QUERY)
    const update = () => setIsPhone(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return isPhone
}
