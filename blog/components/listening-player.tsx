"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { sourceFor, type Source, type Track } from "@/lib/listening";
import { Turntable } from "./turntable";
import s from "./listening.module.css";

type YouTubeController = { destroy(): void; playVideo(): void; pauseVideo(): void; getCurrentTime(): number; getDuration(): number };
type YouTubeAPI = {
  Player: new (element: HTMLElement, options: {
    width: string; height: string; videoId?: string;
    playerVars: { origin: string; playsinline: number; controls: number; listType?: string; list?: string };
    events: { onReady(): void; onError(): void; onStateChange(event: { data: number }): void };
  }) => YouTubeController;
};

declare global {
  interface Window { YT?: YouTubeAPI; onYouTubeIframeAPIReady?: () => void }
}

let loading: Promise<YouTubeAPI> | undefined;
function loadAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!loading) loading = new Promise<YouTubeAPI>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (window.YT?.Player) resolve(window.YT);
      else reject();
      previous?.();
    };
    script.onerror = () => { loading = undefined; reject(); };
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return loading;
}

type Status = "ready" | "playing" | "failed";
type Session = { tracks: Track[]; index: number } | null;
type Playback = {
  tracks: Track[] | null; index: number; track: Track | null; status: Status;
  autoPlay: boolean; setAutoPlay(value: boolean): void;
  ensureQueue(tracks: Track[], index: number): void;
  selectTrack(tracks: Track[], index: number, start?: boolean): void;
  progress(): number; play(): void; pause(): void; previous(): void; next(): void;
};
const PlaybackContext = createContext<Playback | null>(null);
export function useListeningPlayback() {
  const value = useContext(PlaybackContext);
  if (!value) throw new Error("useListeningPlayback must be used within ListeningPlaybackProvider");
  return value;
}

