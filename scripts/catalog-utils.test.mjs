import { describe, expect, it } from 'vitest'
import { cleanVideoTitle, mergeUniqueCatalog, parseArtistTitle } from './catalog-utils.mjs'

describe('YouTube title cleaning', () => {
  it('parses artist and title while stripping common upload labels', () => {
    expect(parseArtistTitle('Ben&Ben - Leaves (Official Music Video)')).toEqual({ artist: 'Ben&Ben', title: 'Leaves' })
    expect(parseArtistTitle('Tadhana [Lyrics]')).toEqual({ artist: '', title: 'Tadhana' })
    expect(cleanVideoTitle('Leaves - Official Audio')).toBe('Leaves')
  })
})

describe('catalog deduplication', () => {
  it('deduplicates by id, video, and normalized artist-title', () => {
    const current = [{ id: 'one', artist: 'Artist', title: 'Song', youtubeId: 'abcdefghijk' }]
    const added = mergeUniqueCatalog(current, [
      { id: 'two', artist: 'Other', title: 'Track', youtubeId: 'abcdefghijk' },
      { id: 'one', artist: 'New', title: 'Track', youtubeId: 'lmnopqrstuv' },
      { id: 'three', artist: 'ARTÍST', title: 'song!', youtubeId: 'zyxwvutsrqp' },
      { id: 'four', artist: 'New', title: 'Unique', youtubeId: '12345678901' },
    ])
    expect(added.map((song) => song.id)).toEqual(['one', 'four'])
  })
})
