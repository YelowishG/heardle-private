import { readFile, writeFile } from 'node:fs/promises'
import yts from 'yt-search'
import { mergeUniqueCatalog, normalizeTrackPart, uniqueSongId } from './catalog-utils.mjs'

const file = new URL('../src/data/songs.json', import.meta.url)
const genreTerms = [
  ['Pop', ['pop hits', 'top pop songs popular hits', 'new pop songs', 'pop music hits 2025', 'pop songs official audio', 'Taylor Swift songs', 'Dua Lipa songs', 'Olivia Rodrigo songs', 'Bruno Mars songs']],
  ['Hip-Hop/Rap', ['hip hop rap hits']],
  ['Rock/Alt', ['alternative rock hits']],
  ['R&B/Soul', ['r&b soul hits']],
  ['Indie', ['indie hits']],
  ['Electronic/EDM', ['electronic dance hits']],
  ['K-Pop', ['k-pop hits']],
  ['80s/90s/2000s Throwbacks', ['80s 90s 2000s hits']],
  ['Movie & Anime Soundtracks', ['movie anime soundtrack songs']],
  ['Latin/Global', ['latin global hits']],
]
const opmTerms = ['OPM hits', 'Eraserheads', 'Ben&Ben', 'Moira Dela Torre', 'Sarah Geronimo', 'IV of Spades', 'December Avenue', 'Sponge Cola', 'Rivermaya', 'Parokya ni Edgar', 'Yeng Constantino', 'Regine Velasquez', 'Apo Hiking Society', 'Zack Tabudlo', 'TJ Monterde', 'KZ Tandingan', 'Unique Salonga', 'Silent Sanctuary']
const EXCLUDED = /\b(cover|karaoke|sped\s*up|slowed|live|concert|nightcore|8d audio|reaction|tutorial)\b/i
const LIMIT_PER_REQUEST = 200

async function getITunes(term, country = 'US') {
  const url = new URL('https://itunes.apple.com/search')
  url.search = new URLSearchParams({ term, country, entity: 'song', limit: String(LIMIT_PER_REQUEST) }).toString()
  const response = await fetch(url)
  if (!response.ok) return []
  const body = await response.json()
  return Array.isArray(body.results) ? body.results : []
}

function blocked(video) {
  return EXCLUDED.test(video.title ?? '') || EXCLUDED.test(video.author?.name ?? '')
}

async function embeddable(videoId) {
  if (!/^[\w-]{11}$/.test(videoId ?? '')) return false
  try {
    const url = new URL('https://www.youtube.com/oembed')
    url.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' }).toString()
    return (await fetch(url)).status === 200
  } catch { return false }
}

async function findVideo(track) {
  const terms = [`${track.artistName} ${track.trackName} Topic`, `${track.artistName} ${track.trackName} Official Audio`]
  for (const query of terms) {
    try {
      const result = await yts({ query })
      const videos = Array.isArray(result.videos) ? result.videos : []
      for (const video of videos.slice(0, 8)) {
        const id = video.videoId ?? video.id
        if (blocked(video) || !await embeddable(id)) continue
        const title = normalizeTrackPart(video.title)
        const artist = normalizeTrackPart(track.artistName)
        const song = normalizeTrackPart(track.trackName)
        const channel = normalizeTrackPart(video.author?.name)
        if (!title.includes(song) || (!title.includes(artist) && !channel.includes(artist) && !/\btopic\b/i.test(video.author?.name ?? ''))) continue
        return id
      }
    } catch { /* Try the alternate official-audio query. */ }
  }
  return null
}

function countGenre(songs, genre) { return songs.filter((song) => song.genre === genre).length }

async function makeRecords(genre, terms, country, existing) {
  const found = []
  const tried = new Set()
  for (const term of terms) {
    const tracks = await getITunes(term, country)
    for (const track of tracks) {
      if (!track.trackName || !track.artistName) continue
      const key = `${normalizeTrackPart(track.artistName)}:${normalizeTrackPart(track.trackName)}`
      if (tried.has(key)) continue
      tried.add(key)
      if (existing.some((song) => normalizeTrackPart(song.artist) === normalizeTrackPart(track.artistName) && normalizeTrackPart(song.title) === normalizeTrackPart(track.trackName))) continue
      const youtubeId = await findVideo(track)
      if (!youtubeId) continue
      if (existing.some((song) => song.youtubeId === youtubeId) || found.some((song) => song.youtubeId === youtubeId)) continue
      found.push({ id: uniqueSongId(genre, track.artistName, track.trackName, youtubeId), title: track.trackName, artist: track.artistName, genre, youtubeId, startSeconds: 0 })
      if (found.length + countGenre(existing, genre) >= (genre === 'OPM' ? 50 : 30)) return found
    }
  }
  return found
}

const current = JSON.parse(await readFile(file, 'utf8'))
let additions = []
for (const [genre, terms] of genreTerms) {
  if (countGenre(current, genre) + countGenre(additions, genre) < 30) {
    const found = await makeRecords(genre, terms, 'US', [...current, ...additions])
    additions = mergeUniqueCatalog(additions, found)
  }
}
if (countGenre(current, 'OPM') + countGenre(additions, 'OPM') < 50) {
  const found = await makeRecords('OPM', opmTerms, 'PH', [...current, ...additions])
  additions = mergeUniqueCatalog(additions, found)
}
const output = mergeUniqueCatalog(current, additions)
await writeFile(file, `${JSON.stringify(output, null, 2)}\n`, 'utf8')
console.log(`Final track count: ${output.length}`)
