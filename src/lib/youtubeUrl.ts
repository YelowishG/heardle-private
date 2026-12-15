export function parseYouTubeTimestamp(value: string): number | null {
  try {
    const url = new URL(value.trim())
    const timestamp = url.searchParams.get('t') ?? url.searchParams.get('start')
    if (!timestamp) return null
    if (/^\d+(?:\.\d+)?$/.test(timestamp)) {
      const seconds = Number(timestamp)
      return Number.isFinite(seconds) ? seconds : null
    }
    const match = timestamp.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i)
    if (!match || !match[0]) return null
    const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
    return seconds > 0 ? seconds : null
  } catch { return null }
}
