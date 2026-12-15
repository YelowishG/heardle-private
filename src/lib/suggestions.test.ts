import { describe, expect, it } from 'vitest'
import { mergeSongSuggestions } from './suggestions'

describe('merged autocomplete suggestions', () => {
  it('keeps local playable metadata when an external result duplicates it', () => {
    const local = [{ id: 'playable', title: 'Blinding Lights', artist: 'The Weeknd', genre: 'Pop' }]
    const external = [
      { id: 'itunes-1', title: 'BLINDING LIGHTS', artist: 'THE WEEKND', genre: 'Pop' },
      { id: 'itunes-2', title: 'Lover', artist: 'Taylor Swift', genre: 'Pop' },
    ]
    expect(mergeSongSuggestions(local, external)).toEqual([local[0], external[1]])
  })
})
