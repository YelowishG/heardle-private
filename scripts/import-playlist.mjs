import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import yts from 'yt-search'
import { mergeUniqueCatalog, parseArtistTitle, uniqueSongId } from './catalog-utils.mjs'

const [playlistInput, genreInput = 'OPM'] = process.argv.slice(2)
if (!playlistInput) throw new Error('Pass a public YouTube playlist URL or playlist ID.')
const playlistId = (() => {
  try { return new URL(playlistInput).searchParams.get('list') ?? playlistInput.trim() }
  catch { return playlistInput.trim() }
})()
if (!playlistId) throw new Error('Could not read a playlist ID.')

const playlist = await yts({ listId: playlistId })
const videos = Array.isArray(playlist.videos) ? playlist.videos : []
const catalogFile = new URL('../src/data/songs.json', import.meta.url)
const current = JSON.parse(await readFile(catalogFile, 'utf8'))
const additions = []
const excluded = /\b(cover|karaoke|sped\s*up|slowed|live|concert|nightcore|reaction|tutorial)\b/i

for (const video of videos) {
  const videoId = video.videoId ?? video.id
  if (!/^[\w-]{11}$/.test(videoId ?? '') || excluded.test(video.title ?? '') || excluded.test(video.author?.name ?? '')) continue
  const parsed = parseArtistTitle(video.title, video.author?.name ?? '')
  if (!parsed.artist || !parsed.title) continue
  try {
    const url = new URL('https://www.youtube.com/oembed')
    url.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' }).toString()
    if ((await fetch(url)).status !== 200) continue
  } catch { continue }
  additions.push({ id: uniqueSongId(genreInput.trim() || 'OPM', parsed.artist, parsed.title, videoId), title: parsed.title, artist: parsed.artist, genre: genreInput.trim() || 'OPM', youtubeId: videoId, startSeconds: 0 })
}

const output = mergeUniqueCatalog(current, additions)
if (output.length === current.length) process.exit(0)
await writeFile(catalogFile, `${JSON.stringify(output, null, 2)}\n`, 'utf8')
execFileSync('git', ['add', 'src/data/songs.json'], { stdio: 'inherit' })
execFileSync('git', ['commit', '-m', `Import ${output.length - current.length} verified playlist tracks`], { stdio: 'inherit' })
execFileSync('git', ['push', 'origin', 'HEAD:main'], { stdio: 'inherit' })
