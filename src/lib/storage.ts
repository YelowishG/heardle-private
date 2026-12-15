import type { Song, Stats } from '../types'
import { emptyStats } from './game'

const CUSTOM_KEY = 'just-us-heardle-custom-songs'
const STATS_KEY = 'just-us-heardle-stats'
const START_OVERRIDES_KEY = 'just-us-heardle-start-overrides'

export type StartOverrides = Record<string, number>

export function loadStartOverrides(): StartOverrides {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(START_OVERRIDES_KEY) ?? '{}')
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= 0))
  } catch { return {} }
}
export function saveStartOverrides(overrides: StartOverrides): void { localStorage.setItem(START_OVERRIDES_KEY, JSON.stringify(overrides)) }

export function loadCustomSongs(): Song[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter(isSong) : []
  } catch { return [] }
}
export function saveCustomSongs(songs: Song[]): void { localStorage.setItem(CUSTOM_KEY, JSON.stringify(songs)) }
export function loadStats(): Stats {
  try {
    const value = JSON.parse(localStorage.getItem(STATS_KEY) ?? 'null') as Partial<Stats> | null
    if (value && typeof value.gamesPlayed === 'number' && Array.isArray(value.distribution)) return { ...emptyStats(), ...value }
  } catch { /* reset malformed local data */ }
  return emptyStats()
}
export function saveStats(stats: Stats): void { localStorage.setItem(STATS_KEY, JSON.stringify(stats)) }
export function isSong(value: unknown): value is Song {
  if (!value || typeof value !== 'object') return false
  const song = value as Partial<Song>
  return ['id', 'title', 'artist', 'genre', 'youtubeId'].every((key) => typeof song[key as keyof Song] === 'string')
    && typeof song.startSeconds === 'number' && Number.isFinite(song.startSeconds) && song.startSeconds >= 0
    && /^[\w-]{11}$/.test(song.youtubeId ?? '')
}
