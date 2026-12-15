import { describe, expect, it } from 'vitest'
import songs from '../data/songs.json'
import type { Song } from '../types'
import { chooseSong, clipSeconds, emptyStats, initialRound, matchGuess, recordResult, skipGuess, winRound, wrongGuess } from './game'
import { decodeChallenge, encodeChallenge } from './challenge'

const catalog = songs as Song[]

describe('round progression', () => {
  it('unlocks the six clip intervals after wrong guesses and loses on the sixth', () => {
    let state = initialRound()
    expect(clipSeconds(state)).toBe(1)
    for (const duration of [2, 4, 7, 11, 16]) {
      state = wrongGuess(state)
      expect(state.status).toBe('playing')
      expect(clipSeconds(state)).toBe(duration)
    }
    state = wrongGuess(state)
    expect(state.status).toBe('lost')
    expect(state.attempt).toBe(6)
    expect(clipSeconds(state)).toBe(16)
  })

  it('counts skips as attempts and supports a win before the last guess', () => {
    const skipped = skipGuess(initialRound())
    expect(skipped).toMatchObject({ attempt: 1, skips: 1, status: 'playing' })
    const won = winRound(wrongGuess(initialRound()))
    expect(won.status).toBe('won')
    expect(winRound(won)).toBe(won)
  })

  it('records wins, distribution, streaks, and losses', () => {
    const firstWin = recordResult(emptyStats(), { status: 'won', attempt: 2, guesses: 2, skips: 0 })
    expect(firstWin).toMatchObject({ gamesPlayed: 1, wins: 1, currentStreak: 1, bestStreak: 1 })
    expect(firstWin.distribution[2]).toBe(1)
    expect(recordResult(firstWin, { status: 'lost', attempt: 6, guesses: 4, skips: 2 }).currentStreak).toBe(0)
  })
})

describe('fuzzy matching', () => {
  it('matches title, artist, casing, punctuation, and minor typos', () => {
    const song = catalog.find((item) => item.title === 'Blinding Lights')!
    expect(matchGuess('BLINDING LIGHTS', song)).toBe(true)
    expect(matchGuess('blnding lights', song)).toBe(true)
    expect(matchGuess('the weeknd', song)).toBe(true)
    expect(matchGuess('wrong song', song)).toBe(false)
  })
})

describe('song selection', () => {
  it('filters by selected genres and never returns a seen track', () => {
    const result = chooseSong(catalog, ['Indie'], ['indie-01'], () => 0)
    expect(result?.genre).toBe('Indie')
    expect(result?.id).not.toBe('indie-01')
  })

  it('returns null when the selected pool is exhausted', () => {
    const indie = catalog.filter((song) => song.genre === 'Indie').map((song) => song.id)
    expect(chooseSong(catalog, ['Indie'], indie)).toBeNull()
  })
})

describe('challenge links', () => {
  it('round-trips a UTF-8 challenge without exposing it as plain text', () => {
    const challenge = { title: '夜に駆ける', artist: 'YOASOBI', youtubeId: 'x8VYWazR5mE', startSeconds: 12.5 }
    const encoded = encodeChallenge(challenge)
    expect(encoded).not.toContain(challenge.title)
    expect(decodeChallenge(encoded)).toEqual(challenge)
  })

  it('rejects malformed payloads and invalid video IDs', () => {
    expect(decodeChallenge('not valid')).toBeNull()
    expect(decodeChallenge(btoa(JSON.stringify({ title: 'A', artist: 'B', youtubeId: 'short', startSeconds: 0 })))).toBeNull()
  })
})
