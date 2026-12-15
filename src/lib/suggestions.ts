import { normalize } from './game'

export interface SongSuggestion { id: string; title: string; artist: string; genre: string }

export function mergeSongSuggestions(local: SongSuggestion[], external: SongSuggestion[], limit = 12): SongSuggestion[] {
  const seen = new Set<string>()
  const merged: SongSuggestion[] = []
  for (const item of [...local, ...external]) {
    const key = `${normalize(item.artist)}:${normalize(item.title)}`
    if (!item.title || !item.artist || seen.has(key)) continue
    seen.add(key)
    merged.push(item)
    if (merged.length >= limit) break
  }
  return merged
}
