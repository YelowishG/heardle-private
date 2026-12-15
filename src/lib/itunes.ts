import type { SongSuggestion } from './suggestions'

interface ITunesResult { trackId?: number; trackName?: string; artistName?: string; primaryGenreName?: string }
const cache = new Map<string, SongSuggestion[]>()

export async function searchITunesSongs(query: string): Promise<SongSuggestion[]> {
  const term = query.trim().toLowerCase()
  if (term.length < 2) return []
  const countries = ['US', 'PH']
  const results = await Promise.all(countries.map(async (country) => {
    const key = `${country}:${term}`
    const cached = cache.get(key)
    if (cached) return cached
    const url = new URL('https://itunes.apple.com/search')
    url.search = new URLSearchParams({ term, country, entity: 'song', limit: '15' }).toString()
    const response = await fetch(url)
    if (!response.ok) throw new Error(`iTunes search failed (${response.status})`)
    const body = await response.json() as { results?: ITunesResult[] }
    const songs = (body.results ?? []).filter((item) => item.trackName && item.artistName).map((item) => ({
      id: `itunes-${country}-${item.trackId ?? `${item.artistName}-${item.trackName}`}`,
      title: item.trackName!, artist: item.artistName!, genre: item.primaryGenreName ?? 'Music',
    }))
    cache.set(key, songs)
    return songs
  }))
  return results.flat()
}

export function clearITunesCache() { cache.clear() }