function YouTube({ source, ready, update, ended, failed }: {
  source: Exclude<Source, { type: "audio" }>;
  ready(player: YouTubeController): void; update(state: Status): void; ended(): void; failed(): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ ready, update, ended, failed });
  callbacks.current = { ready, update, ended, failed };
  const { type, id } = source;
  useEffect(() => {
    const container = host.current!;
    let player: YouTubeController | undefined;
    let cancelled = false;
    const fail = () => { if (!cancelled) callbacks.current.failed(); };
    const timer = window.setTimeout(fail, 15_000);
    loadAPI().then((api) => {
      if (cancelled) return;
      const node = document.createElement("div");
      container.appendChild(node);
      player = new api.Player(node, {
        width: "100%", height: "100%",
        videoId: type === "video" ? id : undefined,
        playerVars: { origin: location.origin, playsinline: 1, controls: 1,
          ...(type === "playlist" ? { listType: "playlist", list: id } : {}) },
        events: {
          onReady() { clearTimeout(timer); if (!cancelled && player) callbacks.current.ready(player); },
          onError: fail,
          onStateChange({ data }) {
            if (cancelled) return;
            if (data === 1) callbacks.current.update("playing");
            else if (data === 0) callbacks.current.ended();
            else if (data === 2) callbacks.current.update("ready");
          },
        },
      });
    }).catch(fail);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      player?.destroy();
      container.replaceChildren();
    };
  }, [id, type]);
  return <div className={s.youtubePersistent} ref={host} aria-label="YouTube 플레이어" />;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function NowPlaying({ track, status, stop, children }: {
  track: Track; status: Status; stop(): void; children: ReactNode;
}) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const island = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // Center in the viewport if possible. Leave both logo and navigation clickable
  // even when the signed-in menu, fonts or viewport dimensions change.
  useLayoutEffect(() => {
    setExpanded(false);
    const node = island.current!;
    const logo = document.querySelector(".shared-logo");
    const actions = document.querySelector(".header-actions");
    function position() {
      const center = document.documentElement.clientWidth / 2;
      const min = (logo?.getBoundingClientRect().right ?? 0) + 8;
      const max = (actions?.getBoundingClientRect().left ?? center * 2) - 8;
      const below = max - min < 54;
      const width = below ? 128 : Math.min(146, max - min);
      const x = below ? center : Math.max(min + width / 2, Math.min(center, max - width / 2));
      node.style.setProperty("--pill-width", width + "px");
      node.style.setProperty("--pill-x", x + "px");
      node.dataset.compact = String(width < 100);
      node.dataset.below = String(below);
    }
    position();
    const observer = new ResizeObserver(position);
    for (const element of [logo, actions, document.documentElement]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!expanded) return;
    function outside(event: Event) {
      if (!(event.target instanceof Node) || !island.current?.contains(event.target)) setExpanded(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setExpanded(false);
      toggle.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("blur", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("blur", outside);
    };
  }, [expanded]);

  const action = expanded ? "접기" : "펼치기";
  return <div ref={island} className={s.island} data-expanded={expanded} data-playing={status === "playing"}>
    <button ref={toggle} type="button" className={s.summary} aria-expanded={expanded} aria-controls="now-playing-controls"
      aria-label={`${track.title} · 플레이어 ${action}`} title={track.title} onClick={() => setExpanded(!expanded)}>
      <span className={s.miniDisc} aria-hidden="true" />
      <strong>{track.title}</strong>
      <span aria-hidden="true" className={s.meter}><i/><i/><i/><i/></span>
    </button>
    <div id="now-playing-controls" className={s.drawer} inert={!expanded}>
      <div>
        <div className={s.artist}><span>{track.artist || "아티스트 미상"}</span>
          <button type="button" aria-label="재생 종료 및 플레이어 닫기" onClick={stop}><X size={15}/></button>
        </div>
        {children}
      </div>
    </div>
  </div>;
}

export function ListeningPlaybackProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(null);
  const [status, setStatus] = useState<Status>("ready");
  const [autoPlay, setAutoPlayState] = useState(false);
  const [visible, setVisible] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const youtubeRef = useRef<YouTubeController | null>(null);
  const pendingPlay = useRef(false);
  const tracks = session?.tracks ?? null;
  const index = session?.index ?? -1;
  const track = tracks && index >= 0 ? tracks[index] ?? null : null;
  const source = useMemo(() => track ? sourceFor(track.url) : null, [track]);
  const mediaKey = `${index}:${track?.url}`;

  useEffect(() => {
    try { setAutoPlayState(localStorage.getItem("listening-auto-play") === "true"); } catch {}
  }, []);
  const setAutoPlay = useCallback((value: boolean) => {
    setAutoPlayState(value);
    try { localStorage.setItem("listening-auto-play", String(value)); } catch {}
  }, []);
  const selectTrack = useCallback((items: Track[], selected: number, start = false) => {
    audioRef.current?.pause();
    youtubeRef.current?.pauseVideo();
    youtubeRef.current = null;
    setStatus("ready");
    setTime(0);
    setDuration(0);
    setVisible(start);
    pendingPlay.current = start;
    setSession({ tracks: items, index: selected });
  }, []);
  const ensureQueue = useCallback((items: Track[], selected: number) => {
    if (tracks !== items) selectTrack(items, selected);
  }, [tracks, selectTrack]);
  const play = useCallback(() => {
    if (!source) return;
    setVisible(true);
    pendingPlay.current = false;
    if (source.type === "audio") {
      const audio = audioRef.current;
      if (!audio) return;
      void audio.play().catch((error) => {
        if (audio === audioRef.current && error.name !== "AbortError") setStatus("failed");
      });
    } else if (youtubeRef.current) {
      youtubeRef.current.playVideo();
    } else {
      pendingPlay.current = true;
    }
  }, [source]);
  const pause = useCallback(() => {
    pendingPlay.current = false;
    audioRef.current?.pause();
    youtubeRef.current?.pauseVideo();
    setStatus("ready");
  }, []);
  const stop = () => {
    pause();
    youtubeRef.current = null;
    if (audioRef.current) audioRef.current.currentTime = 0;
    setVisible(false);
  };
  const goTo = useCallback((selected: number) => {
    if (!session || selected < 0 || selected >= session.tracks.length) return;
    selectTrack(session.tracks, selected, true);
  }, [selectTrack, session]);
  const ended = useCallback(() => {
    setStatus("ready");
    if (autoPlay && session && session.index + 1 < session.tracks.length) goTo(session.index + 1);
  }, [autoPlay, goTo, session]);
  const ready = useCallback((player: YouTubeController) => {
    youtubeRef.current = player;
    setStatus("ready");
    if (pendingPlay.current) {
      player.playVideo();
      pendingPlay.current = false;
    }
  }, []);
  const fail = useCallback(() => { pendingPlay.current = false; setStatus("failed"); }, []);
  useEffect(() => {
    if (source?.type === "audio" && pendingPlay.current) play();
  }, [mediaKey, source, play]);

  // Read from the live media clock without re-rendering the queue on each tick.
  const progress = useCallback(() => {
    const audio = audioRef.current;
    const video = youtubeRef.current;
    const length = audio?.duration ?? video?.getDuration() ?? 0;
    const position = audio?.currentTime ?? video?.getCurrentTime() ?? 0;
    return length > 0 && Number.isFinite(position) ? Math.max(0, Math.min(1, position / length)) : 0;
  }, []);
  const value = useMemo<Playback>(() => ({ tracks, index, track, status, autoPlay, setAutoPlay,
    ensureQueue, selectTrack, play, pause, progress,
    previous: () => goTo(index - 1), next: () => goTo(index + 1),
  }), [tracks, index, track, status, autoPlay, setAutoPlay, ensureQueue, selectTrack, play, pause, progress, goTo]);
  return <PlaybackContext.Provider value={value}>
    {children}
    {track && source && <>
      {visible && <aside aria-label="재생 중인 음악">
        {source.type !== "audio" && <>
          <div className={s.youtubeSpacer} aria-hidden="true" />
          <YouTube key={mediaKey} source={source} ready={ready} update={setStatus} ended={ended} failed={fail} />
        </>}
        <NowPlaying track={track} status={status} stop={stop}>
          <div className={s.persistentControls}>
            <button type="button" aria-label="이전 곡" disabled={index <= 0} onClick={() => value.previous()}><SkipBack size={18} /></button>
            <button type="button" className={s.persistentPlay} aria-label={status === "playing" ? "일시 정지" : "재생"} onClick={() => status === "playing" ? pause() : play()}>
              {status === "playing" ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button type="button" aria-label="다음 곡" disabled={index >= (tracks?.length ?? 0) - 1} onClick={() => value.next()}><SkipForward size={18} /></button>
            <button type="button" className={s.autoPlayToggle} aria-pressed={autoPlay} title="곡이 끝나면 다음 곡을 자동 재생합니다" onClick={() => setAutoPlay(!autoPlay)}>자동 재생</button>
            <a href={track.url} target="_blank" rel="noopener noreferrer" aria-label={source.type === "audio" ? "오디오 원본 열기" : "YouTube에서 열기"}><ArrowUpRight size={16} /></a>
          </div>
          {source.type === "audio" && <div className={s.progressRow}>
            <span>{formatTime(time)}</span>
            <input aria-label="재생 위치" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(time, duration || 0)} disabled={!duration}
              onChange={(event) => { if (audioRef.current) audioRef.current.currentTime = Number(event.target.value); }} />
            <span>{formatTime(duration)}</span>
          </div>}
          {status === "failed" && <span className={s.playerError} role="status">재생할 수 없어요</span>}
        </NowPlaying>
      </aside>}
      {source.type === "audio" && <audio key={mediaKey} ref={audioRef} src={track.url} preload="metadata"
          onPlaying={() => setStatus("playing")} onPause={() => setStatus("ready")} onEnded={ended} onError={fail}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} />}
    </>}
  </PlaybackContext.Provider>;
}

