export interface YouTubePlayer {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void
  cueVideoById(options: { videoId: string; startSeconds: number }): void
  getCurrentTime(): number; destroy(): void
}
export interface YouTubeEvent { target: YouTubePlayer }
export interface YouTubeNamespace {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => YouTubePlayer
  PlayerState: { ENDED: number; PLAYING: number }
}
declare global { interface Window { YT?: YouTubeNamespace; onYouTubeIframeAPIReady?: () => void } }

export function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (window.YT) return Promise.resolve(window.YT)
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('YouTube IFrame API timed out')), 15000)
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (window.YT) { window.clearTimeout(timeout); resolve(window.YT) }
    }
    if (!document.querySelector('script[data-youtube-api]')) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.dataset.youtubeApi = 'true'
      script.onerror = () => { window.clearTimeout(timeout); reject(new Error('YouTube IFrame API failed to load')) }
      document.head.appendChild(script)
    }
  })
}
