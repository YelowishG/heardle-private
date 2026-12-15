import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, Check, ChevronDown, CircleHelp, Copy, Disc3, ListMusic, Music2, Play, Plus, RotateCcw, Search, SkipForward, Sparkles, Trophy, X } from 'lucide-react'
import catalog from './data/songs.json'
import { PASSCODE, PASSCODE_STORAGE_KEY, ROUND_CLIP_SECONDS } from './config'
import type { RoundState, Song, Stats } from './types'
import { chooseSong, clipSeconds, initialRound, matchGuess, recordResult, searchSongs } from './lib/game'
import { challengeFromLocation, challengeUrl, songFromChallenge } from './lib/challenge'
import { isSong, loadCustomSongs, loadStartOverrides, loadStats, saveCustomSongs, saveStartOverrides, saveStats } from './lib/storage'
import { loadYouTubeApi, type YouTubePlayer } from './lib/youtube'
import { effectiveStartSeconds } from './lib/sponsorblock'
import { parseYouTubeTimestamp } from './lib/youtubeUrl'
import { searchITunesSongs } from './lib/itunes'
import { mergeSongSuggestions, type SongSuggestion } from './lib/suggestions'

const BASE_SONGS = catalog as Song[]
const BASE_GENRES = [...new Set(BASE_SONGS.map((song) => song.genre))]
const STORAGE_SEEN = 'just-us-heardle-seen'
function loadSeenSongs(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_SEEN) ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

function randomFrom(songs: Song[], genres: string[], seen: string[]) {
  return chooseSong(songs, genres, seen) ?? chooseSong(songs, genres, []) ?? songs[0]
}
function extractYoutubeId(value: string) {
  const raw = value.trim()
  if (/^[\w-]{11}$/.test(raw)) return raw
  try {
    const url = new URL(raw)
    const id = url.hostname.includes('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v')
      ?? url.pathname.match(/\/embed\/([\w-]{11})/)?.[1] ?? url.pathname.match(/\/shorts\/([\w-]{11})/)?.[1]
    return id && /^[\w-]{11}$/.test(id) ? id : ''
  } catch { return '' }
}
function useToast() {
  const [toast, setToast] = useState('')
  const show = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }, [])
  return { toast, show }
}

