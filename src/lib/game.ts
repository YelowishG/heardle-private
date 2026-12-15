import type { RoundState, Song, Stats } from '../types'
import { ROUND_CLIP_SECONDS } from '../config'

export const initialRound = (): RoundState => ({ status: 'playing', attempt: 0, guesses: 0, skips: 0 })

export function wrongGuess(state: RoundState): RoundState {
  if (state.status !== 'playing') return state
  const attempt = state.attempt + 1
  return { ...state, attempt, guesses: state.guesses + 1, status: attempt >= ROUND_CLIP_SECONDS.length ? 'lost' : 'playing' }
}

export function skipGuess(state: RoundState): RoundState {
  if (state.status !== 'playing') return state
  const attempt = state.attempt + 1
  return { ...state, attempt, skips: state.skips + 1, status: attempt >= ROUND_CLIP_SECONDS.length ? 'lost' : 'playing' }
}

export function winRound(state: RoundState): RoundState {
  return state.status === 'playing' ? { ...state, status: 'won' } : state
}

export function clipSeconds(state: RoundState): number {
  return ROUND_CLIP_SECONDS[Math.min(state.attempt, ROUND_CLIP_SECONDS.length - 1)]
}

export function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return row[b.length]
}

export function fuzzyScore(query: string, target: string): number {
  const q = normalize(query)
  const t = normalize(target)
  if (!q || !t) return 0
  if (t.includes(q)) return 1 - (t.length - q.length) / (t.length * 3)
  const distance = editDistance(q, t)
  const similarity = 1 - distance / Math.max(q.length, t.length)
  return similarity >= 0.58 ? similarity : 0
}

export function matchGuess(query: string, song: Song): boolean {
  const q = normalize(query)
  if (!q) return false
  return Math.max(fuzzyScore(q, song.title), fuzzyScore(q, song.artist), fuzzyScore(q, `${song.title}${song.artist}`)) >= 0.64
}

export function searchSongs(query: string, songs: Song[]): Song[] {
  if (!query.trim()) return []
  return songs.map((song) => ({ song, score: Math.max(fuzzyScore(query, song.title), fuzzyScore(query, song.artist)) }))
    .filter(({ score }) => score >= 0.38).sort((a, b) => b.score - a.score).slice(0, 6).map(({ song }) => song)
}

export function chooseSong(songs: Song[], genres: string[], seen: string[], random = Math.random): Song | null {
  const pool = songs.filter((song) => (genres.length === 0 || genres.includes(song.genre)) && !seen.includes(song.id))
  if (!pool.length) return null
  return pool[Math.floor(random() * pool.length)]
}

export function emptyStats(): Stats {
  return { gamesPlayed: 0, wins: 0, currentStreak: 0, bestStreak: 0, distribution: Array(6).fill(0) }
}

export function recordResult(stats: Stats, round: RoundState): Stats {
  const won = round.status === 'won'
  const distribution = [...stats.distribution]
  if (won) distribution[Math.max(0, Math.min(5, round.attempt))]++
  const currentStreak = won ? stats.currentStreak + 1 : 0
  return { gamesPlayed: stats.gamesPlayed + 1, wins: stats.wins + Number(won), currentStreak,
    bestStreak: Math.max(stats.bestStreak, currentStreak), distribution }
}
