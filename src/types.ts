export interface Song {
  id: string
  title: string
  artist: string
  genre: string
  youtubeId: string
  startSeconds: number
}

export type RoundStatus = 'playing' | 'won' | 'lost'
export interface RoundState {
  status: RoundStatus
  attempt: number
  guesses: number
  skips: number
}
export interface Stats {
  gamesPlayed: number
  wins: number
  currentStreak: number
  bestStreak: number
  distribution: number[]
}
