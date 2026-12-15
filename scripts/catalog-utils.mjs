const JUNK = /\s*[([]\s*(?:official\s+(?:music\s+video|video|audio)|music\s+video|lyrics?(?:\s+video)?|audio|visuali[sz]er|4k|hd|topic|lyric video|official)\s*[)\]]\s*/ig
const SUFFIX = /\s*[-|–—]\s*(?:official\s+(?:music\s+video|audio)|music\s+video|lyrics?|audio|topic)\s*$/i

export function cleanVideoTitle(value) {
  return String(value ?? '').replace(JUNK, ' ').replace(SUFFIX, '').replace(/\s+/g, ' ').trim()
}

export function parseArtistTitle(value, fallbackArtist = '') {
  const cleaned = cleanVideoTitle(value)
  const separator = cleaned.match(/^(.+?)\s+[-–—|]\s+(.+)$/)
  if (separator) return { artist: cleanVideoTitle(separator[1]), title: cleanVideoTitle(separator[2]) }
  const title = cleanVideoTitle(cleaned.replace(SUFFIX, ''))
  return { artist: cleanVideoTitle(fallbackArtist), title }
}

export function normalizeTrackPart(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function mergeUniqueCatalog(existing, incoming) {
  const result = [...existing]
  const ids = new Set(result.map((song) => song.id))
  const videos = new Set(result.map((song) => song.youtubeId))
  const names = new Set(result.map((song) => `${normalizeTrackPart(song.artist)}:${normalizeTrackPart(song.title)}`))
  for (const song of incoming) {
    const name = `${normalizeTrackPart(song.artist)}:${normalizeTrackPart(song.title)}`
    if (ids.has(song.id) || videos.has(song.youtubeId) || names.has(name)) continue
    result.push(song)
    ids.add(song.id); videos.add(song.youtubeId); names.add(name)
  }
  return result
}

export function uniqueSongId(genre, artist, title, youtubeId) {
  const slug = normalizeTrackPart(`${genre}-${artist}-${title}`).slice(0, 70) || 'track'
  return `${slug}-${youtubeId}`
}
