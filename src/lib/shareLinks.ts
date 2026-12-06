const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function trackIdToShortCode(trackId: string): string {
  if (!UUID_RE.test(trackId)) return trackId
  const hex = trackId.replace(/-/g, '')
  const bytes = new Uint8Array(hex.match(/.{2}/g)!.map(pair => parseInt(pair, 16)))
  let binary = ''
  bytes.forEach(byte => { binary += String.fromCharCode(byte) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function shortCodeToTrackId(code: string | null): string | null {
  if (!code) return null
  try {
    const base64 = code.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - code.length % 4) % 4)
    const binary = atob(base64)
    if (binary.length !== 16) return null
    const hex = Array.from(binary, char => char.charCodeAt(0).toString(16).padStart(2, '0')).join('')
    const uuid = hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20)
    return UUID_RE.test(uuid) ? uuid : null
  } catch { return null }
}
