"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { sourceFor, type Source, type Track } from "@/lib/listening";
import s from "./listening.module.css";

type YouTubeAPI = {
  Player: new (element: HTMLElement, options: {
    width: string; height: string; videoId?: string;
    playerVars: { origin: string; playsinline: number; listType?: string; list?: string };
    events: { onReady(): void; onError(): void; onStateChange(event: { data: number }): void };
  }) => { destroy(): void };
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
function YouTube({ source, update }: { source: Exclude<Source, { type: "audio" }>; update: (state: Status) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const { type, id } = source;
  useEffect(() => {
    const container = host.current!;
    let player: InstanceType<YouTubeAPI["Player"]> | undefined;
    let cancelled = false;
    const failed = () => { if (!cancelled) update("failed"); };
    const timer = window.setTimeout(failed, 15_000);
    loadAPI().then((api) => {
      if (cancelled) return;
      const node = document.createElement("div");
      container.appendChild(node);
      player = new api.Player(node, {
        width: "100%", height: "100%",
        videoId: type === "video" ? id : undefined,
        playerVars: { origin: location.origin, playsinline: 1,
          ...(type === "playlist" ? { listType: "playlist", list: id } : {}) },
        events: {
          onReady() { clearTimeout(timer); if (!cancelled) update("ready"); },
          onError: failed,
          onStateChange({ data }) { if (!cancelled) update(data === 1 ? "playing" : "ready"); },
        },
      });
    }).catch(failed);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      player?.destroy();
      container.replaceChildren();
    };
  }, [id, type, update]);
  return <div className={s.youtube} ref={host} />;
}

export function ListeningPlayer({ track, index }: { track: Track; index: number }) {
  const [status, setStatus] = useState<Status>("ready");
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const source = sourceFor(track.url);
  const stop = () => setStatus("ready");
  if (!source) return null;
  const cover = source.type === "video" ? `https://i.ytimg.com/vi/${source.id}/hqdefault.jpg` : null;
  const visibleCover = cover && failedCover !== cover ? cover : null;
  return <section className={s.player} aria-label="음악 플레이어">
    <div className={s.deck} data-playing={status === "playing"} aria-hidden="true">
      <div className={`${s.disc}${visibleCover ? ` ${s.discWithCover}` : ""}`}>{visibleCover ? <img className={s.discCover} src={visibleCover} alt="" referrerPolicy="no-referrer" onError={() => setFailedCover(visibleCover)} /> : <span>wavy</span>}</div>
      <div className={s.arm} />
      <span className={s.rpm}>33 ⅓ RPM</span>
    </div>
    <div className={s.info}>
      <div className={s.line}>
        <span className={s.kicker}>TRACK {String(index + 1).padStart(2, "0")} {track.sample && "· 샘플"}</span>
        <span className={s.badge} role="status">{status === "playing" ? "재생 중" : status === "failed" ? "재생 오류" : "재생 대기"}</span>
      </div>
      <h2>{track.title}</h2>
      {track.artist && <p>{track.artist}</p>}
      {source.type === "audio" ? <audio controls preload="metadata" src={track.url} aria-label={track.title}
        onPlaying={() => setStatus("playing")} onPause={stop} onEnded={stop} onWaiting={stop}
        onSeeking={stop} onError={() => setStatus("failed")} /> : <YouTube source={source} update={setStatus} />}
      {status === "failed" && <p role="alert">재생할 수 없어요. 원본 링크에서 확인해 주세요.</p>}
      <a className={s.external} href={track.url} target="_blank" rel="noopener noreferrer">
        {source.type === "audio" ? "오디오 원본" : "YouTube에서 열기"}<ArrowUpRight size={14} />
      </a>
    </div>
  </section>;
}