export function ListeningPlayer({ track, index }: { track: Track; index: number }) {
  const playback = useListeningPlayback();
  const source = sourceFor(track.url);
  if (!source) return null;
  const cover = source.type === "video" ? `https://i.ytimg.com/vi/${source.id}/hqdefault.jpg` : null;
  const status = playback.index === index && playback.track === track ? playback.status : "ready";
  const playing = status === "playing";
  const number = String(index + 1).padStart(2, "0");
  return <section className={s.player} aria-label="음악 플레이어">
    <button className={s.deck} type="button" onClick={playing ? playback.pause : playback.play}
      aria-label={playing ? "턴테이블 일시 정지" : "턴테이블 재생"}>
      <Turntable playing={playing} cover={cover} number={number} progress={playback.progress} />
    </button>
    <div className={s.info}>
      <div className={s.trackText}>
        <span className={s.trackStatus} data-playing={playing} role="status">TRACK {number} · {playing ? "재생 중" : status === "failed" ? "재생 오류" : "재생 대기"}</span>
        <h2>{track.title}</h2>
        <p>{track.artist || "아티스트 미상"}</p>
      </div>
      <button type="button" className={s.playDisc} aria-label={playing ? "일시 정지" : "재생"} onClick={playing ? playback.pause : playback.play}>
        {playing ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}
      </button>
    </div>
    {status === "failed" && <a className={s.external} href={track.url} target="_blank" rel="noopener noreferrer">재생할 수 없어요. 원본에서 듣기 <ArrowUpRight size={14} /></a>}
  </section>;
}