export default function App() {
  const deepLink = useMemo(() => challengeFromLocation(), [])
  const [unlocked, setUnlocked] = useState(!PASSCODE || localStorage.getItem(PASSCODE_STORAGE_KEY) === 'yes')
  const [passcode, setPasscode] = useState('')
  const [customSongs, setCustomSongs] = useState(loadCustomSongs)
  const songs = useMemo(() => [...BASE_SONGS, ...customSongs], [customSongs])
  const genreOptions = useMemo(() => [...new Set([...BASE_GENRES, ...customSongs.map((item) => item.genre)])], [customSongs])
  const [genres, setGenres] = useState<string[]>([])
  const [song, setSong] = useState<Song>(() => deepLink ? songFromChallenge(deepLink) : randomFrom([...BASE_SONGS, ...loadCustomSongs()], [], []))
  const [startOverrides, setStartOverrides] = useState(loadStartOverrides)
  const [effectiveStart, setEffectiveStart] = useState(() => loadStartOverrides()[song.youtubeId] ?? song.startSeconds ?? 0)
  const [round, setRound] = useState<RoundState>(initialRound)
  const [stats, setStats] = useState<Stats>(loadStats)
  const [query, setQuery] = useState('')
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [genreMenu, setGenreMenu] = useState(false)
  const [modal, setModal] = useState<'custom' | 'challenge' | 'help' | null>(null)
  const { toast, show: showToast } = useToast()
  const [customInput, setCustomInput] = useState({ url: '', title: '', artist: '', genre: 'My Library', startSeconds: '0' })
  const [challengeInput, setChallengeInput] = useState({ url: '', title: '', artist: '', startSeconds: '0' })
  const [challengeSearch, setChallengeSearch] = useState('')
  const [resultCopied, setResultCopied] = useState(false)
  const [libraryText, setLibraryText] = useState('')
  const [libraryTab, setLibraryTab] = useState<'library' | 'bulk'>('library')
  const [bulkText, setBulkText] = useState('')
  const [bulkGenre, setBulkGenre] = useState('OPM')
  const [bulkMatches, setBulkMatches] = useState<Song[]>([])
  const [externalSuggestions, setExternalSuggestions] = useState<SongSuggestion[]>([])
  const playerRef = useRef<YouTubePlayer | null>(null)
  const playerHostRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number>(0)
  const playedKey = useRef('')
  const seenRef = useRef<string[]>(loadSeenSongs())
  const failedSongsRef = useRef(new Set<string>())
  const songRef = useRef(song)
  songRef.current = song
  const effectiveStartRef = useRef(effectiveStart)
  effectiveStartRef.current = effectiveStart
  const nextSongRef = useRef<(avoidCurrent?: boolean) => void>(() => {})
  const localSuggestions = useMemo(() => searchSongs(query, songs), [query, songs])
  const suggestions = useMemo(() => mergeSongSuggestions(localSuggestions, externalSuggestions), [localSuggestions, externalSuggestions])
  const finished = round.status !== 'playing'
  const maxDuration = clipSeconds(round)

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) { setExternalSuggestions([]); return }
    let active = true
    const timeout = window.setTimeout(() => {
      void searchITunesSongs(trimmed).then((results) => { if (active) setExternalSuggestions(results) }).catch(() => { if (active) setExternalSuggestions([]) })
    }, 250)
    return () => { active = false; window.clearTimeout(timeout) }
  }, [query])

  useEffect(() => {
    loadYouTubeApi().then((YT) => {
      if (!iframeRef.current || playerRef.current) return
      playerRef.current = new YT.Player(iframeRef.current, {
        width: '1', height: '1', videoId: song.youtubeId,
        playerVars: { autoplay: 0, controls: 1, disablekb: 0, fs: 0, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: ({ target }: { target: YouTubePlayer }) => { target.cueVideoById({ videoId: songRef.current.youtubeId, startSeconds: effectiveStartRef.current }) },
          onStateChange: ({ data }: { data: number }) => {
            if (data === YT.PlayerState.ENDED) { cancelAnimationFrame(rafRef.current); setPlaying(false); setProgress(1) }
          },
          onError: ({ data }: { data: number }) => {
            if ([2, 5, 100, 101, 150].includes(data)) {
              showToast('That track can’t be played here. Loading another…')
              failedSongsRef.current.add(songRef.current.id)
              window.setTimeout(() => nextSongRef.current(true), 850)
            }
          },
        },
      })
    }).catch(() => showToast('Could not connect to YouTube. Check your connection.'))
    return () => { cancelAnimationFrame(rafRef.current); playerRef.current?.destroy(); playerRef.current = null }
  // Player initializes once; the current track is cued in the next effect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let active = true
    const override = startOverrides[song.youtubeId]
    setEffectiveStart(override ?? song.startSeconds ?? 0)
    if (override === undefined) {
      void effectiveStartSeconds(song.youtubeId, song.startSeconds).then((start) => { if (active) setEffectiveStart(start) })
    }
    return () => { active = false }
  }, [song.youtubeId, song.startSeconds, startOverrides])

  useEffect(() => {
    if (!playerRef.current) return
    playerRef.current.pauseVideo()
    playerRef.current.cueVideoById({ videoId: song.youtubeId, startSeconds: effectiveStart })
    setPlaying(false); setProgress(0); setQuery('')
    if (window.navigator.mediaSession) window.navigator.mediaSession.metadata = finished ? null : new MediaMetadata({ title: 'Mystery Track', artist: 'Heardle' })
  }, [song.youtubeId, effectiveStart, finished])

  useEffect(() => {
    if (!finished || playedKey.current === song.id) return
    playedKey.current = song.id
    const next = recordResult(stats, round)
    setStats(next); saveStats(next)
    if (!seenRef.current.includes(song.id)) seenRef.current.push(song.id)
    localStorage.setItem(STORAGE_SEEN, JSON.stringify(seenRef.current))
  }, [finished, round, song.id, stats])

  const nextSong = useCallback((avoidCurrent = false) => {
    const history = seenRef.current
    const currentId = song.id
    if (!history.includes(currentId)) { history.push(currentId); localStorage.setItem(STORAGE_SEEN, JSON.stringify(history)) }
    const played = avoidCurrent ? [...history] : history
    let playable = songs.filter((item) => !failedSongsRef.current.has(item.id))
    if (!playable.length) { failedSongsRef.current.clear(); playable = songs }
    let next = chooseSong(playable, genres, played) ?? chooseSong(playable, genres, []) ?? playable[0]
    if (genres.length && !playable.some((item) => genres.includes(item.genre) && !played.includes(item.id))) {
      seenRef.current = []
      localStorage.setItem(STORAGE_SEEN, '[]')
      next = chooseSong(playable, genres, []) ?? playable[0]
      showToast('You cleared that mix. Shuffling it again!')
    }
    playedKey.current = ''
    setSong(next); setRound(initialRound()); setQuery(''); setProgress(0); setResultCopied(false)
  }, [genres, showToast, song.id, songs])
  nextSongRef.current = nextSong

  const playClip = async () => {
    const player = playerRef.current
    if (!player) { showToast('Player is still getting ready…'); return }
    cancelAnimationFrame(rafRef.current)
    const manualStart = startOverrides[song.youtubeId]
    const start = manualStart ?? await effectiveStartSeconds(song.youtubeId, song.startSeconds)
    if (songRef.current.youtubeId !== song.youtubeId) return
    setEffectiveStart(start)
    const stopAt = start + maxDuration
    player.seekTo(start, true)
    player.playVideo()
    setPlaying(true)
    const tick = () => {
      const time = player.getCurrentTime()
      const elapsed = Math.max(0, time - start)
      setProgress(Math.min(1, elapsed / maxDuration))
      if (time >= stopAt) { player.pauseVideo(); setPlaying(false); setProgress(1); return }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  const submitGuess = (value = query) => {
    if (!value.trim() || finished) return
    if (matchGuess(value, song)) {
      cancelAnimationFrame(rafRef.current); playerRef.current?.pauseVideo()
      setPlaying(false); setProgress(1); setRound((previous) => ({ ...previous, status: 'won' }))
      showToast('That’s it. Nice one!')
    } else {
      cancelAnimationFrame(rafRef.current); playerRef.current?.pauseVideo(); setPlaying(false); setProgress(0)
      setRound((previous) => {
        const next = { ...previous, attempt: previous.attempt + 1, guesses: previous.guesses + 1 }
        return { ...next, status: next.attempt >= ROUND_CLIP_SECONDS.length ? 'lost' : 'playing' }
      })
      setQuery(''); showToast('Not quite. Try again.')
    }
  }

  const skip = () => {
    if (finished) return
    cancelAnimationFrame(rafRef.current); playerRef.current?.pauseVideo(); setPlaying(false); setProgress(0)
    setRound((previous) => {
      const next = { ...previous, attempt: previous.attempt + 1, skips: previous.skips + 1 }
      return { ...next, status: next.attempt >= ROUND_CLIP_SECONDS.length ? 'lost' : 'playing' }
    })
  }

  const toggleGenre = (genre: string) => setGenres((previous) => previous.includes(genre) ? previous.filter((item) => item !== genre) : [...previous, genre])
  const switchMix = (nextGenres: string[]) => {
    setGenres(nextGenres); seenRef.current = []; localStorage.setItem(STORAGE_SEEN, '[]')
    setSong(randomFrom(songs, nextGenres, [])); setRound(initialRound()); playedKey.current = ''; setGenreMenu(false)
  }
  const copyResult = async () => {
    const marks = Array.from({ length: 6 }, (_, index) => index < round.attempt ? '⬛' : round.status === 'won' && index === round.attempt ? '🟩' : '⬜').join('')
    const text = `🔊 Heardle · ${genres.length ? genres.join(' + ') : 'All Genres'}\n${marks}\n${round.status === 'won' ? `Solved in ${round.attempt + 1}/6` : 'I missed it'} · ${window.location.href.split('#')[0]}`
    await navigator.clipboard.writeText(text); setResultCopied(true); showToast('Result copied to clipboard')
  }
  const saveStartTimeOverride = (seconds: number) => {
    const start = Math.max(0, seconds)
    const next = { ...startOverrides, [song.youtubeId]: start }
    setStartOverrides(next); saveStartOverrides(next); setEffectiveStart(start)
  }
  const handleCustomUrlChange = (url: string) => {
    const timestamp = parseYouTubeTimestamp(url)
    setCustomInput((previous) => ({ ...previous, url, ...(timestamp === null ? {} : { startSeconds: String(timestamp) }) }))
  }
  const handleChallengeUrlChange = (url: string) => {
    const timestamp = parseYouTubeTimestamp(url)
    setChallengeInput((previous) => ({ ...previous, url, ...(timestamp === null ? {} : { startSeconds: String(timestamp) }) }))
  }
  const importBulkMatches = () => {
    const names = bulkText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const split = line.match(/^(.+?)\s+-\s+(.+)$/)
      return split ? { artist: split[1].trim(), title: split[2].trim() } : null
    }).filter((item): item is { artist: string; title: string } => Boolean(item))
    const normalizeName = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const found = names.map((entry) => songs.find((item) => item.genre === bulkGenre && normalizeName(item.artist) === normalizeName(entry.artist) && normalizeName(item.title) === normalizeName(entry.title))
      ?? songs.find((item) => normalizeName(item.artist) === normalizeName(entry.artist) && normalizeName(item.title) === normalizeName(entry.title))).filter((item): item is Song => Boolean(item))
    setBulkMatches(found)
    const unresolved = names.length - found.length
    showToast(found.length ? `Matched ${found.length} verified catalog songs${unresolved ? `; ${unresolved} not found` : ''}. They’re ready to play.` : 'No verified catalog matches found. Import a generated song JSON file instead.')
  }

  const addCustom = () => {
    const youtubeId = extractYoutubeId(customInput.url)
    if (!youtubeId || !customInput.title.trim() || !customInput.artist.trim() || !Number.isFinite(Number(customInput.startSeconds)) || Number(customInput.startSeconds) < 0) { showToast('Add a valid YouTube link, title, artist, and start time.'); return }
    const item: Song = { id: `custom-${youtubeId}-${Date.now()}`, title: customInput.title.trim(), artist: customInput.artist.trim(), genre: customInput.genre.trim() || 'My Library', youtubeId, startSeconds: Number(customInput.startSeconds) }
    const next = [...customSongs, item]; setCustomSongs(next); saveCustomSongs(next); setCustomInput({ url: '', title: '', artist: '', genre: 'My Library', startSeconds: '0' }); showToast('Song added to your library')
  }
  const importLibrary = () => {
    try {
      const parsed: unknown = JSON.parse(libraryText)
      const payload = Array.isArray(parsed) ? { songs: parsed, startOverrides: {} } : parsed as { songs?: unknown; startOverrides?: unknown }
      if (!Array.isArray(payload.songs) || !payload.songs.every(isSong)) throw new Error()
      const next = [...customSongs, ...payload.songs.map((item) => ({ ...item, id: `custom-${item.youtubeId}-${Date.now()}-${Math.random().toString(16).slice(2)}` }))]
      const importedOverrides = payload.startOverrides && typeof payload.startOverrides === 'object' && !Array.isArray(payload.startOverrides)
        ? Object.fromEntries(Object.entries(payload.startOverrides).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= 0)) : {}
      const mergedOverrides = { ...startOverrides, ...importedOverrides }
      setCustomSongs(next); saveCustomSongs(next); setStartOverrides(mergedOverrides); saveStartOverrides(mergedOverrides); setLibraryText(''); showToast(`Imported ${payload.songs.length} songs`)
    } catch { showToast('That JSON does not match the song library format.') }
  }
  const exportLibrary = () => { const blob = new Blob([JSON.stringify({ songs: customSongs, startOverrides }, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'heardle-custom-songs.json'; link.click(); URL.revokeObjectURL(link.href) }
  const createChallenge = () => {
    const youtubeId = extractYoutubeId(challengeInput.url)
    if (!youtubeId || !challengeInput.title.trim() || !challengeInput.artist.trim() || !Number.isFinite(Number(challengeInput.startSeconds)) || Number(challengeInput.startSeconds) < 0) { showToast('Add a valid YouTube link, title, artist, and start time.'); return }
    const link = challengeUrl({ youtubeId, title: challengeInput.title.trim(), artist: challengeInput.artist.trim(), startSeconds: Number(challengeInput.startSeconds) })
    navigator.clipboard.writeText(link).then(() => showToast('Challenge link copied!'))
  }
  const createFromSong = (target: Song) => {
    const link = challengeUrl({ title: target.title, artist: target.artist, youtubeId: target.youtubeId, startSeconds: target.startSeconds })
    navigator.clipboard.writeText(link).then(() => showToast('Challenge link copied!'))
  }
  if (!unlocked) return <main className="gate"><div className="gate-card"><div className="brand-icon"><AudioLines size={24} /></div><p className="eyebrow">PRIVATE ROOM</p><h1>Just for us.</h1><p className="muted">Enter the group passcode to play.</p><form onSubmit={(event) => { event.preventDefault(); if (passcode === PASSCODE) { localStorage.setItem(PASSCODE_STORAGE_KEY, 'yes'); setUnlocked(true) } else showToast('That code didn’t work.') }}><input type="password" autoFocus value={passcode} onChange={(event) => setPasscode(event.target.value)} placeholder="Passcode" /><button className="primary" type="submit">Come on in <ChevronDown size={15} /></button></form></div>{toast && <div className="toast">{toast}</div>}</main>

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#" onClick={(event) => event.preventDefault()}><span className="brand-icon"><AudioLines size={22} /></span><span>heardle<span className="brand-dot">.</span><small>JUST FOR US</small></span></a><div className="top-actions"><button className="icon-button" title="How to play" onClick={() => setModal('help')}><CircleHelp size={18} /></button><button className="library-button" onClick={() => setModal('custom')}><ListMusic size={16} /><span>My songs</span><b>{customSongs.length}</b></button></div></header>

    <section className="hero"><div className="eyebrow"><span className="live-dot" /> THE UNLIMITED MUSIC GAME</div><h1>One song.<br /><em>Six chances.</em></h1><p>Hear a little. Guess a lot. Play as much as you like.</p></section>

    <section className="game-card">
      <div className="game-topline"><div className="round-tag"><Disc3 size={15} className="disc" /> <span>ENDLESS MODE</span></div><div className="genre-wrap"><button className={`genre-button ${genres.length ? 'active' : ''}`} onClick={() => setGenreMenu(!genreMenu)}><Sparkles size={14} /> {genres.length ? `${genres.length} genres` : 'All genres'} <ChevronDown size={14} /></button>
    {genreMenu && <div className="genre-popover"><div className="popover-head"><b>Choose your mix</b><button onClick={() => setGenreMenu(false)}><X size={15} /></button></div><button className={`genre-option ${!genres.length ? 'selected' : ''}`} onClick={() => switchMix([])}><span>All Genres <small>Shuffle everything</small></span>{!genres.length && <Check size={15} />}</button>{genreOptions.map((genre) => <button className={`genre-option ${genres.includes(genre) ? 'selected' : ''}`} onClick={() => toggleGenre(genre)} key={genre}><span>{genre}</span>{genres.includes(genre) && <Check size={15} />}</button>)}<button className="mix-done" onClick={() => { if (genres.length) { seenRef.current = []; localStorage.setItem(STORAGE_SEEN, '[]'); setSong(randomFrom(songs, genres, [])); setRound(initialRound()); playedKey.current = '' } setGenreMenu(false) }}>Play this mix <span>→</span></button></div>}
      </div></div>

      <div className="mystery-area"><div className={`vinyl ${playing ? 'spinning' : ''}`}><div className="vinyl-grooves"><div className="vinyl-label"><AudioLines size={22} /></div></div></div><div className="mystery-copy"><div className="eyebrow">MYSTERY TRACK</div><h2>{finished ? (round.status === 'won' ? 'You got it!' : 'So close!') : 'What’s that song?'}</h2><p>{finished ? `${song.title} · ${song.artist}` : 'The intro is your only clue.'}</p></div><span className="mystery-count">{round.attempt + 1}<span> / 6</span></span></div>

      <div className="player-wrap"><div ref={playerHostRef} className={`player-host ${finished ? 'revealed' : ''}`}><div ref={iframeRef} /></div><div className="wave-bars" aria-label="Audio waveform">{Array.from({ length: 41 }, (_, index) => <i key={index} style={{ height: `${14 + Math.abs(Math.sin(index * 1.85) * Math.cos(index * .34)) * 52}px`, opacity: index / 41 < progress ? .9 : .35 }} />)}</div><div className="clip-meter"><div className="clip-label"><span>CLIP LENGTH</span><b>{ROUND_CLIP_SECONDS[round.attempt] ?? 16}s</b></div><div className="segments">{ROUND_CLIP_SECONDS.map((seconds, index) => <div key={seconds} className={`segment ${index <= round.attempt ? 'unlocked' : ''} ${index === round.attempt ? 'current' : ''}`}><span style={{ transform: `scaleX(${index === round.attempt ? progress : 1})` }} /></div>)}</div><div className="meter-ticks"><span>1s</span><span>2s</span><span>4s</span><span>7s</span><span>11s</span><span>16s</span></div></div></div>

      {!finished ? <><div className="play-row"><button className="play-button" onClick={playClip} disabled={playing}><span className="play-icon"><Play size={18} fill="currentColor" /></span><span>{playing ? 'Listening…' : 'Play the clip'}</span><small>{maxDuration} sec</small></button><button className="skip-button" onClick={skip}><SkipForward size={15} /> Skip <span>+{ROUND_CLIP_SECONDS[Math.min(round.attempt + 1, 5)]}s</span></button></div>
        <div className="guess-area"><form className="guess-form" onSubmit={(event) => { event.preventDefault(); submitGuess() }}><Search size={17} /><input aria-label="Guess the song or artist" autoComplete="off" placeholder="Type a song or artist…" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="submit" disabled={!query.trim()}>Guess <span>↵</span></button></form>{suggestions.length > 0 && <div className="suggestions">{suggestions.map((item) => <button key={item.id} onClick={() => submitGuess(`${item.title} ${item.artist}`)}><span><b>{item.title}</b><small>{item.artist}</small></span><span className="suggestion-genre">{item.genre}</span></button>)}</div>}</div>
      </> : <><div className="finish-row"><div className="answer-note"><span className="answer-check">{round.status === 'won' ? <Check size={17} /> : <Music2 size={17} />}</span><span><b>{round.status === 'won' ? 'Nailed it.' : 'The song was'}</b><small>{song.title} — {song.artist}</small></span></div><div className="finish-actions"><button className="share-button" onClick={copyResult}>{resultCopied ? <Check size={15} /> : <Copy size={15} />}{resultCopied ? 'Copied' : 'Share result'}</button><button className="primary next-button" onClick={() => nextSong()}><RotateCcw size={15} /> Next song <span>→</span></button></div></div><div className="start-adjust"><span>Adjust start time <b>{effectiveStart.toFixed(1)}s</b></span><button onClick={() => saveStartTimeOverride(effectiveStart - 1)} aria-label="Move start time back 1 second">−1s</button><button onClick={() => saveStartTimeOverride(playerRef.current?.getCurrentTime() ?? effectiveStart)}>Use current player time</button><button onClick={() => saveStartTimeOverride(effectiveStart + 1)} aria-label="Move start time forward 1 second">+1s</button></div></>}

      <div className="card-foot"><span><span className="sound-dot" />{round.guesses} guesses · {round.skips} skips</span><button onClick={() => setModal('challenge')}><Plus size={14} /> Challenge a friend</button></div>
    </section>

    <section className="below-grid"><div className="stats-card"><div className="section-title"><span><Trophy size={16} /> YOUR STATS</span><small>ALL TIME</small></div><div className="stats-numbers"><div><b>{stats.gamesPlayed}</b><span>Played</span></div><div><b>{stats.gamesPlayed ? Math.round(stats.wins / stats.gamesPlayed * 100) : 0}<small>%</small></b><span>Win rate</span></div><div><b>{stats.currentStreak}</b><span>Streak</span></div><div><b>{stats.bestStreak}</b><span>Best</span></div></div><div className="distribution"><div className="dist-title">GUESS DISTRIBUTION</div>{stats.distribution.map((value, index) => <div className="dist-row" key={index}><span>{index + 1}</span><div className="dist-track"><i style={{ width: `${stats.wins ? Math.max(value / Math.max(...stats.distribution, 1) * 100, value ? 5 : 0) : 0}%` }} /></div><b>{value}</b></div>)}</div></div>
      <div className="side-card"><div className="side-icon"><Sparkles size={18} /></div><div className="eyebrow">MADE FOR YOUR GROUP</div><h3>Your music.<br />Your inside jokes.</h3><p>Add your songs, pick a genre, or send a friend a mystery track only they can solve.</p><button onClick={() => setModal('custom')}>Make it yours <span>→</span></button><div className="decor-orb orb-one" /><div className="decor-orb orb-two" /></div></section>
    <footer className="footer"><span>HEARDLE <i>·</i> JUST FOR US</span><span>UNLIMITED PLAYS. NO SCOREBOARD PRESSURE.</span></footer>

    {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="modal"><header className="modal-head"><div><div className="eyebrow">{modal === 'custom' ? 'YOUR PERSONAL CATALOG' : modal === 'challenge' ? 'SEND A MYSTERY' : 'THE RULES'}</div><h2>{modal === 'custom' ? 'My song library' : modal === 'challenge' ? 'Challenge a friend' : 'How to play'}</h2></div><button className="icon-button" onClick={() => setModal(null)}><X size={18} /></button></header>
      {modal === 'custom' && <><div className="library-tabs"><button className={libraryTab === 'library' ? 'selected' : ''} onClick={() => setLibraryTab('library')}>My songs</button><button className={libraryTab === 'bulk' ? 'selected' : ''} onClick={() => setLibraryTab('bulk')}>Bulk Paste</button></div>{libraryTab === 'bulk' && <div className="bulk-paste"><p className="modal-desc">Paste one <b>Artist - Song Title</b> per line. Heardle matches names against verified playable catalog videos.</p><label>GENRE TAG<input value={bulkGenre} onChange={(e) => setBulkGenre(e.target.value)} /></label><textarea value={bulkText} onChange={(e) => { setBulkText(e.target.value); setBulkMatches([]) }} placeholder={'Ben&Ben - Leaves\nEraserheads - With a Smile'} /><button className="primary modal-primary" onClick={importBulkMatches}>Match verified songs</button>{bulkMatches.length > 0 && <div className="bulk-results">{bulkMatches.map((item, index) => <div key={`${item.id}-${index}`}><b>{item.title}</b><small>{item.artist} · {item.genre} · verified playable</small></div>)}</div>}</div>}<div style={{ display: libraryTab === 'library' ? 'contents' : 'none' }}><p className="modal-desc">Add songs from YouTube. Your library lives in this browser and can travel as a JSON file.</p><div className="form-grid"><label className="full">YOUTUBE URL<input value={customInput.url} onChange={(e) => handleCustomUrlChange(e.target.value)} placeholder="https://youtu.be/…" /></label><label>SONG TITLE<input value={customInput.title} onChange={(e) => setCustomInput({ ...customInput, title: e.target.value })} placeholder="Song title" /></label><label>ARTIST<input value={customInput.artist} onChange={(e) => setCustomInput({ ...customInput, artist: e.target.value })} placeholder="Artist" /></label><label>GENRE<input value={customInput.genre} onChange={(e) => setCustomInput({ ...customInput, genre: e.target.value })} /></label><label>START AT (SECONDS)<input type="number" min="0" step="0.1" value={customInput.startSeconds} onChange={(e) => setCustomInput({ ...customInput, startSeconds: e.target.value })} /></label></div><button className="primary modal-primary" onClick={addCustom}><Plus size={15} /> Add song</button><div className="library-list">{customSongs.length ? customSongs.map((item) => <div className="library-item" key={item.id}><span className="song-mini"><Music2 size={15} /></span><span><b>{item.title}</b><small>{item.artist} · {item.genre}</small></span><button title="Create a challenge from this song" onClick={() => createFromSong(item)}><Copy size={14} /></button><button title="Delete song" onClick={() => { const next = customSongs.filter((candidate) => candidate.id !== item.id); setCustomSongs(next); saveCustomSongs(next) }}><X size={15} /></button></div>) : <p className="empty-state">Your collection starts here. Add a song above.</p>}</div><div className="import-export"><button onClick={exportLibrary}>Export JSON ↓</button><label className="import-label">Import JSON ↑<textarea value={libraryText} onChange={(e) => setLibraryText(e.target.value)} placeholder="Paste an exported song library…" /><button className="small-import" onClick={importLibrary}>Import</button></label></div></div></>}

      {modal === 'challenge' && <><p className="modal-desc">Make a custom mystery song and share the link. Your friend gets the same six guesses.</p><div className="form-grid"><label className="full">YOUTUBE URL<input value={challengeInput.url} onChange={(e) => handleChallengeUrlChange(e.target.value)} placeholder="YouTube URL or 11-character video ID" /></label><label>SONG TITLE<input value={challengeInput.title} onChange={(e) => setChallengeInput({ ...challengeInput, title: e.target.value })} placeholder="Keep this secret!" /></label><label>ARTIST<input value={challengeInput.artist} onChange={(e) => setChallengeInput({ ...challengeInput, artist: e.target.value })} placeholder="Artist" /></label><label className="full">START AT (SECONDS)<input type="number" min="0" value={challengeInput.startSeconds} onChange={(e) => setChallengeInput({ ...challengeInput, startSeconds: e.target.value })} /></label></div><button className="primary modal-primary" onClick={createChallenge}><Copy size={15} /> Copy challenge link</button><div className="challenge-picker"><p>Or pick any track from the catalog to challenge a friend</p><input className="catalog-search" value={challengeSearch} onChange={(e) => setChallengeSearch(e.target.value)} placeholder="Search by song or artist…" /><div>{(challengeSearch ? searchSongs(challengeSearch, songs) : songs.slice(0, 12)).map((item) => <button key={item.id} onClick={() => createFromSong(item)}><span>{item.title}<small>{item.artist} · {item.genre}</small></span><Copy size={13} /></button>)}</div></div></>}
      {modal === 'help' && <div className="help-copy"><div><b>01</b><span><strong>Listen close.</strong><small>Tap play to hear a short clip. Every replay starts at the same spot.</small></span></div><div><b>02</b><span><strong>Take a guess.</strong><small>Guess the song title or artist. A wrong guess unlocks a longer clip.</small></span></div><div><b>03</b><span><strong>Keep it going.</strong><small>Six chances, then reveal. Hit next song to play forever.</small></span></div><div><b>04</b><span><strong>Make it yours.</strong><small>Mix genres, add your own tracks, or send a friend a challenge link.</small></span></div></div>}
      </section></div>}
    {toast && <div className="toast"><span className="toast-dot" />{toast}</div>}
  </main>
}
