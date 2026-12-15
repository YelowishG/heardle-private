import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearSponsorBlockMemoryCache, effectiveStartSeconds, resolveSponsorBlockStart } from './sponsorblock'
import { parseYouTubeTimestamp } from './youtubeUrl'

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  clearSponsorBlockMemoryCache()
})

describe('SponsorBlock intro resolution', () => {
  it('uses an early music_offtopic segment and rounds its end up', () => {
    expect(resolveSponsorBlockStart(2, [
      { category: 'intro', segment: [0, 18] },
      { category: 'music_offtopic', segment: [4.8, 11.2] },
    ])).toBe(12)
    expect(resolveSponsorBlockStart(15, [{ category: 'music_offtopic', segment: [1, 8.1] }])).toBe(15)
  })

  it('falls back silently on a 404', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }))
    await expect(effectiveStartSeconds('abcdefghijk', 3, fetcher)).resolves.toBe(3)
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('falls back after a 1.5 second timeout', async () => {
    vi.useFakeTimers()
    const fetcher: typeof fetch = vi.fn((_input, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    }))
    const pending = effectiveStartSeconds('lmnopqrstuv', undefined, fetcher)
    await vi.advanceTimersByTimeAsync(1500)
    await expect(pending).resolves.toBe(0)
  })
})

describe('YouTube timestamp parsing', () => {
  it('parses seconds and clock-style t parameters', () => {
    expect(parseYouTubeTimestamp('https://youtu.be/abcdefghijk?t=24')).toBe(24)
    expect(parseYouTubeTimestamp('https://www.youtube.com/watch?v=abcdefghijk&t=1m12s')).toBe(72)
    expect(parseYouTubeTimestamp('https://www.youtube.com/watch?v=abcdefghijk&t=1h2m3s')).toBe(3723)
  })

  it('ignores URLs without a valid timestamp', () => {
    expect(parseYouTubeTimestamp('https://youtu.be/abcdefghijk')).toBeNull()
    expect(parseYouTubeTimestamp('https://youtu.be/abcdefghijk?t=not-a-time')).toBeNull()
  })
})
