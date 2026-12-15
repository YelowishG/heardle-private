import type { Song } from '../types'

export interface Challenge { title: string; artist: string; youtubeId: string; startSeconds: number }

export function encodeChallenge(challenge: Challenge): string {
  const bytes = new TextEncoder().encode(JSON.stringify(challenge))
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function decodeChallenge(encoded: string): Challenge | null {
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const value = JSON.parse(new TextDecoder().decode(bytes)) as Partial<Challenge>
    if (typeof value.title !== 'string' || typeof value.artist !== 'string' || typeof value.youtubeId !== 'string'
      || !/^[\w-]{11}$/.test(value.youtubeId) || typeof value.startSeconds !== 'number' || !Number.isFinite(value.startSeconds)
      || value.startSeconds < 0) return null
    return { title: value.title, artist: value.artist, youtubeId: value.youtubeId, startSeconds: value.startSeconds }
  } catch { return null }
}

export function songFromChallenge(challenge: Challenge): Song {
  return { id: `challenge-${challenge.youtubeId}`, ...challenge, genre: 'Friend challenge' }
}

export function challengeUrl(challenge: Challenge): string {
  const url = new URL(window.location.href)
  url.hash = `challenge=${encodeChallenge(challenge)}`
  return url.toString()
}

export function challengeFromLocation(): Challenge | null {
  const value = new URLSearchParams(window.location.hash.slice(1)).get('challenge')
  return value ? decodeChallenge(value) : null
}
