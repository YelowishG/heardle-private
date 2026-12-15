const STORAGE_KEY = 'just-us-heardle-sponsorblock'
const REQUEST_TIMEOUT_MS = 1500
type Segment = { segment?: unknown; category?: unknown }
const memoryCache = new Map<string, number | null>()
const pendingCache = new Map<string, Promise<number | null>>()

function readCache(): Record<string, number | null> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, number | null> : {}
  } catch { return {} }
}

function writeCache(cache: Record<string, number | null>) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cache)) } catch { /* storage may be unavailable */ }
}

export function resolveSponsorBlockStart(trackStart: number | undefined, segments: unknown): number {
  const fallback = trackStart ?? 0
  if (!Array.isArray(segments)) return fallback
  const match = (segments as Segment[]).find((item) => item?.category === 'music_offtopic'
    && Array.isArray(item.segment) && typeof item.segment[0] === 'number' && item.segment[0] <= 5
    && typeof item.segment[1] === 'number' && Number.isFinite(item.segment[1]))
  const segment = match?.segment as [number, number] | undefined
  return segment ? Math.max(fallback, Math.ceil(segment[1])) : fallback
}

export async function effectiveStartSeconds(
  youtubeId: string,
  trackStart: number | undefined,
  fetcher: typeof fetch = fetch,
): Promise<number> {
  if (memoryCache.has(youtubeId)) return Math.max(trackStart ?? 0, memoryCache.get(youtubeId) ?? 0)
  const persisted = readCache()
  if (Object.prototype.hasOwnProperty.call(persisted, youtubeId)) {
    const stored = persisted[youtubeId]
    const result = typeof stored === 'number' && Number.isFinite(stored) && stored >= 0 ? stored : null
    memoryCache.set(youtubeId, result)
    return Math.max(trackStart ?? 0, result ?? 0)
  }

  let request = pendingCache.get(youtubeId)
  if (!request) {
    request = (async () => {
      let result: number | null = null
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      try {
        const response = await fetcher(`https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(youtubeId)}&category=music_offtopic`, { signal: controller.signal })
        if (response.ok) {
          const data: unknown = await response.json()
          const resolved = resolveSponsorBlockStart(0, data)
          if (resolved > 0) result = resolved
        }
      } catch { /* SponsorBlock is optional; keep gameplay available */ }
      finally { window.clearTimeout(timeout) }
      memoryCache.set(youtubeId, result)
      writeCache({ ...readCache(), [youtubeId]: result })
      return result
    })()
    pendingCache.set(youtubeId, request)
    void request.finally(() => pendingCache.delete(youtubeId))
  }
  const result = await request
  return Math.max(trackStart ?? 0, result ?? 0)
}

export function clearSponsorBlockMemoryCache() { memoryCache.clear(); pendingCache.clear() }
